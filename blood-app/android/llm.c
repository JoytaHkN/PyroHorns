// B1a (P110): el modelo local de «PyroHorns Blood». llama.cpp (el mismo de la app principal) corre en un hilo propio; Blood solo
// pide «iniciar» y lee el estado y el texto. Las variantes de CPU de ggml se cargan de la carpeta de bibliotecas de la app
// (la de este mismo .so), como hace el motor de la app principal.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <android/log.h>
#include "ggml.h"
#include "ggml-backend.h"
#include "llama.h"

#define MAX_TEXTO 16384
#define MAX_NUEVOS 160

static pthread_mutex_t g_mu = PTHREAD_MUTEX_INITIALIZER;
static char g_texto[MAX_TEXTO];
static size_t g_n = 0;
// 0 = libre, 1 = cargando, 2 = generando, 3 = listo, -1 = error (el motivo queda en el texto).
static volatile int g_estado = 0;
static volatile int g_tps10 = 0;
static char g_cola[8192];
static size_t g_cola_n = 0;

static const char *RUTAS[] = {
    "/sdcard/IA/Proyectos/APK IA/Qwen3-1.7B-Q4_K_M.gguf",
    "/sdcard/Android/data/com.pyrohorns.blood/files/modelo.gguf",
};
static const char *PREGUNTA = "Explica en dos frases por qué el cielo es azul.";

