#include <android/log.h>
#include <fcntl.h>
#include <jni.h>
#include <signal.h>
#include <unistd.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cstring>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <exception>
#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>

#include "chat.h"
#include "gguf.h"
#include "llama.h"
#include "mtmd.h"
#include "mtmd-helper.h"
#include "embed.h"

namespace {

struct Checkpoint {
  std::vector<llama_token> tokens;
  std::vector<uint8_t> data;
};

struct ModelState {
  llama_model * model = nullptr;
  llama_context * ctx = nullptr;
  llama_sampler * sampler = nullptr;
  // P77 (visión): complemento mmproj cargado junto al modelo (null si no se usa) y la ruta con la que se cargó.
  mtmd_context * vision = nullptr;
  std::string visionPath;
  // M6-1: la plantilla Jinja oficial del GGUF, interpretada por common/chat de llama.cpp (null si no se pudo leer).
  common_chat_templates_ptr tmpls;
  std::atomic<bool> cancelled{false};
  // Tokens que hay ahora mismo en la caché KV: el siguiente mensaje solo procesa lo que añade (memoria de la conversación).
  std::vector<llama_token> cached;
  // El texto exacto de esos tokens (prompt + respuesta). Si el prompt siguiente empieza igual, solo se tokeniza lo nuevo:
  // volver a tokenizar la respuesta puede dar otros tokens y obligaría a procesar todo de nuevo.
  std::string cachedText;
  // Puntos de control en RAM para modelos híbridos (p. ej. LFM3), donde llama_memory_seq_rm parcial devuelve false.
  Checkpoint sysCheckpoint;
  std::vector<Checkpoint> turnCheckpoints;
  static constexpr size_t MAX_CHECKPOINT_BYTES = 48u << 20;

  // Libera el modelo, el contexto y el sampler: antes no se liberaba nada y cada mensaje dejaba el modelo en RAM.
  ~ModelState() {
    if (vision != nullptr) mtmd_free(vision);
    if (sampler != nullptr) llama_sampler_free(sampler);
    if (ctx != nullptr) llama_free(ctx);
    if (model != nullptr) llama_model_free(model);
  }
};

std::mutex g_mutex;
std::unordered_map<jlong, std::shared_ptr<ModelState>> g_models;
std::atomic<jlong> g_nextHandle{1};
std::once_flag g_backendFlag;

// --- Rastro de diagnóstico (sobrevive a un cierre inesperado) ---------------------------------
// Cada paso se escribe con write() en un archivo de la app; si el proceso muere, la última línea dice dónde.
// No contiene prompts ni respuestas (S9): solo etapas, tamaños y tiempos.
int g_crumbFd = -1;
const auto g_processStart = std::chrono::steady_clock::now();

void crumb(const std::string & msg) {
  const auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - g_processStart).count();
  __android_log_print(ANDROID_LOG_INFO, "PyroHornsLlama", "%s", msg.c_str());
  if (g_crumbFd < 0) return;
  const std::string line = std::to_string(ms) + "ms " + msg + "\n";
  const ssize_t ignored = write(g_crumbFd, line.c_str(), line.size());
  (void) ignored;
}

struct sigaction g_oldActions[4];
const int g_fatalSignals[4] = {SIGSEGV, SIGABRT, SIGILL, SIGBUS};

int signalSlot(int sig) {
  for (int i = 0; i < 4; ++i) {
    if (g_fatalSignals[i] == sig) return i;
  }
  return -1;
}

// Solo funciones seguras en señales: write y sigaction. Después devuelve el control al manejador anterior
// (el de Android), que genera el tombstone como siempre.
void onFatalSignal(int sig, siginfo_t * info, void *) {
  char buf[96];
  int n = 0;
  const char * head = "SIGNAL ";
  for (const char * c = head; *c != 0; ++c) buf[n++] = *c;
  char digits[24];
  int d = 0;
  int v = sig;
  do {
    digits[d++] = static_cast<char>('0' + v % 10);
    v /= 10;
  } while (v > 0);
  while (d > 0) buf[n++] = digits[--d];
  const char * mid = " addr=0x";
  for (const char * c = mid; *c != 0; ++c) buf[n++] = *c;
  uintptr_t addr = info != nullptr ? reinterpret_cast<uintptr_t>(info->si_addr) : 0;
  char hex[24];
  int h = 0;
  do {
    const int digit = static_cast<int>(addr & 0xF);
    hex[h++] = static_cast<char>(digit < 10 ? '0' + digit : 'a' + digit - 10);
    addr >>= 4;
  } while (addr > 0);
  while (h > 0) buf[n++] = hex[--h];
  buf[n++] = '\n';
  if (g_crumbFd >= 0) {
    const ssize_t ignored = write(g_crumbFd, buf, static_cast<size_t>(n));
    (void) ignored;
  }
  const int slot = signalSlot(sig);
  if (slot >= 0) sigaction(sig, &g_oldActions[slot], nullptr);
}

void installCrashHandler() {
  for (int i = 0; i < 4; ++i) {
    struct sigaction action;
    memset(&action, 0, sizeof(action));
    action.sa_sigaction = onFatalSignal;
    action.sa_flags = SA_SIGINFO;
    sigemptyset(&action.sa_mask);
    sigaction(g_fatalSignals[i], &action, &g_oldActions[i]);
  }
}

// El método se busca una vez en la interfaz (no en la clase anónima, que R8 puede renombrar) y se reutiliza.
jmethodID g_emitMethod = nullptr;

void emit(JNIEnv * env, jobject sink, const char * type, const std::string & text, const std::string & usage) {
  if (g_emitMethod == nullptr) {
    jclass iface = env->FindClass("expo/modules/pyrohornsllama/LlamaEventSink");
    if (iface == nullptr) {
      env->ExceptionClear();
      crumb("emit: no se encontró la interfaz LlamaEventSink");
      return;
    }
    g_emitMethod = env->GetMethodID(iface, "emit", "(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V");
    env->DeleteLocalRef(iface);
    if (g_emitMethod == nullptr) {
      env->ExceptionClear();  // si no se limpia, la excepción pendiente aborta la app en la siguiente llamada JNI
      crumb("emit: no se encontró LlamaEventSink.emit");
      return;
    }
  }
  jstring jType = env->NewStringUTF(type);
  jstring jText = env->NewStringUTF(text.c_str());
  jstring jUsage = env->NewStringUTF(usage.c_str());
  env->CallVoidMethod(sink, g_emitMethod, jType, jText, jUsage);
  if (env->ExceptionCheck()) {  // una excepción de Java pendiente haría fallar las siguientes llamadas JNI
    env->ExceptionClear();
    crumb("emit: la app lanzó una excepción al recibir el evento");
  }
  env->DeleteLocalRef(jUsage);
  env->DeleteLocalRef(jText);
  env->DeleteLocalRef(jType);
}

// Longitud del prefijo de `s` que termina en un carácter UTF-8 completo: un token puede cortar un carácter
// de varios bytes y NewStringUTF no admite secuencias a medias.
size_t completeUtf8Prefix(const std::string & s) {
  size_t i = s.size();
  for (int back = 0; i > 0 && back < 4; ++back) {
    const unsigned char c = static_cast<unsigned char>(s[i - 1]);
    if ((c & 0xC0) == 0x80) {  // byte de continuación: seguir hacia atrás hasta el inicial
      --i;
      continue;
    }
    size_t need = 1;
    if ((c >> 5) == 0x6) need = 2;
    else if ((c >> 4) == 0xE) need = 3;
    else if ((c >> 3) == 0x1E) need = 4;
    const size_t have = s.size() - (i - 1);
    return have >= need ? s.size() : i - 1;
  }
  return s.size();
}

