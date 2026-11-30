package expo.modules.pyrohornsllama

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.PlaybackParams
import android.os.SystemClock
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Voces propias (P47): modelos Piper leídos con sherpa-onnx, sin el motor de voz del teléfono ni internet. Una cola genera
 * el audio y otra lo reproduce, así la frase siguiente se prepara mientras suena la anterior.
 */
object PyroHornsVoices {
  private val generator = Executors.newSingleThreadExecutor()
  private val player = Executors.newSingleThreadExecutor()
  // Cambia al detener: lo pedido antes ya no se genera ni suena.
  private val epoch = AtomicInteger()
  // Solo se tocan desde `generator`.
  private var engine: OfflineTts? = null
  private var loaded = ""

  private class Audio(val samples: FloatArray, val rate: Int)

  /** Carpeta fuera de las copias de seguridad: las voces se pueden volver a descargar. */
  fun root(context: Context): File = File(context.noBackupFilesDir, "voices")

  private fun load(dir: File, data: File): OfflineTts {
    engine?.let { if (loaded == dir.path) return it }
    val model = File(dir, "model.onnx")
    val tokens = File(dir, "tokens.txt")
    // Con archivos que faltan, la biblioteca puede cerrar la app: se comprueba antes.
    check(model.isFile && tokens.isFile && File(data, "phontab").isFile) { "Faltan archivos de la voz." }
    free()
    val vits = OfflineTtsVitsModelConfig(model = model.path, tokens = tokens.path, dataDir = data.path)
    // Las voces de calidad alta (daniela, 110 MB) van con 4 hilos: medido en el Huawei, 4 s de audio pasan de 4,5 s a
    // 2,7 s (con 8, 2,4 s). Las medianas (≈ 60 MB) ya son rápidas con 2 y dejan núcleos libres para el modelo del chat.
    val threads = if (model.length() > 90L * 1024 * 1024) 4 else 2
    val config = OfflineTtsConfig(model = OfflineTtsModelConfig(vits = vits, numThreads = threads))
    return OfflineTts(config = config).also {
      engine = it
      loaded = dir.path
    }
  }

  private fun free() {
    engine?.release()
    engine = null
    loaded = ""
  }

  /** Suelta el modelo cargado (aviso de memoria o voz borrada). */
  fun release() {
    generator.execute { free() }
  }

  private fun synthesize(dir: File, data: File, text: String, sid: Int, speed: Float): Audio {
    val out = load(dir, data).generate(text, sid, speed)
    check(out.samples.isNotEmpty()) { "La voz no generó audio." }
    return Audio(out.samples, out.sampleRate)
  }

  /** `done` se llama al terminar de sonar, al detenerse o con el error. */
  fun speak(dir: File, data: File, text: String, sid: Int, speed: Float, pitch: Float, done: (Throwable?) -> Unit) {
    val mine = epoch.get()
    val audio = generator.submit(Callable<Audio?> { if (mine == epoch.get()) synthesize(dir, data, text, sid, speed) else null })
    player.execute {
      val error = runCatching { audio.get()?.let { play(it, pitch, mine) } }.exceptionOrNull()
      done(error?.cause ?: error)
    }
  }

  fun stop() {
    epoch.incrementAndGet()
  }

  /** Genera sin sonar (Autoprueba): JSON con el tiempo empleado y los segundos de audio. */
  fun measure(dir: File, data: File, text: String, sid: Int): String =
    generator.submit(
      Callable {
        val started = SystemClock.elapsedRealtime()
        val audio = synthesize(dir, data, text, sid, 1f)
        JSONObject()
          .put("ms", SystemClock.elapsedRealtime() - started)
          .put("seconds", audio.samples.size.toDouble() / audio.rate)
          .toString()
      },
    ).get()

