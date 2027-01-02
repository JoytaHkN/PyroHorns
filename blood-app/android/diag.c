// Diagnóstico de «PyroHorns Blood» (P109): el APK se cerraba sin dejar rastro. Este archivo escribe qué pasó en
// /sdcard/Android/data/com.pyrohorns.blood/files/diagnostico.txt (se lee desde la app principal, que tiene acceso a los archivos):
// CPU, señales fatales (con su dirección) y marcas de avance que pone el código de Blood.
#include <errno.h>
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

static void linea(const char *t) {
    if (g_fd >= 0) {
        (void)!write(g_fd, t, strlen(t));
    }
    __android_log_write(ANDROID_LOG_INFO, "PyroHornsBlood", t);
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
    const char *dir = "/sdcard/Android/data/com.pyrohorns.blood/files";
    mkdir("/sdcard/Android/data/com.pyrohorns.blood", 0775);
    mkdir(dir, 0775);
    g_fd = open("/sdcard/Android/data/com.pyrohorns.blood/files/diagnostico.txt", O_WRONLY | O_CREAT | O_TRUNC, 0664);
    char b[200];
    snprintf(b, sizeof b, "biblioteca cargada (pid %d, archivo %s)\n", (int)getpid(), g_fd >= 0 ? "ok" : strerror(errno));
    linea(b);
    FILE *f = fopen("/proc/cpuinfo", "r");
    if (f) {
        char l[512];
        int n = 0;
        while (fgets(l, sizeof l, f) && n < 3) {
            if (!strncmp(l, "Features", 8) || !strncmp(l, "CPU part", 8) || !strncmp(l, "CPU implementer", 15)) {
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