// Del registro de llama.cpp se guardan errores, avisos y las líneas que dicen qué se cargó y cuánta memoria usa. En esos
// niveles llama.cpp no escribe el texto de las conversaciones (S9). Tope por proceso para que el rastro no crezca sin fin.
std::atomic<int> g_llamaLines{0};
std::atomic<int> g_llamaProblems{0};

void onLlamaLog(enum ggml_log_level level, const char * text, void *) {
  if (text == nullptr) return;
  static const char * const keys[] = {"lazy read enabled", "buffer size", "n_ctx", "model size", "model params", "general.name", "file type", "n_layer"};
  const bool problem = level == GGML_LOG_LEVEL_ERROR || level == GGML_LOG_LEVEL_WARN;
  bool wanted = problem;
  for (const char * key : keys) wanted = wanted || (level == GGML_LOG_LEVEL_INFO && std::strstr(text, key) != nullptr);
  // Un tensor mapeado por línea llenaba el tope sin decir nada. Errores y avisos llevan su propio tope, más amplio (P37-5).
  if (!wanted || std::strstr(text, "CPU_Mapped model buffer") != nullptr) return;
  if (problem ? g_llamaProblems.fetch_add(1) >= 2000 : g_llamaLines.fetch_add(1) >= 600) return;
  std::string line(text);
  while (!line.empty() && line.back() == '\n') line.pop_back();
  if (line.size() > 200) line.resize(200);
  crumb("llama: " + line);
}

// Memoria del proceso en MB, para saber con cuánta se cargó y generó.
long rssMb() {
  FILE * f = std::fopen("/proc/self/status", "r");
  if (f == nullptr) return -1;
  char line[128];
  long kb = -1;
  while (std::fgets(line, sizeof(line), f) != nullptr) {
    if (std::sscanf(line, "VmRSS: %ld", &kb) == 1) break;
  }
  std::fclose(f);
  return kb < 0 ? -1 : kb / 1024;
}

// Deja el GGUF en la caché del sistema leyéndolo seguido antes de mapearlo: con mmap, llama.cpp lo trae a golpe de fallos de
// página (≈ 0,2 GB/s en el teléfono de referencia, frente a 1,1–1,4 GB/s en bloques grandes). La tabla por capas se salta,
// porque se lee bajo demanda.
void readAhead(const std::string & path) {
  const auto t0 = std::chrono::steady_clock::now();
  off_t skipFrom = 0;
  off_t skipTo = 0;
  gguf_init_params params{true, nullptr};
  if (gguf_context * meta = gguf_init_from_file(path.c_str(), params)) {
    const int64_t id = gguf_find_tensor(meta, "per_layer_token_embd.weight");
    if (id >= 0) {
      skipFrom = static_cast<off_t>(gguf_get_data_offset(meta) + gguf_get_tensor_offset(meta, id));
      skipTo = skipFrom + static_cast<off_t>(gguf_get_tensor_size(meta, id));
    }
    gguf_free(meta);
  }
  const int fd = open(path.c_str(), O_RDONLY | O_CLOEXEC);
  if (fd < 0) return;  // el error lo dará la carga
  posix_fadvise(fd, 0, 0, POSIX_FADV_SEQUENTIAL);
  std::vector<char> buf(8u << 20);
  off_t offset = 0;
  int64_t total = 0;
  while (true) {
    if (offset >= skipFrom && offset < skipTo) offset = skipTo;
    size_t want = buf.size();
    if (offset < skipFrom) want = std::min(want, static_cast<size_t>(skipFrom - offset));
    const ssize_t n = pread(fd, buf.data(), want, offset);
    if (n <= 0) break;
    offset += n;
    total += n;
  }
  close(fd);
  crumb("load: " + std::to_string(total >> 20) + " MiB leídos en bloques en " +
        std::to_string(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count()) + " ms");
}

// Ajustes de muestreo que el propio GGUF recomienda (general.sampling.*); lo que no diga se queda con el valor de la app.
float modelSetting(const llama_model * model, const char * key, float fallback) {
  char buf[64];
  if (llama_model_meta_val_str(model, key, buf, sizeof(buf)) <= 0) return fallback;
  char * end = nullptr;
  const float value = std::strtof(buf, &end);
  return end != buf ? value : fallback;
}

// M6-2: los bloques de acción del asistente (los lee `extractActions` en src/lib/assistant/actions.ts). La gramática es «perezosa»:
// el texto es libre hasta que el modelo empieza un bloque ``` (P93: cualquiera, se vuelve ```accion); desde ahí solo valen tipos que existen, con fecha
// AAAA-MM-DD HH:MM, hora HH:MM y minutos con número. Tras el bloque puede seguir otro o terminar.
const char * ACTION_GRAMMAR = R"GBNF(
root      ::= block ("\n"? block)* "\n"?
block     ::= "```accion\n" body "```"
body      ::= nota | tarea | completar | listar | evento | alarma | temporizador | llamar
nota      ::= "tipo: nota\ntexto: " line "\n"
tarea     ::= "tipo: tarea\ntexto: " line "\n" ("fecha: " datetime "\n")?
completar ::= "tipo: completar\ntexto: " line "\n"
listar    ::= "tipo: listar\nque: " ("tareas" | "notas") "\n"
evento    ::= "tipo: evento\ntitulo: " line "\ninicio: " datetime "\nduracion: " num "\n"
alarma    ::= "tipo: alarma\nhora: " hhmm "\n" ("etiqueta: " line "\n")?
temporizador ::= "tipo: temporizador\nminutos: " num "\n" ("etiqueta: " line "\n")?
llamar    ::= "tipo: llamar\nnombre: " line "\n"
line      ::= [^\n`] [^\n`]*
datetime  ::= [0-9] [0-9] [0-9] [0-9] "-" [0-1] [0-9] "-" [0-3] [0-9] " " hhmm
hhmm      ::= [0-2] [0-9] ":" [0-5] [0-9]
num       ::= [1-9] [0-9]? [0-9]? [0-9]?
)GBNF";

