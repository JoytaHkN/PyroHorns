package expo.modules.pyrohornsllama

import java.io.File

/**
 * Puente JNI a whisper.cpp. Se carga solo cuando se usa la voz. P48: si la CPU tiene dotprod y fp16 se usa la versión
 * rápida (libpyrohorns_whisper_fast.so); si no, o si no carga, la genérica (libpyrohorns_whisper.so).
 */
class PyroHornsWhisperNative {
  companion object {
    /** «rapida» o «generica», para el Diagnóstico. */
    val variant: String

    init {
      val features = runCatching {
        File("/proc/cpuinfo").readLines().firstOrNull { it.startsWith("Features") }?.substringAfter(':')?.trim()?.split(' ')?.toSet()
      }.getOrNull() ?: emptySet()
      val fast = "asimddp" in features && "fphp" in features && "asimdhp" in features
      variant = if (fast && runCatching { System.loadLibrary("pyrohorns_whisper_fast") }.isSuccess) {
        "rapida"
      } else {
        System.loadLibrary("pyrohorns_whisper")
        "generica"
      }
    }
  }

  /** Carga un modelo ggml de whisper; 0 si no se pudo abrir. */
  external fun load(path: String): Long

  /** Transcribe audio mono de 16 kHz (coma flotante) en español. `prompt` es el vocabulario (órdenes y contactos) que se le enseña. */
  external fun transcribe(handle: Long, samples: FloatArray, threads: Int, prompt: String, audioCtx: Int, language: String): String

  external fun free(handle: Long)
}