static void poner(const char *t, size_t n) {
    pthread_mutex_lock(&g_mu);
    if (g_n + n >= MAX_TEXTO) n = MAX_TEXTO - 1 - g_n;
    memcpy(g_texto + g_n, t, n);
    g_n += n;
    g_texto[g_n] = 0;
    pthread_mutex_unlock(&g_mu);
}
extern void pyro_log(const char *t);
static void fallar(const char *m) {
    pyro_log(m);
    pthread_mutex_lock(&g_mu);
    g_n = 0;
    pthread_mutex_unlock(&g_mu);
    poner(m, strlen(m));
    __android_log_write(ANDROID_LOG_ERROR, "PyroHornsBlood", m);
    g_estado = -1;
}
static double ahora(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (double)t.tv_sec + (double)t.tv_nsec / 1e9;
}
extern void pyro_log(const char *t);
extern void pyro_log_memoria(const char *donde);
static void reg(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
#include <stdarg.h>
static void reg(const char *fmt, ...) {
    char b[600];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(b, sizeof b, fmt, ap);
    va_end(ap);
    pyro_log(b);
}
// Lo que dicen llama.cpp y ggml (carga, variantes de CPU, errores) va al registro, línea por línea.
static void registro_ggml(enum ggml_log_level l, const char *t, void *u) {
    (void)u;
    if (!t) return;
    char b[400];
    size_t n = strlen(t);
    if (n >= sizeof b) n = sizeof b - 1;
    memcpy(b, t, n);
    while (n && (b[n - 1] == '\n' || b[n - 1] == '\r')) n--;
    b[n] = 0;
    if (n) reg("ggml[%d] %s", (int)l, b);
}
static void aqui(void) {}

static const char *PREGUNTAS[] = {
    "Explica en dos frases por qué el cielo es azul.",
    "Dame tres ideas para una app de notas en el teléfono.",
    "¿Qué diferencia hay entre RAM y almacenamiento? Responde corto.",
    "Escribe un poema de cuatro versos sobre el fuego.",
};
#define N_PREGUNTAS 4
#define MAX_HIST 40
static char *g_rol[MAX_HIST];
static char *g_msg[MAX_HIST];
static int g_nh = 0;
static pthread_cond_t g_cv = PTHREAD_COND_INITIALIZER;
static int g_pend = -1;          // pregunta pedida (índice) o -1
static int g_nueva = 0;          // reiniciar la conversación
static int g_vivo = 0;

static llama_token g_cache[2048];
static int g_ncache = 0;
static void hist_limpiar(void) {
    g_ncache = 0;
    for (int i = 0; i < g_nh; i++) { free(g_rol[i]); free(g_msg[i]); }
    g_nh = 0;
}
static void hist_poner(const char *rol, const char *m) {
    if (g_nh >= MAX_HIST) return;
    g_rol[g_nh] = strdup(rol);
    g_msg[g_nh] = strdup(m);
    g_nh++;
}

static void *trabajo(void *arg) {
    (void)arg;
    g_estado = 1;
    reg("hilo del modelo iniciado");
    pyro_log_memoria("antes de cargar");
    llama_log_set(registro_ggml, NULL);
    ggml_log_set(registro_ggml, NULL);
    Dl_info di;
    if (dladdr((void *)aqui, &di) && di.dli_fname) {
        char dir[512];
        strncpy(dir, di.dli_fname, sizeof dir - 1);
        dir[sizeof dir - 1] = 0;
        char *s = strrchr(dir, '/');
        reg("biblioteca en %s", di.dli_fname);
        if (s) {
            *s = 0;
            ggml_backend_load_all_from_path(dir);
        }
    }
    llama_backend_init();
    reg("sistema: %s", llama_print_system_info());
    struct llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    struct llama_model *modelo = NULL;
    double tc = ahora();
    for (unsigned i = 0; i < sizeof RUTAS / sizeof *RUTAS && !modelo; i++) {
        reg("probando modelo %s", RUTAS[i]);
        modelo = llama_model_load_from_file(RUTAS[i], mp);
        reg("resultado: %s", modelo ? "cargado" : "no se pudo");
    }
    if (!modelo) { fallar("No se encontró el modelo. Dale permiso de archivos a la app y deja Qwen3-1.7B-Q4_K_M.gguf en «APK IA»."); g_vivo = 0; return NULL; }
    reg("modelo cargado en %.1f s", ahora() - tc);
    pyro_log_memoria("con el modelo");
    struct llama_context_params cp = llama_context_default_params();
    cp.n_ctx = 2048;
    cp.n_batch = 512;
    cp.n_threads = 4;
    cp.n_threads_batch = 4;
    struct llama_context *ctx = llama_init_from_model(modelo, cp);
    if (!ctx) { llama_model_free(modelo); fallar("No se pudo crear el contexto del modelo."); g_vivo = 0; return NULL; }
    pyro_log_memoria("con el contexto");
    const struct llama_vocab *vocab = llama_model_get_vocab(modelo);
    const char *tpl = llama_model_chat_template(modelo, NULL);
    reg("plantilla de chat: %s", tpl ? "sí" : "no");
    g_estado = 4; // modelo listo, esperando preguntas

    for (;;) {
        pthread_mutex_lock(&g_mu);
        while (g_pend < 0 && !g_nueva) pthread_cond_wait(&g_cv, &g_mu);
        int q = g_pend;
        int nueva = g_nueva;
        g_pend = -1;
        g_nueva = 0;
        pthread_mutex_unlock(&g_mu);
        if (nueva) {
            hist_limpiar();
            llama_memory_clear(llama_get_memory(ctx), true);
            pthread_mutex_lock(&g_mu); g_n = 0; g_texto[0] = 0; pthread_mutex_unlock(&g_mu);
            reg("conversación nueva");
            g_estado = 4;
            continue;
        }
        if (q < 0 || q >= N_PREGUNTAS) continue;
        reg("pregunta %d: %s", q, PREGUNTAS[q]);
        { char u[400]; snprintf(u, sizeof u, "%s /no_think", PREGUNTAS[q]); hist_poner("user", u); }
        char cab[300];
        snprintf(cab, sizeof cab, "\n\n► %s\n\n", PREGUNTAS[q]);
        poner(cab, strlen(cab));
        // Se reconstruye todo el diálogo con la plantilla y se procesa desde cero (el historial es corto).
        struct llama_chat_message cm[MAX_HIST];
        for (int i = 0; i < g_nh; i++) { cm[i].role = g_rol[i]; cm[i].content = g_msg[i]; }
        static char plantilla[32768];
        int pn = tpl ? llama_chat_apply_template(tpl, cm, (size_t)g_nh, true, plantilla, sizeof plantilla - 1) : -1;
        if (pn <= 0 || (size_t)pn >= sizeof plantilla) { snprintf(plantilla, sizeof plantilla, "%s", PREGUNTAS[q]); pn = (int)strlen(plantilla); }
        plantilla[pn] = 0;
        static llama_token toks[2048];
        int nt = llama_tokenize(vocab, plantilla, pn, toks, 2048, true, true);
        if (nt <= 0 || nt > 1700) {
            reg("la conversación no cabe (%d tokens): se reinicia", nt);
            hist_limpiar();
            llama_memory_clear(llama_get_memory(ctx), true);
            poner("[conversación reiniciada: no cabía]\n", 36);
            g_estado = 4;
            continue;
        }
        // Reutiliza la memoria del contexto: solo se procesa lo que cambió desde el turno anterior.
        int comun = 0;
        while (comun < g_ncache && comun < nt - 1 && g_cache[comun] == toks[comun]) comun++;
        if (comun < g_ncache) llama_memory_seq_rm(llama_get_memory(ctx), 0, comun, -1);
        reg("contexto reutilizado: %d de %d tokens", comun, nt);
        struct llama_sampler *ms = llama_sampler_chain_init(llama_sampler_chain_default_params());
        llama_sampler_chain_add(ms, llama_sampler_init_greedy());
        g_estado = 2;
        g_tps10 = 0;
        double t0 = ahora();
        reg("procesando %d tokens de entrada", nt);
        struct llama_batch b = llama_batch_get_one(toks + comun, nt - comun);
        int nuevos = 0;
        int ndec = 0;
        int ok = 1;
        static llama_token gen[512];
        int mostrado = 0;
        g_ncache = 0;
        char resp[8192];
        size_t rn = 0;
        resp[0] = 0;
        double tprimero = 0;
        while (nuevos < 300) {
            if (llama_decode(ctx, b) != 0) { reg("llama_decode falló"); g_ncache = 0; ok = 0; llama_memory_clear(llama_get_memory(ctx), true); poner("\n[falló el modelo]", 17); break; }
            if (nuevos == 0) { tprimero = ahora() - t0; reg("primer token tras %.2f s", tprimero); }
            llama_token t = llama_sampler_sample(ms, ctx, -1);
            if (nuevos > 0) ndec = nuevos; // el token anterior ya entró al contexto con este decode
            if (llama_vocab_is_eog(vocab, t)) { reg("fin del turno tras %d tokens", nuevos); break; }
            gen[nuevos] = t;
            char pieza[256];
            int n = llama_token_to_piece(vocab, t, pieza, sizeof pieza, 0, true);
            // No se muestran las marcas de «pensar» ni los saltos de línea que quedan al principio.
            if (n > 0 && ((n == 7 && !memcmp(pieza, "<think>", 7)) || (n == 8 && !memcmp(pieza, "</think>", 8)))) n = 0;
            if (n > 0 && !mostrado) { int k = 0; while (k < n && (pieza[k] == '\n' || pieza[k] == ' ')) k++; if (k == n) n = 0; }
            if (n > 0) mostrado = 1;
            if (n > 0) {
                poner(pieza, (size_t)n);
                if (rn + (size_t)n < sizeof resp - 1) { memcpy(resp + rn, pieza, (size_t)n); rn += (size_t)n; resp[rn] = 0; }
            }
            nuevos++;
            double dt = ahora() - t0 - tprimero;
            if (dt > 0.2) g_tps10 = (int)(10.0 * nuevos / dt);
            if (nuevos % 25 == 0) reg("%d tokens, %d.%d tok/s", nuevos, g_tps10 / 10, g_tps10 % 10);
            b = llama_batch_get_one(&t, 1);
        }
        if (nuevos < 300) { /* el ciclo terminó por fin de turno: todos los tokens generados entraron */ ndec = nuevos; }
        if (ndec > nuevos) ndec = nuevos;
        if (ok && nt + ndec <= 2048) {
            memcpy(g_cache, toks, sizeof(llama_token) * (size_t)nt);
            memcpy(g_cache + nt, gen, sizeof(llama_token) * (size_t)ndec);
            g_ncache = nt + ndec;
        }
        reg("respuesta lista: %d tokens, %.1f s, %d.%d tok/s", nuevos, ahora() - t0, g_tps10 / 10, g_tps10 % 10);
        pyro_log_memoria("tras responder");
        hist_poner("assistant", resp);
        llama_sampler_free(ms);
        if (g_estado != -1) g_estado = 3;
    }
    return NULL;
}

int32_t pyro_llm_iniciar(void) {
    if (g_vivo) return 0;
    g_vivo = 1;
    pthread_t h;
    pthread_attr_t at;
    pthread_attr_init(&at);
    pthread_attr_setdetachstate(&at, PTHREAD_CREATE_DETACHED);
    int r = pthread_create(&h, &at, trabajo, NULL);
    if (r != 0) { g_vivo = 0; reg("no se pudo crear el hilo: %d", r); }
    return r == 0 ? 1 : -1;
}
// Pide una pregunta rápida (0..3) o, con -1, empezar una conversación nueva.
int32_t pyro_llm_preguntar(int32_t q) {
    if (!g_vivo || g_estado == 1 || g_estado == 2) return 0;
    pthread_mutex_lock(&g_mu);
    if (q < 0) g_nueva = 1; else g_pend = q;
    pthread_cond_signal(&g_cv);
    pthread_mutex_unlock(&g_mu);
    return 1;
}
int32_t pyro_llm_largo(void) { return (int32_t)g_n; }
int32_t pyro_llm_estado(void) { return g_estado; }
int32_t pyro_llm_tps10(void) { return g_tps10; }

// Toma la cola del texto (lo último, sin cortar un carácter UTF-8 por la mitad) y devuelve cuántos bytes tiene; se leen con pyro_llm_byte.
int32_t pyro_llm_cola(void) {
    pthread_mutex_lock(&g_mu);
    size_t ini = g_n > 8000 ? g_n - 8000 : 0;
    while (ini < g_n && ((unsigned char)g_texto[ini] & 0xC0) == 0x80) ini++;
    size_t fin = g_n;
    // Si el final quedó a medias, se recorta hasta el último carácter completo.
    size_t k = fin;
    while (k > ini && ((unsigned char)g_texto[k - 1] & 0xC0) == 0x80) k--;
    if (k > ini) {
        unsigned char c = (unsigned char)g_texto[k - 1];
        size_t need = c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 1;
        if (need > 1 && fin - (k - 1) < need) fin = k - 1;
    }
    g_cola_n = fin - ini;
    if (g_cola_n > sizeof g_cola) g_cola_n = sizeof g_cola;
    memcpy(g_cola, g_texto + ini, g_cola_n);
    pthread_mutex_unlock(&g_mu);
    return (int32_t)g_cola_n;
}
int32_t pyro_llm_byte(int32_t i) { return i >= 0 && (size_t)i < g_cola_n ? (unsigned char)g_cola[i] : 0; }