  private fun play(audio: Audio, pitch: Float, mine: Int) {
    if (mine != epoch.get()) return
    val pcm = ShortArray(audio.samples.size) { (audio.samples[it].coerceIn(-1f, 1f) * 32767).toInt().toShort() }
    val minimum = AudioTrack.getMinBufferSize(audio.rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val track = AudioTrack.Builder()
      .setAudioAttributes(
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(),
      )
      .setAudioFormat(
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
          .setSampleRate(audio.rate)
          .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
          .build(),
      )
      .setBufferSizeInBytes(minimum)
      .setTransferMode(AudioTrack.MODE_STREAM)
      .build()
    try {
      if (pitch != 1f) track.playbackParams = PlaybackParams().setPitch(pitch)
      track.play()
      var written = 0
      while (written < pcm.size && mine == epoch.get()) {
        val sent = track.write(pcm, written, minOf(audio.rate / 10, pcm.size - written))
        check(sent >= 0) { "No se pudo reproducir la voz ($sent)." }
        written += sent
      }
      // Se espera a que suene lo que queda en el búfer, con un tope por si el contador no avanza.
      val deadline = SystemClock.elapsedRealtime() + 1000
      while (mine == epoch.get() && track.playbackHeadPosition < written && SystemClock.elapsedRealtime() < deadline) {
        Thread.sleep(20)
      }
      if (mine != epoch.get()) {
        track.pause()
        track.flush()
      } else {
        track.stop()
      }
    } finally {
      track.release()
    }
  }

  /**
   * Descomprime un paquete de voz (.tar.bz2). `source` es una ruta o «asset:…». El modelo queda como model.onnx; los datos
   * de pronunciación (espeak-ng-data), comunes a todas las voces, van a `data` si todavía no están.
   */
  fun extract(context: Context, source: String, dest: File, data: File, stamp: String) {
    val input = if (source.startsWith("asset:")) context.assets.open(source.removePrefix("asset:")) else FileInputStream(source)
    val voiceTmp = File("${dest.path}.tmp").apply { deleteRecursively(); mkdirs() }
    val keepData = !File(data, "phontab").isFile
    val dataTmp = File("${data.path}.tmp").apply { deleteRecursively() }
    TarArchiveInputStream(BZip2CompressorInputStream(BufferedInputStream(input))).use { tar ->
      while (true) {
        val entry = tar.nextEntry ?: break
        if (!entry.isFile) continue
        // La primera carpeta es el nombre del paquete.
        val path = entry.name.removePrefix("./").substringAfter('/')
        val target = when {
          path.startsWith("espeak-ng-data/") -> if (keepData) inside(dataTmp, path.removePrefix("espeak-ng-data/")) else null
          path.endsWith(".onnx") && '/' !in path -> File(voiceTmp, "model.onnx")
          path == "tokens.txt" || path == "MODEL_CARD" -> File(voiceTmp, path)
          else -> null
        } ?: continue
        target.parentFile?.mkdirs()
        target.outputStream().use { tar.copyTo(it) }
      }
    }
    check(File(voiceTmp, "model.onnx").isFile && File(voiceTmp, "tokens.txt").isFile) { "El paquete de la voz no está completo." }
    // Marca del paquete: si el catálogo cambia de paquete, la voz se rehace en vez de usar la antigua.
    File(voiceTmp, "fuente-$stamp").createNewFile()
    if (keepData) {
      check(File(dataTmp, "phontab").isFile) { "El paquete no trae los datos de pronunciación." }
      data.deleteRecursively()
      check(dataTmp.renameTo(data)) { "No se pudo guardar la voz." }
    }
    dest.deleteRecursively()
    check(voiceTmp.renameTo(dest)) { "No se pudo guardar la voz." }
  }

  /**
   * Borra lo que no está en `keep` («id:marca»): voces quitadas del catálogo, paquetes de otra versión y restos de
   * descargas o descompresiones a medias. Los datos de pronunciación se conservan.
   */
  fun prune(context: Context, keep: List<String>) {
    val wanted = keep.associate { it.substringBefore(':') to it.substringAfter(':') }
    val children = root(context).listFiles() ?: return
    var removed = false
    for (child in children) {
      if (child.name == "espeak-ng-data") continue
      val stamp = wanted[child.name]
      val current = child.isDirectory && stamp != null && File(child, "fuente-$stamp").exists()
      // Una descarga en curso (.tar.bz2.part) se conserva para poder continuarla.
      val partial = child.name.endsWith(".tar.bz2.part") && child.name.substringBefore('.') in wanted
      if (!current && !partial) {
        child.deleteRecursively()
        removed = true
      }
    }
    if (removed) release()
  }

  // Ninguna entrada puede salirse de su carpeta.
  private fun inside(base: File, path: String): File {
    val target = File(base, path)
    check(target.canonicalPath.startsWith(base.canonicalPath + File.separator)) { "Paquete de voz no válido." }
    return target
  }
}
