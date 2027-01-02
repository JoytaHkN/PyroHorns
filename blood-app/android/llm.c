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
static char g_cola[1024];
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
static void fallar(const char *m) {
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
static void silencio(enum ggml_log_level l, const char *t, void *u) {
    (void)l; (void)t; (void)u;
}
static void aqui(void) {}

static void *trabajo(void *arg) {
    (void)arg;
    g_estado = 1;
    pthread_mutex_lock(&g_mu);
    g_n = 0;
    g_texto[0] = 0;
    pthread_mutex_unlock(&g_mu);
    g_tps10 = 0;
    llama_log_set(silencio, NULL);
    Dl_info di;
    if (dladdr((void *)aqui, &di) && di.dli_fname) {
        char dir[512];
        strncpy(dir, di.dli_fname, sizeof dir - 1);
        dir[sizeof dir - 1] = 0;
        char *s = strrchr(dir, '/');
        if (s) {
            *s = 0;
            ggml_backend_load_all_from_path(dir);
        }
    }
    llama_backend_init();
    struct llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    struct llama_model *modelo = NULL;
    for (unsigned i = 0; i < sizeof RUTAS / sizeof *RUTAS && !modelo; i++) modelo = llama_model_load_from_file(RUTAS[i], mp);
    if (!modelo) return fallar("No se encontró el modelo. Dale permiso de archivos a la app y deja Qwen3-1.7B-Q4_K_M.gguf en «APK IA»."), NULL;
    struct llama_context_params cp = llama_context_default_params();
    cp.n_ctx = 1024;
    cp.n_batch = 512;
    cp.n_threads = 4;
    cp.n_threads_batch = 4;
    struct llama_context *ctx = llama_init_from_model(modelo, cp);
    if (!ctx) {
        llama_model_free(modelo);
        return fallar("No se pudo crear el contexto del modelo."), NULL;
    }
    const struct llama_vocab *vocab = llama_model_get_vocab(modelo);
    // El mensaje con la plantilla del modelo; si no la entiende, el texto tal cual.
    char plantilla[8192];
    struct llama_chat_message msg = {"user", PREGUNTA};
    const char *tpl = llama_model_chat_template(modelo, NULL);
    int pn = tpl ? llama_chat_apply_template(tpl, &msg, 1, true, plantilla, sizeof plantilla - 1) : -1;
    const char *entrada = PREGUNTA;
    if (pn > 0 && (size_t)pn < sizeof plantilla) {
        plantilla[pn] = 0;
        entrada = plantilla;
    }
    llama_token toks[1024];
    int nt = llama_tokenize(vocab, entrada, (int32_t)strlen(entrada), toks, 1024, true, true);
    if (nt <= 0) {
        llama_free(ctx);
        llama_model_free(modelo);
        return fallar("No se pudo convertir la pregunta en tokens."), NULL;
    }
    struct llama_sampler *ms = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(ms, llama_sampler_init_greedy());
    struct llama_batch b = llama_batch_get_one(toks, nt);
    g_estado = 2;
    double t0 = ahora();
    int nuevos = 0;
    while (nuevos < MAX_NUEVOS) {
        if (llama_decode(ctx, b) != 0) {
            fallar("El modelo falló al procesar el texto.");
            break;
        }
        llama_token t = llama_sampler_sample(ms, ctx, -1);
        if (llama_vocab_is_eog(vocab, t)) break;
        char pieza[256];
        int n = llama_token_to_piece(vocab, t, pieza, sizeof pieza, 0, true);
        if (n > 0) poner(pieza, (size_t)n);
        nuevos++;
        double dt = ahora() - t0;
        if (dt > 0.2) g_tps10 = (int)(10.0 * nuevos / dt);
        b = llama_batch_get_one(&t, 1);
    }
    llama_sampler_free(ms);
    llama_free(ctx);
    llama_model_free(modelo);
    if (g_estado != -1) g_estado = 3;
    return NULL;
}

int32_t pyro_llm_iniciar(void) {
    if (g_estado == 1 || g_estado == 2) return 0;
    pthread_t h;
    pthread_attr_t at;
    pthread_attr_init(&at);
    pthread_attr_setdetachstate(&at, PTHREAD_CREATE_DETACHED);
    int r = pthread_create(&h, &at, trabajo, NULL);
    return r == 0 ? 1 : -1;
}
int32_t pyro_llm_estado(void) { return g_estado; }
int32_t pyro_llm_tps10(void) { return g_tps10; }

// Toma la cola del texto (lo último, sin cortar un carácter UTF-8 por la mitad) y devuelve cuántos bytes tiene; se leen con pyro_llm_byte.
int32_t pyro_llm_cola(void) {
    pthread_mutex_lock(&g_mu);
    size_t ini = g_n > 700 ? g_n - 700 : 0;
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