llama_sampler * makeSampler(const llama_model * model, bool actions = false) {
  const float temp = modelSetting(model, "general.sampling.temp", 0.8f);
  const int32_t topK = static_cast<int32_t>(modelSetting(model, "general.sampling.top_k", 40.0f));
  const float topP = modelSetting(model, "general.sampling.top_p", 0.9f);
  const float penalty = modelSetting(model, "general.sampling.penalty_repeat", 1.0f);
  auto params = llama_sampler_chain_default_params();
  params.no_perf = false;
  llama_sampler * chain = llama_sampler_chain_init(params);
  if (actions) {
    // Va primero: descarta lo que no cabe en el bloque antes de elegir entre lo demás.
    // P93: cualquier bloque ``` (LFM3 abrió ```json con un JSON y la app no puso la alarma): la gramática lo vuelve ```accion.
    const char * triggers[] = {"```"};
    llama_sampler * grammar =
        llama_sampler_init_grammar_lazy_patterns(llama_model_get_vocab(model), ACTION_GRAMMAR, "root", triggers, 1, nullptr, 0);
    if (grammar != nullptr) llama_sampler_chain_add(chain, grammar);
    else crumb("gen: la gramática de acciones no se pudo crear; sigue sin ella");
  }
  if (penalty != 1.0f) {
    const int32_t nVocab = llama_vocab_n_tokens(llama_model_get_vocab(model));
    llama_sampler_chain_add(chain, llama_sampler_init_penalties(nVocab, 64, penalty, 0.0f, 0.0f));
  }
  llama_sampler_chain_add(chain, llama_sampler_init_top_k(topK));
  llama_sampler_chain_add(chain, llama_sampler_init_top_p(topP, 1));
  llama_sampler_chain_add(chain, llama_sampler_init_temp(temp));
  llama_sampler_chain_add(chain, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
 if (!actions) crumb("load: muestreo temp " + std::to_string(temp) + ", top-k " + std::to_string(topK) + ", top-p " + std::to_string(topP) +
        ", penalización " + std::to_string(penalty));
  return chain;
}

// shared_ptr: si se descarga mientras se genera, el modelo vive hasta que termine la generación.
std::shared_ptr<ModelState> getModel(jlong handle) {
  std::lock_guard<std::mutex> lock(g_mutex);
  auto it = g_models.find(handle);
  return it == g_models.end() ? nullptr : it->second;
}

struct ChatTurn {
  std::string role;  // "system", "user" o "assistant"
  std::string content;
};

// Sin plantilla reconocible: los textos seguidos.
std::string plainPrompt(const std::vector<ChatTurn> & turns) {
  std::string out;
  for (const auto & t : turns) {
    if (!out.empty()) out += "\n\n";
    out += t.content;
  }
  return out;
}

// addAssistant: termina con el comienzo de la respuesta (false para procesar solo la instrucción por adelantado).
std::string formatPromptLegacy(const llama_model * model, const std::vector<ChatTurn> & turns, bool addAssistant = true) {
  const char * tmpl = llama_model_chat_template(model, nullptr);
  if (tmpl == nullptr) {
    crumb("plantilla: el modelo no trae plantilla, se usa el texto tal cual");
    return plainPrompt(turns);
  }
  // Gemma 4 (p. ej. Nemotron 3.5 Bolt): su plantilla es Jinja y llama_chat_apply_template no la reconoce, así que el modelo
  // recibía el texto crudo y terminaba al instante. El BOS lo añade el tokenizador.
  if (std::strstr(tmpl, "<|turn>") != nullptr && std::strstr(tmpl, "<turn|>") != nullptr) {
    std::string out;
    for (const auto & t : turns) {
      out += "<|turn>" + (t.role == "assistant" ? std::string("model") : t.role) + "\n" + t.content + "<turn|>\n";
    }
    return addAssistant ? out + "<|turn>model\n" : out;
  }
  std::vector<llama_chat_message> msgs;
  size_t chars = 0;
  for (const auto & t : turns) {
    msgs.push_back({t.role.c_str(), t.content.c_str()});
    chars += t.content.size() + 64;
  }
  std::vector<char> buf(chars * 2 + 512);
  int32_t n = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), addAssistant, buf.data(), static_cast<int32_t>(buf.size()));
  if (n < 0) {
    crumb("plantilla: no reconocida por llama_chat_apply_template, se usa el texto tal cual");
    return plainPrompt(turns);
  }
  if (n > static_cast<int32_t>(buf.size())) {
    buf.resize(static_cast<size_t>(n));
    n = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), addAssistant, buf.data(), static_cast<int32_t>(buf.size()));
    if (n < 0 || n > static_cast<int32_t>(buf.size())) return plainPrompt(turns);
  }
  return std::string(buf.data(), static_cast<size_t>(n));
}

// M6-1: con la plantilla Jinja del modelo (Qwen3, Nemotron, Gemma 4, LFM…), y el razonamiento encendido o apagado como lo define
// cada plantilla (`enable_thinking`). `jinja` dice si se usó; si no (sin plantilla o con un error al interpretarla), se usa la
// conversión de antes y quien llama sigue con su parche de «razonamiento vacío».
std::string formatPrompt(const ModelState & state, const std::vector<ChatTurn> & turns, bool addAssistant = true, bool thinking = true,
                         bool * jinja = nullptr) {
  if (jinja != nullptr) *jinja = false;
  if (state.tmpls) {
    try {
      common_chat_templates_inputs inputs;
      for (const auto & t : turns) {
        common_chat_msg m;
        m.role = t.role;
        m.content = t.content;
        inputs.messages.push_back(std::move(m));
      }
      inputs.add_generation_prompt = addAssistant;
      inputs.use_jinja = true;
      inputs.enable_thinking = thinking;
      // El tokenizador añade el BOS (tokenize con addSpecial): la plantilla lo quita del texto para que no salga dos veces.
      const llama_vocab * vocab = llama_model_get_vocab(state.model);
      inputs.add_bos = llama_vocab_get_add_bos(vocab);
      inputs.add_eos = llama_vocab_get_add_eos(vocab);
      const common_chat_params params = common_chat_templates_apply(state.tmpls.get(), inputs);
      if (jinja != nullptr) *jinja = true;
      return params.prompt.str();
    } catch (const std::exception & e) {
      crumb(std::string("plantilla jinja: ") + e.what() + "; se usa la de antes");
    } catch (...) {
      crumb("plantilla jinja: error desconocido; se usa la de antes");
    }
  }
  return formatPromptLegacy(state.model, turns, addAssistant);
}

std::string toString(JNIEnv * env, jobjectArray array, jsize i) {
  jstring j = static_cast<jstring>(env->GetObjectArrayElement(array, i));
  const char * chars = env->GetStringUTFChars(j, nullptr);
  std::string out(chars);
  env->ReleaseStringUTFChars(j, chars);
  env->DeleteLocalRef(j);
  return out;
}

std::vector<llama_token> tokenize(const llama_vocab * vocab, const std::string & text, bool addSpecial = true) {
  const int32_t n = -llama_tokenize(vocab, text.c_str(), static_cast<int32_t>(text.size()), nullptr, 0, addSpecial, true);
  if (n <= 0) return {};
  std::vector<llama_token> tokens(static_cast<size_t>(n));
  if (llama_tokenize(vocab, text.c_str(), static_cast<int32_t>(text.size()), tokens.data(), n, addSpecial, true) < 0) return {};
  return tokens;
}

size_t turnCheckpointBytes(const ModelState & state) {
  size_t total = 0;
  for (const auto & cp : state.turnCheckpoints) total += cp.data.size();
  return total;
}

bool captureSeqCheckpoint(ModelState & state, Checkpoint & dst, const std::vector<llama_token> & tokens, size_t maxBytes) {
  if (tokens.size() < 8) return false;
  const size_t sz = llama_state_seq_get_size(state.ctx, 0);
  if (sz == 0 || sz > maxBytes) return false;
  std::vector<uint8_t> buf(sz);
  const size_t written = llama_state_seq_get_data(state.ctx, buf.data(), buf.size(), 0);
  if (written == 0) return false;
  buf.resize(written);
  dst.tokens = tokens;
  dst.data = std::move(buf);
  return true;
}

void saveSysCheckpoint(ModelState & state, const std::vector<llama_token> & tokens) {
  if (!state.sysCheckpoint.tokens.empty() && state.sysCheckpoint.tokens == tokens) return;
  Checkpoint cp;
  if (captureSeqCheckpoint(state, cp, tokens, ModelState::MAX_CHECKPOINT_BYTES / 2)) {
    state.sysCheckpoint = std::move(cp);
    crumb("checkpoint: sistema guardado (" + std::to_string(state.sysCheckpoint.tokens.size()) + " tokens, " +
          std::to_string(state.sysCheckpoint.data.size() >> 10) + " KiB)");
  }
}

void pushTurnCheckpoint(ModelState & state, const std::vector<llama_token> & tokens) {
  if (tokens.size() < 16) return;
  if (!state.turnCheckpoints.empty() && state.turnCheckpoints.back().tokens == tokens) return;
  const size_t sysSize = state.sysCheckpoint.data.size();
  const size_t avail = ModelState::MAX_CHECKPOINT_BYTES > sysSize ? ModelState::MAX_CHECKPOINT_BYTES - sysSize : 0;
  const size_t sz = llama_state_seq_get_size(state.ctx, 0);
  if (sz == 0 || sz > avail) return;
  while (!state.turnCheckpoints.empty() && (state.turnCheckpoints.size() >= 2 || turnCheckpointBytes(state) + sz > avail)) {
    state.turnCheckpoints.erase(state.turnCheckpoints.begin());
  }
  Checkpoint cp;
  if (captureSeqCheckpoint(state, cp, tokens, avail)) {
    state.turnCheckpoints.push_back(std::move(cp));
    crumb("checkpoint: turno guardado (" + std::to_string(state.turnCheckpoints.back().tokens.size()) + " tokens, " +
          std::to_string(state.turnCheckpoints.back().data.size() >> 10) + " KiB)");
  }
}

