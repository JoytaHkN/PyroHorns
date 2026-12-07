// P85 — Generar imágenes con stable-diffusion.cpp (MIT) y SD 1.5 (CreativeML OpenRAIL-M), decidido por el usuario el 2026-12-03.
// Va en su propia biblioteca (libpyrohorns_sd.so), con su ggml oculto, como whisper: no choca con el de llama.cpp.
// Un solo modelo cargado; la app lo libera al terminar (regla de memoria) y puede cortar la generación.
#include <android/log.h>
#include <jni.h>

#include <atomic>
#include <cstdint>
#include <cstring>
#include <mutex>
#include <string>

#include "stable-diffusion.h"

namespace {

std::mutex g_mutex;
sd_ctx_t * g_ctx = nullptr;
std::atomic<int> g_done{0};
std::atomic<int> g_total{0};
std::string g_error;

void log(const std::string & s) { __android_log_print(ANDROID_LOG_INFO, "PyroHornsSD", "%s", s.c_str()); }

void onProgress(const sd_generation_progress_t * p, void *) {
  if (p == nullptr || p->stage == nullptr || std::strcmp(p->stage, "sampling") != 0) return;
  g_done.store(static_cast<int>(p->completed));
  g_total.store(static_cast<int>(p->total));
}

std::string str(JNIEnv * env, jstring s) {
  const char * c = env->GetStringUTFChars(s, nullptr);
  std::string out(c);
  env->ReleaseStringUTFChars(s, c);
  return out;
}

bool ok(sd_status_t s, const char * what) {
  if (s == SD_STATUS_OK) return true;
  const char * e = sd_get_last_error();
  g_error = std::string(what) + ": " + (e != nullptr ? e : "error");
  log(g_error);
  return false;
}

}  // namespace

extern "C" JNIEXPORT jboolean JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsImageNative_load(JNIEnv * env, jobject, jstring jPath, jint threads, jstring jTaesd) {
  std::lock_guard<std::mutex> lock(g_mutex);
  if (g_ctx != nullptr) {
    sd_ctx_free(g_ctx);
    g_ctx = nullptr;
  }
  g_error.clear();
  // Sin esto, mientras cargaba se veía el «paso 6 de 6» de la imagen anterior.
  g_done.store(0);
  g_total.store(0);
  sd_ctx_opt_t * opt = sd_ctx_opt_create();
  if (opt == nullptr) return JNI_FALSE;
  const std::string path = str(env, jPath);
  // TAESD (MIT): decodificador pequeño que sustituye al VAE del modelo; el paso final pasa de minutos a segundos.
  const std::string taesd = str(env, jTaesd);
  const bool set = ok(sd_opt_set_string(opt, "model_path", path.c_str()), "model_path") &&
                   (taesd.empty() || ok(sd_opt_set_string(opt, "taesd_path", taesd.c_str()), "taesd_path")) &&
                   ok(sd_opt_set_int(opt, "n_threads", threads), "n_threads") &&
                   // Atención «flash»: mismo resultado, sin la matriz intermedia (menos memoria y menos cálculo por paso).
                   ok(sd_opt_set_bool(opt, "diffusion_flash_attn", true), "flash_attn") && ok(sd_ctx_create(opt, &g_ctx), "cargar");
  sd_opt_free(opt);
  if (!set) {
    g_ctx = nullptr;
    return JNI_FALSE;
  }
  sd_ctx_set_progress_callback(g_ctx, onProgress, nullptr, nullptr);
  log("modelo de imágenes listo");
  return JNI_TRUE;
}

