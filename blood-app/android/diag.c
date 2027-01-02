// Diagnóstico de «PyroHorns Blood» (P109): el APK se cerraba sin dejar rastro. Este archivo escribe qué pasó en
// /sdcard/Android/data/com.pyrohorns.blood/files/diagnostico.txt (se lee desde la app principal, que tiene acceso a los archivos):
// CPU, señales fatales (con su dirección) y marcas de avance que pone el código de Blood.
#define _GNU_SOURCE
#include <errno.h>
#include <stdlib.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include <android/log.h>
#include "AndroidApp.h"

static int g_fd = -1;
static uint8_t g_visto[1024];
static int g_total = 0;

#include <pthread.h>
#include <time.h>
#include <sys/syscall.h>
static char g_pend[65536];
static void abrir_registro(void);
static pthread_mutex_t g_mu = PTHREAD_MUTEX_INITIALIZER;
static double g_t0 = 0;
static double mono(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (double)t.tv_sec + (double)t.tv_nsec / 1e9;
}
// Una línea del registro: «+segundos [hilo] texto», al archivo (sin búfer) y a logcat.
static void abrir_registro(void) {
    const char *ruta = "/sdcard/IA/Proyectos/APK IA/diagnosticos/blood-ultimo.log";
    static int rotado = 0;
    if (!rotado) {
        // Solo se rota el anterior la primera vez que se logra abrir.
        int t = open(ruta, O_WRONLY | O_CREAT | O_APPEND, 0664);
        if (t >= 0) {
            close(t);
            rename(ruta, "/sdcard/IA/Proyectos/APK IA/diagnosticos/blood-anterior.log");
            rotado = 1;
        }
    }
    g_fd = open(ruta, O_WRONLY | O_CREAT | O_TRUNC, 0664);
    if (g_fd < 0) g_fd = open("/sdcard/Android/data/com.pyrohorns.blood/files/diagnostico.txt", O_WRONLY | O_CREAT | O_TRUNC, 0664);
    if (g_fd >= 0) {
        char b[160];
        snprintf(b, sizeof b, "registro abierto (errno previo %s)\n", strerror(errno));
        (void)!write(g_fd, b, strlen(b));
        (void)!write(g_fd, g_pend, strlen(g_pend));
        g_pend[0] = 0;
    }
}
static void linea(const char *t) {
    char pre[64];
    snprintf(pre, sizeof pre, "+%8.3f [%ld] ", mono() - g_t0, (long)syscall(SYS_gettid));
    pthread_mutex_lock(&g_mu);
    // Si al arrancar no había permiso de archivos, se reintenta cada segundo y se vuelca lo pendiente.
    static double ult_intento = 0;
    if (g_fd < 0 && mono() - ult_intento > 1.0) {
        ult_intento = mono();
        abrir_registro();
    }
    if (g_fd < 0) {
        size_t cab = strlen(g_pend);
        if (cab < sizeof g_pend - 200) cab += (size_t)snprintf(g_pend + cab, sizeof g_pend - cab, "%s%s\n", pre, t);
    }
    if (g_fd >= 0) {
        (void)!write(g_fd, pre, strlen(pre));
        (void)!write(g_fd, t, strlen(t));
        size_t n = strlen(t);
        if (n == 0 || t[n - 1] != '\n') (void)!write(g_fd, "\n", 1);
    }
    pthread_mutex_unlock(&g_mu);
    __android_log_write(ANDROID_LOG_INFO, "PyroHornsBlood", t);
}
void pyro_log(const char *t) { linea(t); }
static long rss_kb(void) {
    FILE *f = fopen("/proc/self/status", "r");
    long v = -1;
    if (f) {
        char l[128];
        while (fgets(l, sizeof l, f)) if (!strncmp(l, "VmRSS:", 6)) { v = atol(l + 6); break; }
        fclose(f);
    }
    return v;
}
void pyro_log_memoria(const char *donde) {
    char b[160];
    snprintf(b, sizeof b, "memoria %s: RSS %ld kB", donde, rss_kb());
    linea(b);
}
// Cada evento que llega a Blood (menos los cuadros, que se cuentan y se resumen cada segundo y medio).
static int g_cuadros = 0;
static double g_ult = 0, g_max = 0, g_ult_res = 0;
int32_t pyro_evento(int32_t kind, int32_t a, int32_t b) {
    double t = mono();
    if (kind == 1 /* cuadro */) {
        g_cuadros++;
        if (g_ult > 0 && t - g_ult > g_max) g_max = t - g_ult;
        g_ult = t;
        if (t - g_ult_res > 1.5) {
            char x[160];
            snprintf(x, sizeof x, "cuadros: %d en %.1f s, intervalo máximo %.0f ms, RSS %ld kB", g_cuadros, t - g_ult_res, g_max * 1000.0, rss_kb());
            linea(x);
            g_cuadros = 0; g_max = 0; g_ult_res = t;
        }
        return 0;
    }
    char x[120];
    snprintf(x, sizeof x, "evento tipo %d a=%d b=%d", kind, a, b);
    linea(x);
    return 0;
}

