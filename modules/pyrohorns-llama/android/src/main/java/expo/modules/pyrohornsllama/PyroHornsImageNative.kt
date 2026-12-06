package expo.modules.pyrohornsllama

import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * P85 — Generar imágenes con stable-diffusion.cpp (libpyrohorns_sd.so). Necesita una CPU con dotprod y fp16 (casi todos los
 * móviles desde 2018); si no, `available` es false y la app lo dice. El modelo se carga para cada imagen y se libera al terminar
 * (regla de memoria: SD 1.5 ocupa ≈ 2 GB mientras trabaja).
 */
object PyroHornsImageNative {
  val available: Boolean by lazy { runCatching { System.loadLibrary("pyrohorns_sd") }.isSuccess }

  external fun load(path: String, threads: Int, taesd: String): Boolean
  external fun generate(prompt: String, negative: String, width: Int, height: Int, steps: Int, seed: Long, cfg: Float, method: String, lora: String): ByteArray?
  external fun progress(): IntArray
  external fun cancel()
  external fun free()
  external fun lastError(): String

  /** Genera y guarda un PNG en `out`. Devuelve null si salió bien, o el error. */
  fun render(model: String, prompt: String, negative: String, width: Int, height: Int, steps: Int, seed: Long, cfg: Float, threads: Int, out: String, method: String = "euler_a", lora: String = "", taesd: String = ""): String? {
    if (!available) return "Este teléfono no puede generar imágenes (la CPU no tiene dotprod/fp16)."
    if (!File(model).exists()) return "Falta el modelo de imágenes: descárgalo en Modelos → Generar imágenes."
    try {
      if (!load(model, threads, if (File(taesd).isFile) taesd else "")) return lastError().ifEmpty { "No se pudo cargar el modelo de imágenes" }
      if (lora.isNotEmpty() && !File(lora).exists()) return "Falta el LCM-LoRA: descárgalo en Modelos."
      val bytes = generate(prompt, negative, width, height, steps, seed, cfg, method, lora) ?: return lastError().ifEmpty { "La generación falló" }
      val head = ByteBuffer.wrap(bytes, 0, 12).order(ByteOrder.LITTLE_ENDIAN)
      val c = head.int
      val w = head.int
      val h = head.int
      val pixels = IntArray(w * h)
      for (i in 0 until w * h) {
        val o = 12 + i * c
        val r = bytes[o].toInt() and 0xff
        val g = bytes[o + 1].toInt() and 0xff
        val b = bytes[o + 2].toInt() and 0xff
        pixels[i] = (0xff shl 24) or (r shl 16) or (g shl 8) or b
      }
      val bmp = Bitmap.createBitmap(pixels, w, h, Bitmap.Config.ARGB_8888)
      File(out).parentFile?.mkdirs()
      FileOutputStream(out).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      bmp.recycle()
      return null
    } finally {
      free()
    }
  }
}