int32_t restoreBestCheckpoint(ModelState & state, const std::vector<llama_token> & tokens) {
  const Checkpoint * best = nullptr;
  auto consider = [&](const Checkpoint & cp) {
    if (cp.tokens.empty() || cp.tokens.size() >= tokens.size()) return;
    if (best != nullptr && cp.tokens.size() <= best->tokens.size()) return;
    if (std::equal(cp.tokens.begin(), cp.tokens.end(), tokens.begin())) best = &cp;
  };
  consider(state.sysCheckpoint);
  for (const auto & cp : state.turnCheckpoints) consider(cp);
  if (best == nullptr) return 0;
  llama_memory_t memory = llama_get_memory(state.ctx);
  llama_memory_clear(memory, true);
  if (llama_state_seq_set_data(state.ctx, best->data.data(), best->data.size(), 0) == 0) {
    llama_memory_clear(memory, true);
    crumb("checkpoint: fallo al restaurar");
    return 0;
  }
  state.cached = best->tokens;
  state.cachedText.clear();
  crumb("checkpoint: restaurado " + std::to_string(best->tokens.size()) + " tokens (" +
        std::to_string(best->data.size() >> 10) + " KiB)");
  return static_cast<int32_t>(best->tokens.size());
}

// Cuántos tokens del principio del prompt ya están en la caché KV. Deja la caché solo con esos (o restaura un punto de
// control si la memoria del modelo no permite recortarla, como pasa en los híbridos como LFM3).
int32_t reuseCache(ModelState & state, const std::vector<llama_token> & tokens) {
  size_t n = 0;
  // Siempre se procesa al menos el último token: hacen falta sus probabilidades.
  while (n < state.cached.size() && n + 1 < tokens.size() && state.cached[n] == tokens[n]) ++n;
  llama_memory_t memory = llama_get_memory(state.ctx);
  if (n > 0 && n < state.cached.size() && !llama_memory_seq_rm(memory, 0, static_cast<llama_pos>(n), -1)) {
    crumb("gen: divergencia pos=" + std::to_string(n) + " de " + std::to_string(state.cached.size()) +
          " (nuevo=" + std::to_string(tokens.size()) + ")");
    n = static_cast<size_t>(restoreBestCheckpoint(state, tokens));
    if (n == 0) {
      crumb("gen: la memoria no se puede recortar, se procesa todo de nuevo");
      llama_memory_clear(memory, true);
    }
  } else if (n == 0) {
    if (!state.cached.empty()) {
      crumb("gen: divergencia pos=0 de " + std::to_string(state.cached.size()) +
            " (nuevo=" + std::to_string(tokens.size()) + ")");
    }
    n = static_cast<size_t>(restoreBestCheckpoint(state, tokens));
    if (n == 0) llama_memory_clear(memory, true);
  }
  if (n > 0 && n < state.cached.size()) {
    crumb("gen: coinciden " + std::to_string(n) + " de " + std::to_string(state.cached.size()) + " tokens en memoria");
  }
  state.cached.resize(n);
  state.cachedText.clear();  // se repone con el prompt cuando se haya procesado
  return static_cast<int32_t>(n);
}

void batchSetTokens(llama_batch_ext * batch, const llama_token * tokens, int32_t n, llama_pos pos0) {
  llama_batch_ext_clear(batch);
  for (int32_t i = 0; i < n; ++i) {
    int32_t idx = llama_batch_ext_add_token(batch, 0, tokens[i]);
    llama_pos pos = pos0 + i;
    llama_batch_ext_set_pos(batch, idx, &pos);
  }
  llama_batch_ext_set_output_logits(batch, n - 1, true);
}

std::string usageJson(int64_t ttftUs, int64_t totalUs, int promptTokens, int completionTokens) {
  // Velocidad de generación: los tokens posteriores al primero entre el tiempo posterior al primer token (sin el prefill).
  const double seconds = static_cast<double>(totalUs - ttftUs) / 1000000.0;
  const double rate = (seconds > 0.0 && completionTokens > 1) ? static_cast<double>(completionTokens - 1) / seconds : 0.0;
  return "{\"promptTokens\":" + std::to_string(promptTokens) +
         ",\"completionTokens\":" + std::to_string(completionTokens) +
         ",\"ttftMs\":" + std::to_string(ttftUs / 1000) +
         ",\"tokPerSec\":" + std::to_string(rate) + "}";
}

}  // namespace

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_initBackend(JNIEnv * env, jobject, jstring jCrumbPath, jstring jLibDir) {
  std::call_once(g_backendFlag, [env, jCrumbPath, jLibDir] {
    const char * path = env->GetStringUTFChars(jCrumbPath, nullptr);
    g_crumbFd = open(path, O_WRONLY | O_CREAT | O_TRUNC | O_APPEND, 0600);
    env->ReleaseStringUTFChars(jCrumbPath, path);
    installCrashHandler();
    crumb("start");
    // Variantes de CPU como bibliotecas separadas: se cargan desde la carpeta de bibliotecas nativas y ggml elige la mejor.
    const char * libDirChars = env->GetStringUTFChars(jLibDir, nullptr);
    const std::string libDir(libDirChars);
    env->ReleaseStringUTFChars(jLibDir, libDirChars);
    crumb("backend: cargando variantes de CPU desde " + libDir);
    ggml_backend_load_all_from_path(libDir.c_str());
    llama_log_set(onLlamaLog, nullptr);
    llama_backend_init();
    for (size_t i = 0; i < ggml_backend_dev_count(); ++i) {
      crumb(std::string("dispositivo: ") + ggml_backend_dev_name(ggml_backend_dev_get(i)));
    }
    crumb(std::string("sistema: ") + llama_print_system_info());
    crumb("backend ok");
  });
}

