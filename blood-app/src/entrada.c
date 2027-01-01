// Entrada de la APK «PyroHorns Blood» (B0a). Android carga libapp.so y llama a ANativeActivity_onCreate;
// aquí solo se comprueba que la función escrita en Blood responde (se ve en logcat con la etiqueta PyroHornsBlood).
#include <android/log.h>
#include <android/native_activity.h>
#include <jni.h>
#include <stddef.h>
#include <stdint.h>

extern int64_t pyrohorns_blood_hola(int64_t a, int64_t b);

__attribute__((visibility("default"))) void ANativeActivity_onCreate(ANativeActivity *activity, void *saved_state, size_t saved_state_size) {
    (void)activity;
    (void)saved_state;
    (void)saved_state_size;
    __android_log_print(ANDROID_LOG_INFO, "PyroHornsBlood", "Hola desde Blood: 40 + 2 = %lld", (long long)pyrohorns_blood_hola(40, 2));
}

__attribute__((visibility("default"))) jint JNI_OnLoad(JavaVM *vm, void *reserved) {
    (void)vm;
    (void)reserved;
    return JNI_VERSION_1_6;
}