// Devuelve [canales, ancho, alto] (3 enteros de 4 bytes, little endian) seguidos de los píxeles intercalados; null si falla.
extern "C" JNIEXPORT jbyteArray JNICALL
Java_expo_modules_pyrohornsllama_PyroHornsImageNative_generate(
    JNIEnv * env, jobject, jstring jPrompt, jstring jNegative, jint width, jint height, jint steps, jlong seed, jfloat cfg,
    jstring jMethod, jstring jLora) {
  std::lock_guard<std::mutex> lock(g_mutex);
  if (g_ctx == nullptr) {
    g_error = "No hay modelo de imágenes cargado";
    return nullptr;
  }
  g_done.store(0);
  g_total.store(steps);
  g_error.clear();
  sd_cancel_generation(g_ctx, SD_CANCEL_RESET);
  sd_img_gen_opt_t * opt = sd_img_gen_opt_create();
  if (opt == nullptr) return nullptr;
  const std::string prompt = str(env, jPrompt);
  const std::string negative = str(env, jNegative);
  // P85 (a+b+c): «lcm» con DreamShaper 8 LCM o con el LCM-LoRA (6 pasos); «euler_a» con SD 1.5 sola (20 pasos).
  const std::string method = str(env, jMethod);
  const std::string lora = str(env, jLora);
  if (!lora.empty()) {
    sd_lora_t l{false, 1.0f, lora.c_str()};
    if (!ok(sd_opt_set_loras(opt, "loras", &l, 1), "lora")) {
      sd_opt_free(opt);
      return nullptr;
    }
  }
  sd_result_t * result = nullptr;
  const bool set = ok(sd_opt_set_string(opt, "prompt", prompt.c_str()), "prompt") &&
                   ok(sd_opt_set_string(opt, "negative_prompt", negative.c_str()), "negative_prompt") &&
                   ok(sd_opt_set_int(opt, "width", width), "width") && ok(sd_opt_set_int(opt, "height", height), "height") &&
                   ok(sd_opt_set_int(opt, "seed", seed), "seed") && ok(sd_opt_set_int(opt, "sample.steps", steps), "steps") &&
                   ok(sd_opt_set_string(opt, "sample.method", method.empty() ? "euler_a" : method.c_str()), "method") &&
                   ok(sd_opt_set_float(opt, "sample.guidance.txt_cfg", cfg), "cfg") &&
                   ok(sd_generate_image(g_ctx, opt, &result), "generar");
  sd_opt_free(opt);
  if (!set || result == nullptr || sd_result_get_image_count(result) == 0) {
    sd_result_free(result);
    if (g_error.empty()) g_error = "La generación no devolvió imagen";
    return nullptr;
  }
  const sd_tensor_t * image = sd_result_get_image(result, 0);
  const int32_t c = static_cast<int32_t>(sd_tensor_dim(image, 0));
  const int32_t w = static_cast<int32_t>(sd_tensor_dim(image, 1));
  const int32_t h = static_cast<int32_t>(sd_tensor_dim(image, 2));
  const size_t bytes = sd_tensor_byte_size(image);
  jbyteArray out = env->NewByteArray(static_cast<jsize>(12 + bytes));
  const int32_t header[3] = {c, w, h};
  env->SetByteArrayRegion(out, 0, 12, reinterpret_cast<const jbyte *>(header));
  env->SetByteArrayRegion(out, 12, static_cast<jsize>(bytes), reinterpret_cast<const jbyte *>(sd_tensor_data(image)));
  sd_result_free(result);
  return out;
}

extern "C" JNIEXPORT jintArray JNICALL Java_expo_modules_pyrohornsllama_PyroHornsImageNative_progress(JNIEnv * env, jobject) {
  jintArray out = env->NewIntArray(2);
  const jint v[2] = {g_done.load(), g_total.load()};
  env->SetIntArrayRegion(out, 0, 2, v);
  return out;
}

// Sin el candado: tiene que poder cortar una generación en curso.
extern "C" JNIEXPORT void JNICALL Java_expo_modules_pyrohornsllama_PyroHornsImageNative_cancel(JNIEnv *, jobject) {
  sd_ctx_t * ctx = g_ctx;
  if (ctx != nullptr) sd_cancel_generation(ctx, SD_CANCEL_ALL);
}

extern "C" JNIEXPORT void JNICALL Java_expo_modules_pyrohornsllama_PyroHornsImageNative_free(JNIEnv *, jobject) {
  std::lock_guard<std::mutex> lock(g_mutex);
  if (g_ctx != nullptr) sd_ctx_free(g_ctx);
  g_ctx = nullptr;
}

extern "C" JNIEXPORT jstring JNICALL Java_expo_modules_pyrohornsllama_PyroHornsImageNative_lastError(JNIEnv * env, jobject) {
  return env->NewStringUTF(g_error.c_str());
}