extern "C" JNIEXPORT jlong JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_loadModel(
    JNIEnv * env, jobject, jstring jPath, jint contextTokens, jint, jboolean useMmap) {
  const char * pathChars = env->GetStringUTFChars(jPath, nullptr);
  const std::string path(pathChars);
  env->ReleaseStringUTFChars(jPath, pathChars);

  try {
    crumb("load: abrir modelo (n_ctx=" + std::to_string(contextTokens) + (useMmap == JNI_TRUE ? ", mmap)" : ", sin mmap)"));
    auto state = std::make_shared<ModelState>();
    if (useMmap == JNI_TRUE) readAhead(path);

    llama_model_params modelParams = llama_model_default_params();
    modelParams.n_gpu_layers = 0;
    // P13: comparar leer el GGUF con y sin mmap. (AUTO, el valor por defecto, equivale a mmap en CPU.)
    modelParams.load_mode = (useMmap == JNI_TRUE) ? LLAMA_LOAD_MODE_MMAP : LLAMA_LOAD_MODE_NONE;
    // P17 (0): las tablas de consulta que marca la arquitectura (la tabla por capas de Gemma 4 / Nemotron, ≈ 2,8 GiB) se leen
    // del almacenamiento fila a fila. AUTO solo lo haría con tablas de más de 4 GiB.
    modelParams.lazy_mode = (useMmap == JNI_TRUE) ? LLAMA_LAZY_MODE_ON : LLAMA_LAZY_MODE_AUTO;
    state->model = llama_model_load_from_file(path.c_str(), modelParams);
    if (state->model == nullptr) {
      crumb("load: el modelo no se pudo abrir");
      return 0;
    }
    crumb("load: modelo ok");

    llama_context_params ctxParams = llama_context_default_params();
    ctxParams.n_ctx = static_cast<uint32_t>(contextTokens);
    ctxParams.n_batch = static_cast<uint32_t>(contextTokens);
    ctxParams.no_perf = false;
    state->ctx = llama_init_from_model(state->model, ctxParams);
    if (state->ctx == nullptr) {
      crumb("load: no se pudo crear el contexto");
      return 0;  // el destructor libera el modelo
    }
    crumb("load: contexto ok");

    state->sampler = makeSampler(state->model);
    try {
      state->tmpls = common_chat_templates_init(state->model, "");
      crumb("load: plantilla jinja ok");
    } catch (const std::exception & e) {
      crumb(std::string("load: plantilla jinja no disponible: ") + e.what());
    } catch (...) {
      crumb("load: plantilla jinja no disponible");
    }

    const jlong handle = g_nextHandle.fetch_add(1);
    {
      std::lock_guard<std::mutex> lock(g_mutex);
      g_models[handle] = std::move(state);
    }
    crumb("load: listo (handle " + std::to_string(handle) + ", rss " + std::to_string(rssMb()) + " MB)");
    crumb("idle");
    return handle;
  } catch (const std::exception & e) {
    crumb(std::string("load: excepción C++: ") + e.what());
  } catch (...) {
    crumb("load: excepción C++ desconocida");
  }
  return 0;
}

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_generate(
    JNIEnv * env, jobject, jlong handle, jobjectArray jRoles, jobjectArray jContents, jint threads, jboolean noThink,
    jobject sink) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state == nullptr) {
    emit(env, sink, "error", "Modelo no cargado", "{}");
    return;
  }

  try {
    state->cancelled.store(false);
    llama_set_n_threads(state->ctx, threads, threads);
    llama_sampler_reset(state->sampler);

    const jsize count = env->GetArrayLength(jRoles);
    std::vector<ChatTurn> turns;
    for (jsize i = 0; i < count; ++i) {
      ChatTurn turn{toString(env, jRoles, i), toString(env, jContents, i)};
      // Sin plantilla Jinja y con Profundo apagado: las respuestas anteriores se generaron tras un bloque de razonamiento vacío;
      // se repone para que coincidan con lo que ya está en la caché. Con Jinja lo decide la plantilla de cada modelo (M6-1).
      if (!state->tmpls && noThink == JNI_TRUE && turn.role == "assistant") turn.content = "<think>\n\n</think>\n\n" + turn.content;
      turns.push_back(std::move(turn));
    }

    // M6-2: si el mensaje lleva las instrucciones del asistente, los bloques ```accion siguen la gramática (siempre válidos).
    const bool assist = !turns.empty() && turns.back().role == "user" && turns.back().content.find("[Asistente]") != std::string::npos;
    std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)> actionSampler(
        assist ? makeSampler(state->model, true) : nullptr, llama_sampler_free);
    llama_sampler * sampler = actionSampler ? actionSampler.get() : state->sampler;
    if (assist) crumb("gen: acciones con gramática");

    const llama_vocab * vocab = llama_model_get_vocab(state->model);
    const int32_t nCtx = static_cast<int32_t>(llama_n_ctx(state->ctx));
    // Se deja sitio para responder: un cuarto del contexto, como mucho 512 tokens.
    const int32_t room = std::min(512, nCtx / 4);
    std::string prompt;
    std::vector<llama_token> tokens;
    while (true) {
      bool jinja = false;
      prompt = formatPrompt(*state, turns, true, noThink != JNI_TRUE, &jinja);
      // Sin Jinja y con Profundo apagado: se cierra un bloque de razonamiento vacío, como Qwen3 con enable_thinking=false.
      if (!jinja && noThink == JNI_TRUE) prompt += "<think>\n\n</think>\n\n";
      tokens = tokenize(vocab, prompt);
      if (tokens.empty()) {
        crumb("gen: tokenizar falló");
        emit(env, sink, "error", "No se pudo tokenizar el prompt", "{}");
        return;
      }
      if (static_cast<int32_t>(tokens.size()) <= nCtx - room) break;
      // La estimación de la app se quedó corta: se quita el mensaje más antiguo (nunca la instrucción ni el último).
      const size_t first = (!turns.empty() && turns[0].role == "system") ? 1 : 0;
      if (turns.size() <= first + 1) {
        crumb("gen: el mensaje no cabe en el contexto");
        emit(env, sink, "error", "No cabe en el contexto de este modelo (instrucción, habilidades y mensaje). Apaga alguna habilidad, acorta el mensaje, usa la memoria amplia o activa Profundo.", "{}");
        return;
      }
      turns.erase(turns.begin() + static_cast<std::ptrdiff_t>(first));
    }
    // Camino normal de una conversación: el prompt es lo que ya está en memoria más el turno nuevo.
    bool appendOnly = false;
    if (!state->cachedText.empty() && prompt.size() > state->cachedText.size() &&
        prompt.compare(0, state->cachedText.size(), state->cachedText) == 0) {
      const std::vector<llama_token> rest = tokenize(vocab, prompt.substr(state->cachedText.size()), false);
      if (!rest.empty() && static_cast<int32_t>(state->cached.size() + rest.size()) <= nCtx - room) {
        tokens = state->cached;
        tokens.insert(tokens.end(), rest.begin(), rest.end());
        appendOnly = true;
      }
    }
    const int32_t nPrompt = static_cast<int32_t>(tokens.size());
    crumb("gen: plantilla aplicada (" + std::to_string(prompt.size()) + " bytes, " + std::to_string(turns.size()) + " mensajes, hilos " +
          std::to_string(threads) + (noThink == JNI_TRUE ? ", sin razonamiento)" : ")"));

    int32_t reused;
    if (appendOnly) {
      reused = static_cast<int32_t>(state->cached.size());
      state->cachedText.clear();
    } else {
      reused = reuseCache(*state, tokens);
    }
    const auto started = std::chrono::steady_clock::now();
    std::unique_ptr<llama_batch_ext, void (*)(llama_batch_ext *)> batch(llama_batch_ext_init(state->ctx), llama_batch_ext_free);
    // Si empezamos de cero (primera vez o instrucción distinta), se guarda el punto de control tras evaluar solo la instrucción.
    if (reused == 0 && !turns.empty() && turns[0].role == "system") {
      const std::string sysPromptText = formatPrompt(*state, {turns[0]}, false, noThink != JNI_TRUE);
      const std::vector<llama_token> sysTokens = tokenize(vocab, sysPromptText);
      if (sysTokens.size() >= 8 && sysTokens.size() < tokens.size() &&
          std::equal(sysTokens.begin(), sysTokens.end(), tokens.begin())) {
        batchSetTokens(batch.get(), sysTokens.data(), static_cast<int32_t>(sysTokens.size()), 0);
        if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) == 0) {
          state->cached = sysTokens;
          saveSysCheckpoint(*state, sysTokens);
          reused = static_cast<int32_t>(sysTokens.size());
        } else {
          llama_memory_clear(llama_get_memory(state->ctx), true);
        }
      }
    }
    crumb("gen: " + std::to_string(nPrompt) + " tokens de prompt (" + std::to_string(reused) + " ya en memoria)");

    batchSetTokens(batch.get(), tokens.data() + reused, nPrompt - reused, reused);

    crumb("gen: evaluando el prompt");
    if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
      crumb("gen: llama_process falló con el prompt");
      state->cached.clear();
      state->cachedText.clear();
      llama_memory_clear(llama_get_memory(state->ctx), true);
      emit(env, sink, "error", "Falló la evaluación del prompt", "{}");
      return;
    }
    state->cached.insert(state->cached.end(), tokens.begin() + reused, tokens.end());
    state->cachedText = prompt;
    crumb("gen: prompt evaluado en " + std::to_string(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - started).count()) + " ms");

    int64_t ttftUs = 0;
    int generated = 0;
    llama_pos pos = nPrompt;
    // Tope de la respuesta: 2048 tokens o lo que quede de contexto.
    const int maxTokens = std::min(2048, static_cast<int>(nCtx - nPrompt));
    char piece[256];
    std::string pending;  // bytes de un carácter UTF-8 aún incompleto

    while (generated < maxTokens && !state->cancelled.load()) {
      const llama_token next = llama_sampler_sample(sampler, state->ctx, -1);
      if (llama_vocab_is_eog(vocab, next)) break;

      const int n = llama_token_to_piece(vocab, next, piece, sizeof(piece), 0, true);
      if (n > 0) {
        pending.append(piece, static_cast<size_t>(n));
        const size_t whole = completeUtf8Prefix(pending);
        if (whole > 0) {
          emit(env, sink, "token", pending.substr(0, whole), "{}");
          pending.erase(0, whole);
        }
      }
      if (generated == 0) {
        ttftUs = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now() - started).count();
        crumb("gen: primer token");
      }

      generated++;
      if (generated % 64 == 0) crumb("gen: " + std::to_string(generated) + " tokens");
      batchSetTokens(batch.get(), &next, 1, pos);
      pos++;

      if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
        crumb("gen: llama_process falló generando");
        emit(env, sink, "error", "Falló la generación", "{}");
        break;
      }
      state->cached.push_back(next);
      if (n > 0) state->cachedText.append(piece, static_cast<size_t>(n));
    }
    if (!pending.empty()) emit(env, sink, "token", pending, "{}");

    const auto finished = std::chrono::steady_clock::now();
    const int64_t totalUs = std::chrono::duration_cast<std::chrono::microseconds>(finished - started).count();
    if (generated > 0 && !state->cancelled.load()) pushTurnCheckpoint(*state, state->cached);
    crumb("gen: rss " + std::to_string(rssMb()) + " MB");
    crumb("gen: fin (" + std::to_string(generated) + " tokens)");
    emit(env, sink, "usage", "", usageJson(ttftUs, totalUs, nPrompt, generated));
    emit(env, sink, "done", "", "{}");
    crumb("idle");
  } catch (const std::exception & e) {
    crumb(std::string("gen: excepción C++: ") + e.what());
    emit(env, sink, "error", std::string("Excepción en el motor: ") + e.what(), "{}");
  } catch (...) {
    crumb("gen: excepción C++ desconocida");
    emit(env, sink, "error", "Excepción desconocida en el motor", "{}");
  }
}