static void manejar(int sig, siginfo_t *info, void *ctx) {
    (void)ctx;
    char b[160];
    snprintf(b, sizeof b, "SEÑAL %d (código %d) en la dirección %p\n", sig, info ? info->si_code : -1, info ? info->si_addr : NULL);
    linea(b);
    const char *m = blood_last_trap_msg();
    if (m && *m) {
        snprintf(b, sizeof b, "trampa de Blood: %d %s\n", blood_last_trap_code(), m);
        linea(b);
    }
    signal(sig, SIG_DFL);
    raise(sig);
}

__attribute__((constructor)) static void pyro_diag_init(void) {
    g_t0 = mono();
    const char *dir = "/sdcard/Android/data/com.pyrohorns.blood/files";
    mkdir("/sdcard/Android/data/com.pyrohorns.blood", 0775);
    mkdir(dir, 0775);
    abrir_registro();
    char b[200];
    snprintf(b, sizeof b, "biblioteca cargada (PyroHorns Blood B1b, pid %d, registro %s)\n", (int)getpid(), g_fd >= 0 ? "ok" : strerror(errno));
    linea(b);
    FILE *f = fopen("/proc/cpuinfo", "r");
    if (f) {
        char l[512];
        int n = 0;
        while (fgets(l, sizeof l, f) && n < 12) {
            if (!strncmp(l, "Features", 8) || !strncmp(l, "CPU part", 8) || !strncmp(l, "CPU implementer", 15) || !strncmp(l, "Hardware", 8)) {
                linea(l);
                n++;
            }
        }
        fclose(f);
    }
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_sigaction = manejar;
    sa.sa_flags = SA_SIGINFO;
    sigemptyset(&sa.sa_mask);
    int sigs[] = {SIGILL, SIGSEGV, SIGABRT, SIGBUS, SIGFPE, SIGTRAP};
    for (unsigned i = 0; i < sizeof sigs / sizeof *sigs; i++) sigaction(sigs[i], &sa, NULL);
}

// Marca de avance desde Blood: cada número se anota la primera vez (y cuántas veces en total).
int32_t pyro_marca(int32_t n) {
    g_total++;
    if (n >= 0 && n < 1024 && !g_visto[n]) {
        g_visto[n] = 1;
        char b[160];
        const char *m = blood_last_trap_msg();
        snprintf(b, sizeof b, "marca %d (llamada %d)%s%s\n", n, g_total, m && *m ? " trampa: " : "", m && *m ? m : "");
        linea(b);
    }
    return 0;
}

// Novedades (P115): se avisan una vez por versión. La versión vista se guarda en la carpeta de la app.
#define PYRO_VERSION "B2d"
#define RUTA_VISTA "/sdcard/Android/data/com.pyrohorns.blood/files/version_vista"
int32_t pyro_novedades(void) {
    char b[32] = {0};
    FILE *f = fopen(RUTA_VISTA, "r");
    if (f) { if (!fgets(b, sizeof b, f)) b[0] = 0; fclose(f); }
    int pendiente = strncmp(b, PYRO_VERSION, strlen(PYRO_VERSION)) != 0;
    char x[80];
    snprintf(x, sizeof x, "novedades: vista «%s», actual %s → %s", b, PYRO_VERSION, pendiente ? "se avisa" : "ya vistas");
    linea(x);
    return pendiente;
}
int32_t pyro_novedades_vistas(void) {
    FILE *f = fopen(RUTA_VISTA, "w");
    if (f) { fputs(PYRO_VERSION, f); fclose(f); }
    linea("novedades marcadas como vistas");
    return 0;
}
