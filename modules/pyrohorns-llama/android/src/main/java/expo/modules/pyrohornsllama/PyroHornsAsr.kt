package expo.modules.pyrohornsllama

import android.content.Context
import com.k2fsa.sherpa.onnx.OfflineCanaryModelConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineMoonshineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream

/**
 * Dictado con otros modelos (P48): Canary, Parakeet y Moonshine, leídos con el sherpa-onnx que ya va en el APK para las
 * voces. Cada modelo vive en su carpeta con un archivo «tipo» (canary, parakeet o moonshine) que deja la instalación.
 * Un solo modelo cargado a la vez; se suelta al cambiar de modelo o con la memoria al límite.
 */
object PyroHornsAsr {
  private var recognizer: OfflineRecognizer? = null
  private var loaded = ""

  /** Carpeta fuera de las copias de seguridad: los modelos se pueden volver a descargar. */
  fun root(context: Context): File = File(context.noBackupFilesDir, "dictado")

  /** ¿Es una carpeta de modelo de sherpa-onnx (y no un modelo de whisper)? */
  fun handles(path: String): Boolean = File(path, "tipo").isFile

  private fun file(dir: File, name: String): String {
    val f = File(dir, name)
    // Con archivos que faltan, la biblioteca puede cerrar la app: se comprueba antes.
    check(f.isFile) { "Falta ${f.name} en el modelo de dictado." }
    return f.path
  }

  private fun configFor(dir: File, threads: Int): OfflineModelConfig {
    val tokens = file(dir, "tokens.txt")
    return when (val kind = File(dir, "tipo").readText().trim()) {
      "canary" -> OfflineModelConfig(
        canary = OfflineCanaryModelConfig(
          encoder = file(dir, "encoder.int8.onnx"),
          decoder = file(dir, "decoder.int8.onnx"),
          srcLang = "es",
          tgtLang = "es",
          usePnc = true,
        ),
        tokens = tokens,
        numThreads = threads,
      )
      "parakeet" -> OfflineModelConfig(
        transducer = OfflineTransducerModelConfig(
          encoder = file(dir, "encoder.int8.onnx"),
          decoder = file(dir, "decoder.int8.onnx"),
          joiner = file(dir, "joiner.int8.onnx"),
        ),
        modelType = "nemo_transducer",
        tokens = tokens,
        numThreads = threads,
      )
      "moonshine" -> OfflineModelConfig(
        moonshine = OfflineMoonshineModelConfig(
          encoder = file(dir, "encoder_model.ort"),
          mergedDecoder = file(dir, "decoder_model_merged.ort"),
        ),
        tokens = tokens,
        numThreads = threads,
      )
      else -> error("Tipo de modelo de dictado desconocido: $kind")
    }
  }

  @Synchronized
  private fun load(dir: File, threads: Int): OfflineRecognizer {
    val key = "${dir.path}#$threads"
    recognizer?.let { if (loaded == key) return it }
    release()
    return OfflineRecognizer(config = OfflineRecognizerConfig(modelConfig = configFor(dir, threads))).also {
      recognizer = it
      loaded = key
    }
  }

  /** Precalienta el modelo de dictado en memoria antes de que termine de hablar. */
  fun warm(dir: String, threads: Int) {
    if (handles(dir)) load(File(dir), threads)
  }

  /** Audio mono a 16 kHz en coma flotante (-1 a 1) → texto en español. */
  @Synchronized
  fun transcribe(dir: String, samples: FloatArray, threads: Int): String {
    val rec = load(File(dir), threads)
    val stream = rec.createStream()
    try {
      stream.acceptWaveform(samples, 16000)
      rec.decode(stream)
      return rec.getResult(stream).text.trim()
    } finally {
      stream.release()
    }
  }

  /**
   * Descomprime un paquete (.tar.bz2) en `dest`: solo los archivos de la carpeta principal (modelos, tokens y licencia),
   * sin los audios de ejemplo. Deja «tipo» y la marca del paquete para saber qué hay instalado.
   */
  fun extract(archive: File, dest: File, kind: String, stamp: String) {
    val tmp = File("${dest.path}.tmp").apply { deleteRecursively(); mkdirs() }
    TarArchiveInputStream(BZip2CompressorInputStream(BufferedInputStream(FileInputStream(archive)))).use { tar ->
      while (true) {
        val entry = tar.nextEntry ?: break
        if (!entry.isFile) continue
        val path = entry.name.removePrefix("./").substringAfter('/')
        if (path.isEmpty() || '/' in path) continue
        val target = File(tmp, path)
        check(target.canonicalPath.startsWith(tmp.canonicalPath + File.separator)) { "Paquete de dictado no válido." }
        target.outputStream().use { tar.copyTo(it) }
      }
    }
    File(tmp, "tipo").writeText(kind)
    File(tmp, "fuente-$stamp").createNewFile()
    configFor(tmp, 1) // comprueba que están todos los archivos antes de darlo por instalado
    release()
    dest.deleteRecursively()
    check(tmp.renameTo(dest)) { "No se pudo guardar el modelo de dictado." }
  }

  @Synchronized
  fun release() {
    recognizer?.release()
    recognizer = null
    loaded = ""
  }
}