// Procesa la instrucción antes del primer mensaje (P17-2): queda en la caché KV y el prompt siguiente solo añade lo nuevo.
// Si falla no pasa nada: el mensaje la procesará.
extern "C" JNIEXPORT void JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_warm(
    JNIEnv * env, jobject, jlong handle, jobjectArray jRoles, jobjectArray jContents, jint threads) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state == nullptr) return;
  try {
    std::vector<ChatTurn> turns;
    const jsize count = env->GetArrayLength(jRoles);
    for (jsize i = 0; i < count; ++i) turns.push_back({toString(env, jRoles, i), toString(env, jContents, i)});
    const std::string prompt = formatPrompt(*state, turns, false);
    const std::vector<llama_token> tokens = tokenize(llama_model_get_vocab(state->model), prompt);
    if (tokens.empty() || tokens.size() >= llama_n_ctx(state->ctx)) return;
    llama_set_n_threads(state->ctx, threads, threads);
    const auto t0 = std::chrono::steady_clock::now();
    const int32_t reused = reuseCache(*state, tokens);
    const int32_t pending = static_cast<int32_t>(tokens.size()) - reused;
    std::unique_ptr<llama_batch_ext, void (*)(llama_batch_ext *)> batch(llama_batch_ext_init(state->ctx), llama_batch_ext_free);
    batchSetTokens(batch.get(), tokens.data() + reused, pending, reused);
    if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
      crumb("warm: llama_process falló");
      state->cached.clear();
      state->cachedText.clear();
      llama_memory_clear(llama_get_memory(state->ctx), true);
      return;
    }
    state->cached.insert(state->cached.end(), tokens.begin() + reused, tokens.end());
    state->cachedText = prompt;
    saveSysCheckpoint(*state, state->cached);
    crumb("warm: instrucción procesada (" + std::to_string(pending) + " tokens) en " +
          std::to_string(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count()) + " ms");
    crumb("idle");
  } catch (const std::exception & e) {
    crumb(std::string("warm: excepción C++: ") + e.what());
  } catch (...) {
    crumb("warm: excepción C++ desconocida");
  }
}

// Texto corto aparte de la conversación (P18: convertir un mensaje en una búsqueda). Guarda la memoria, genera con muestreo
// voraz y la restaura, para que el chat no tenga que procesar todo de nuevo. Devuelve "" si no puede.
extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_complete(
    JNIEnv * env, jobject, jlong handle, jobjectArray jRoles, jobjectArray jContents, jint threads, jboolean noThink,
    jint maxTokens, jboolean singleLine) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state == nullptr) return env->NewStringUTF("");
  try {
    std::vector<ChatTurn> turns;
    const jsize count = env->GetArrayLength(jRoles);
    for (jsize i = 0; i < count; ++i) turns.push_back({toString(env, jRoles, i), toString(env, jContents, i)});
    bool jinja = false;
    std::string prompt = formatPrompt(*state, turns, true, noThink != JNI_TRUE, &jinja);
    if (!jinja && noThink == JNI_TRUE) prompt += "<think>\n\n</think>\n\n";
    const llama_vocab * vocab = llama_model_get_vocab(state->model);
    const std::vector<llama_token> tokens = tokenize(vocab, prompt);
    if (tokens.empty() || tokens.size() + static_cast<size_t>(maxTokens) >= llama_n_ctx(state->ctx)) return env->NewStringUTF("");

    state->cancelled.store(false);
    llama_set_n_threads(state->ctx, threads, threads);
    const auto t0 = std::chrono::steady_clock::now();
    std::vector<uint8_t> saved(llama_state_get_size(state->ctx));
    const size_t used = llama_state_get_data(state->ctx, saved.data(), saved.size());
    llama_memory_clear(llama_get_memory(state->ctx), true);

    std::string out;
    {
      std::unique_ptr<llama_batch_ext, void (*)(llama_batch_ext *)> batch(llama_batch_ext_init(state->ctx), llama_batch_ext_free);
      std::unique_ptr<llama_sampler, void (*)(llama_sampler *)> greedy(
          llama_sampler_chain_init(llama_sampler_chain_default_params()), llama_sampler_free);
      // En textos largos el muestreo voraz se queda dando vueltas: una penalización suave lo evita.
      if (singleLine != JNI_TRUE) {
        llama_sampler_chain_add(greedy.get(), llama_sampler_init_penalties(llama_vocab_n_tokens(vocab), 64, 1.1f, 0.0f, 0.0f));
      }
      llama_sampler_chain_add(greedy.get(), llama_sampler_init_greedy());
      batchSetTokens(batch.get(), tokens.data(), static_cast<int32_t>(tokens.size()), 0);
      llama_pos pos = static_cast<llama_pos>(tokens.size());
      if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) == 0) {
        char piece[256];
        for (int i = 0; i < maxTokens && !state->cancelled.load(); ++i) {
          const llama_token next = llama_sampler_sample(greedy.get(), state->ctx, -1);
          if (llama_vocab_is_eog(vocab, next)) break;
          const int n = llama_token_to_piece(vocab, next, piece, sizeof(piece), 0, true);
          if (n > 0) out.append(piece, static_cast<size_t>(n));
          // Solo cuando se pide una línea (búsquedas, ideas): antes se cortaba siempre y los textos largos salían en una línea.
          if (singleLine == JNI_TRUE && out.find('\n') != std::string::npos && out.find_first_not_of(" \n") < out.rfind('\n')) break;
          batchSetTokens(batch.get(), &next, 1, pos++);
          if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) break;
        }
      }
    }

    llama_memory_clear(llama_get_memory(state->ctx), true);
    if (used == 0 || llama_state_set_data(state->ctx, saved.data(), used) == 0) {
      crumb("complete: no se pudo restaurar la memoria, el chat la procesará de nuevo");
      llama_memory_clear(llama_get_memory(state->ctx), true);
      state->cached.clear();
      state->cachedText.clear();
    }
    crumb("complete: " + std::to_string(tokens.size()) + " tokens de entrada, " +
          std::to_string(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count()) +
          " ms, memoria guardada " + std::to_string(used >> 10) + " KiB");
    crumb("idle");
    out.resize(completeUtf8Prefix(out));
    return env->NewStringUTF(out.c_str());
  } catch (const std::exception & e) {
    crumb(std::string("complete: excepción C++: ") + e.what());
  } catch (...) {
    crumb("complete: excepción C++ desconocida");
  }
  // La memoria pudo quedar a medias.
  llama_memory_clear(llama_get_memory(state->ctx), true);
  state->cached.clear();
  state->cachedText.clear();
  return env->NewStringUTF("");
}

// Prueba de rendimiento (P13): prefill de `nPrompt` tokens sintéticos y generación de `nGen` tokens, medidos por separado.
// Devuelve JSON; no contiene texto del usuario ni del modelo (S9).
extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_bench(
    JNIEnv * env, jobject, jlong handle, jint nPrompt, jint nGen, jint threads) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state == nullptr) return env->NewStringUTF("{\"error\":\"Modelo no cargado\"}");

  try {
    if (nPrompt <= 0 || nGen <= 0 || static_cast<uint32_t>(nPrompt + nGen) > llama_n_ctx(state->ctx)) {
      return env->NewStringUTF("{\"error\":\"El prompt y la generación no caben en el contexto\"}");
    }
    state->cancelled.store(false);
    llama_set_n_threads(state->ctx, threads, threads);
    llama_memory_clear(llama_get_memory(state->ctx), true);
    state->cached.clear();
    state->cachedText.clear();
    state->turnCheckpoints.clear();
    llama_sampler_reset(state->sampler);

    // Texto fijo repetido hasta tener tokens de sobra; se recorta a nPrompt.
    const std::string unit = "El rápido zorro marrón salta sobre el perro perezoso mientras la lluvia cae despacio sobre la ciudad. ";
    std::string text;
    for (int i = 0; i < nPrompt / 16 + 8; ++i) text += unit;
    const llama_vocab * vocab = llama_model_get_vocab(state->model);
    const int32_t total = -llama_tokenize(vocab, text.c_str(), static_cast<int32_t>(text.size()), nullptr, 0, true, false);
    if (total < nPrompt) return env->NewStringUTF("{\"error\":\"No se pudo construir el prompt de prueba\"}");
    std::vector<llama_token> tokens(static_cast<size_t>(total));
    if (llama_tokenize(vocab, text.c_str(), static_cast<int32_t>(text.size()), tokens.data(), total, true, false) < 0) {
      return env->NewStringUTF("{\"error\":\"No se pudo tokenizar el prompt de prueba\"}");
    }

    std::unique_ptr<llama_batch_ext, void (*)(llama_batch_ext *)> batch(llama_batch_ext_init(state->ctx), llama_batch_ext_free);
    batchSetTokens(batch.get(), tokens.data(), nPrompt, 0);
    crumb("bench: prefill de " + std::to_string(nPrompt) + " tokens, " + std::to_string(threads) + " hilos");
    const auto t0 = std::chrono::steady_clock::now();
    if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
      crumb("bench: llama_process falló con el prompt");
      return env->NewStringUTF("{\"error\":\"Falló la evaluación del prompt\"}");
    }
    const auto t1 = std::chrono::steady_clock::now();
    crumb("bench: prefill listo");

    // Generación: no se corta en el fin de texto para que todas las pruebas generen los mismos tokens.
    int generated = 0;
    llama_pos pos = nPrompt;
    while (generated < nGen && !state->cancelled.load()) {
      const llama_token next = llama_sampler_sample(state->sampler, state->ctx, -1);
      batchSetTokens(batch.get(), &next, 1, pos);
      pos++;
      if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
        crumb("bench: llama_process falló generando");
        return env->NewStringUTF("{\"error\":\"Falló la generación\"}");
      }
      generated++;
    }
    const auto t2 = std::chrono::steady_clock::now();
    const double prefillMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    const double genMs = std::chrono::duration<double, std::milli>(t2 - t1).count();
    crumb("bench: fin (" + std::to_string(generated) + " tokens)");
    crumb("idle");
    const std::string json = "{\"promptTokens\":" + std::to_string(nPrompt) + ",\"genTokens\":" + std::to_string(generated) +
                             ",\"prefillMs\":" + std::to_string(prefillMs) + ",\"genMs\":" + std::to_string(genMs) +
                             ",\"cancelled\":" + (state->cancelled.load() ? "true" : "false") + "}";
    return env->NewStringUTF(json.c_str());
  } catch (const std::exception & e) {
    crumb(std::string("bench: excepción C++: ") + e.what());
  } catch (...) {
    crumb("bench: excepción C++ desconocida");
  }
  return env->NewStringUTF("{\"error\":\"Excepción en el motor\"}");
}

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_cancel(JNIEnv *, jobject, jlong handle) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state != nullptr) state->cancelled.store(true);
}

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_unloadModel(JNIEnv *, jobject, jlong handle) {
  crumb("unload: liberando");
  {
    std::lock_guard<std::mutex> lock(g_mutex);
    g_models.erase(handle);
  }
  crumb("unload: liberado");
  crumb("idle");
}

// --- Visión (P77): describir una imagen con el complemento mmproj (mtmd, MIT) ---------------------------------------
// Una sola pregunta sobre una imagen, sin streaming (V1). Devuelve la respuesta; si algo falla lanza una excepción con un
// mensaje corto (sin rutas ni texto del usuario, S9). La memoria del chat se vacía: después el chat la procesa de nuevo.
namespace {
void throwJava(JNIEnv * env, const std::string & msg) {
  jclass cls = env->FindClass("java/lang/RuntimeException");
  if (cls != nullptr) env->ThrowNew(cls, msg.c_str());
}
}  // namespace

extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_describeImage(
    JNIEnv * env, jobject, jlong handle, jstring jMmproj, jstring jImage, jstring jPrompt, jint threads, jint maxTokens) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state == nullptr) {
    throwJava(env, "Modelo no cargado");
    return nullptr;
  }
  const char * c1 = env->GetStringUTFChars(jMmproj, nullptr);
  const std::string mmproj(c1);
  env->ReleaseStringUTFChars(jMmproj, c1);
  const char * c2 = env->GetStringUTFChars(jImage, nullptr);
  const std::string image(c2);
  env->ReleaseStringUTFChars(jImage, c2);
  const char * c3 = env->GetStringUTFChars(jPrompt, nullptr);
  const std::string question(c3);
  env->ReleaseStringUTFChars(jPrompt, c3);

  std::string error;
  std::string out;
  mtmd_bitmap * bitmap = nullptr;
  mtmd_input_chunks * chunks = nullptr;
  try {
    if (state->vision == nullptr || state->visionPath != mmproj) {
      if (state->vision != nullptr) {
        mtmd_free(state->vision);
        state->vision = nullptr;
      }
      crumb("vision: cargar complemento");
      mtmd_context_params params = mtmd_context_params_default();
      params.use_gpu = false;
      params.n_threads = threads;
      params.print_timings = false;
      // Menos piezas por imagen en los modelos de resolución variable (Qwen3-VL daba 1587): más rápido y menos memoria.
      params.image_max_tokens = 512;
      // «Detener» corta también la codificación de la imagen, que es lo que más tarda: al pedir cada nodo, si se canceló
      // se pide verlo (ask) y al verlo se devuelve false, que hace que ggml deje de calcular.
      params.cb_eval = [](struct ggml_tensor *, bool ask, void * user) -> bool {
        const bool stop = static_cast<ModelState *>(user)->cancelled.load();
        return ask ? stop : !stop;
      };
      params.cb_eval_user_data = state.get();
      state->vision = mtmd_init_from_file(mmproj.c_str(), state->model, params);
      if (state->vision == nullptr) {
        error = "No se pudo cargar el complemento de visión (¿es el que corresponde a este modelo?)";
      } else {
        state->visionPath = mmproj;
        crumb("vision: complemento ok (rss " + std::to_string(rssMb()) + " MB)");
      }
    }
    if (error.empty() && !mtmd_support_vision(state->vision)) error = "Este complemento no admite imágenes";

    if (error.empty()) {
      mtmd_helper_bitmap_wrapper wrapped = mtmd_helper_bitmap_init_from_file(state->vision, image.c_str(), false, mtmd_helper_init_opt_default());
      bitmap = wrapped.bitmap;
      if (bitmap == nullptr) error = "No se pudo leer la imagen (formatos: JPG, PNG, BMP, GIF)";
    }
    if (error.empty()) {
      state->cancelled.store(false);
      llama_set_n_threads(state->ctx, threads, threads);
      // La memoria del chat no sirve con una imagen en medio: se vacía.
      llama_memory_clear(llama_get_memory(state->ctx), true);
      state->cached.clear();
      state->cachedText.clear();
      state->sysCheckpoint = Checkpoint{};
      state->turnCheckpoints.clear();

      const std::string content = std::string(mtmd_default_marker()) + "\n" + question;
      const std::string prompt = formatPrompt(*state, {ChatTurn{"user", content}});
      mtmd_input_text text{prompt.c_str(), prompt.size(), true, true};
      chunks = mtmd_input_chunks_init();
      const mtmd_bitmap * bitmaps[1] = {bitmap};
      const int32_t rc = mtmd_tokenize(state->vision, chunks, &text, bitmaps, 1);
      if (rc != 0) {
        error = "No se pudo preparar la imagen (código " + std::to_string(rc) + ")";
      } else {
        const int32_t nCtx = static_cast<int32_t>(llama_n_ctx(state->ctx));
        const llama_pos nPos = mtmd_helper_get_n_pos(chunks);
        if (nPos + maxTokens >= nCtx) {
          error = "La imagen no cabe en el contexto del modelo; sube el contexto o usa una imagen más pequeña";
        } else {
          crumb("vision: " + std::to_string(mtmd_helper_get_n_tokens(chunks)) + " tokens de entrada, evaluando");
          const auto t0 = std::chrono::steady_clock::now();
          llama_pos pos = 0;
          const int32_t ev = mtmd_helper_eval_chunks(state->vision, state->ctx, chunks, 0, 0,
                                                     static_cast<int32_t>(llama_n_batch(state->ctx)), true, &pos);
          if (state->cancelled.load()) {
            error = "Cancelado";
          } else if (ev != 0) {
            error = "Falló la lectura de la imagen (código " + std::to_string(ev) + ")";
          } else {
            crumb("vision: imagen evaluada en " + std::to_string(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count()) + " ms");
            const llama_vocab * vocab = llama_model_get_vocab(state->model);
            std::unique_ptr<llama_batch_ext, void (*)(llama_batch_ext *)> batch(llama_batch_ext_init(state->ctx), llama_batch_ext_free);
            llama_sampler_reset(state->sampler);
            char piece[256];
            for (int i = 0; i < maxTokens && !state->cancelled.load(); ++i) {
              const llama_token next = llama_sampler_sample(state->sampler, state->ctx, -1);
              if (llama_vocab_is_eog(vocab, next)) break;
              const int n = llama_token_to_piece(vocab, next, piece, sizeof(piece), 0, true);
              if (n > 0) out.append(piece, static_cast<size_t>(n));
              batchSetTokens(batch.get(), &next, 1, pos++);
              if (llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
                error = "Falló la generación";
                break;
              }
            }
            crumb("vision: fin (" + std::to_string(out.size()) + " bytes, " +
                  std::to_string(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count()) + " ms, rss " + std::to_string(rssMb()) + " MB)");
          }
        }
      }
    }
  } catch (const std::exception & e) {
    crumb(std::string("vision: excepción C++: ") + e.what());
    error = std::string("Excepción en el motor: ") + e.what();
  } catch (...) {
    crumb("vision: excepción C++ desconocida");
    error = "Excepción desconocida en el motor";
  }
  if (chunks != nullptr) mtmd_input_chunks_free(chunks);
  if (bitmap != nullptr) mtmd_bitmap_free(bitmap);
  // Pase lo que pase, la memoria queda vacía para el chat.
  llama_memory_clear(llama_get_memory(state->ctx), true);
  // El complemento ocupa 0,5-1 GB: se libera tras cada imagen (cargarlo de nuevo tarda ≈ 1,5 s). Con él cargado, el chat siguiente
  // iba con el teléfono sin memoria y la app dejaba de responder un rato (casilla 65, compilación 249).
  if (state->vision != nullptr) {
    mtmd_free(state->vision);
    state->vision = nullptr;
    state->visionPath.clear();
  }
  state->cached.clear();
  state->cachedText.clear();
  crumb("idle");
  if (!error.empty()) {
    throwJava(env, error);
    return nullptr;
  }
  out.resize(completeUtf8Prefix(out));
  return env->NewStringUTF(out.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_unloadVision(JNIEnv *, jobject, jlong handle) {
  const std::shared_ptr<ModelState> state = getModel(handle);
  if (state == nullptr || state->vision == nullptr) return;
  mtmd_free(state->vision);
  state->vision = nullptr;
  state->visionPath.clear();
  crumb("vision: complemento liberado");
}

// --- v1 etapa 3: vectores de significado para los documentos -----------------------------------------------------------------
namespace {
std::mutex g_embedMutex;
pyrohorns::Embedder g_embedder;
}  // namespace

// Devuelve los vectores seguidos (textos × dimensión), o null si el modelo no carga o un texto falla.
extern "C" JNIEXPORT jfloatArray JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_embed(JNIEnv * env, jobject, jstring jPath, jobjectArray jTexts, jint threads) {
  std::lock_guard<std::mutex> lock(g_embedMutex);
  try {
    const char * chars = env->GetStringUTFChars(jPath, nullptr);
    const std::string path(chars);
    env->ReleaseStringUTFChars(jPath, chars);
    if (!g_embedder.open(path, threads)) return nullptr;
    const jsize count = env->GetArrayLength(jTexts);
    std::vector<float> all;
    for (jsize i = 0; i < count; ++i) {
      const std::vector<float> v = g_embedder.embed(toString(env, jTexts, i));
      if (v.empty()) return nullptr;
      all.insert(all.end(), v.begin(), v.end());
    }
    jfloatArray out = env->NewFloatArray(static_cast<jsize>(all.size()));
    if (out != nullptr) env->SetFloatArrayRegion(out, 0, static_cast<jsize>(all.size()), all.data());
    return out;
  } catch (...) {
    crumb("embed: excepción");
  }
  return nullptr;
}

extern "C" JNIEXPORT void JNICALL Java_expo_modules_pyrohornsllama_PyroHornsLlamaNative_embedFree(JNIEnv *, jobject) {
  std::lock_guard<std::mutex> lock(g_embedMutex);
  g_embedder.close();
}
