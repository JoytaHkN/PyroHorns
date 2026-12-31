package expo.modules.pyrohornsllama

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.PlaybackParams
import android.os.Process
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
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Voces propias (P47): modelos Piper leídos con sherpa-onnx, sin el motor de voz del teléfono ni internet. Una cola genera
 * el audio y otra lo reproduce, así la frase siguiente se prepara mientras suena la anterior.
 */
object PyroHornsVoices {
  private val generator = Executors.newSingleThreadExecutor()
  private val player = Executors.newSingleThreadExecutor { r ->
    Thread(r, "pyrohorns-tts-play").apply { priority = Thread.MAX_PRIORITY }
  }
  // Cambia al detener: lo pedido antes ya no se genera ni suena.
  private val epoch = AtomicInteger()
  // Solo se tocan desde `generator`.
  private var engine: OfflineTts? = null
  private var loaded = ""
  @Volatile var sink: ((String) -> Unit)? = null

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
    // 4 hilos en todas las voces: acelera ~40% también las medianas (sharvard/davefx) sin saturar los 8 núcleos.
    val threads = 4
    val config = OfflineTtsConfig(model = OfflineTtsModelConfig(vits = vits, numThreads = threads))
    return OfflineTts(config = config).also {
      engine = it
      loaded = dir.path
    }
  }

  /** Precalienta el motor TTS en segundo plano para que la primera frase suene sin espera de carga. */
  fun warm(dir: File, data: File) {
    generator.execute { runCatching { load(dir, data) } }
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
    val started = SystemClock.elapsedRealtime()
    val out = load(dir, data).generate(text, sid, speed)
    check(out.samples.isNotEmpty()) { "La voz no generó audio." }
    val synthMs = SystemClock.elapsedRealtime() - started
    val audioMs = (out.samples.size * 1000L) / out.sampleRate
    runCatching { sink?.invoke("voz habla synthMs=$synthMs audioMs=$audioMs letras=${text.length}") }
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

  /** P061 (B): genera la frase y la guarda como WAV (PCM 16 bits, mono) en `out`, sin sonar. Devuelve los segundos de audio. */
  fun toFile(dir: File, data: File, text: String, sid: Int, speed: Float, out: File): Double =
    generator.submit(
      Callable {
        val audio = synthesize(dir, data, text, sid, speed)
        writeWav(audio, out)
        audio.samples.size.toDouble() / audio.rate
      },
    ).get()

  private fun writeWav(audio: Audio, out: File) {
    out.parentFile?.mkdirs()
    val bytes = audio.samples.size * 2
    val buffer = ByteBuffer.allocate(44 + bytes).order(ByteOrder.LITTLE_ENDIAN)
    buffer.put("RIFF".toByteArray(Charsets.US_ASCII)).putInt(36 + bytes).put("WAVE".toByteArray(Charsets.US_ASCII))
    buffer.put("fmt ".toByteArray(Charsets.US_ASCII)).putInt(16).putShort(1).putShort(1).putInt(audio.rate).putInt(audio.rate * 2).putShort(2).putShort(16)
    buffer.put("data".toByteArray(Charsets.US_ASCII)).putInt(bytes)
    for (sample in audio.samples) buffer.putShort((sample.coerceIn(-1f, 1f) * 32767).toInt().toShort())
    val tmp = File(out.path + ".part")
    tmp.writeBytes(buffer.array())
    check(tmp.renameTo(out)) { "No se pudo guardar el audio." }
  }

  private fun play(audio: Audio, pitch: Float, mine: Int) {
    if (mine != epoch.get()) return
    runCatching { Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO) }
    val pcm = ShortArray(audio.samples.size) { (audio.samples[it].coerceIn(-1f, 1f) * 32767).toInt().toShort() }
    val minimum = AudioTrack.getMinBufferSize(audio.rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
    // Búfer holgado (mínimo 500 ms) para evitar AudioTrack_Buffer_Timeout al terminar frases cortas.
    val bufferBytes = maxOf(minimum * 2, audio.rate)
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
      .setBufferSizeInBytes(bufferBytes)
      .setTransferMode(AudioTrack.MODE_STREAM)
      .build()
    try {
      if (pitch != 1f) track.playbackParams = PlaybackParams().setPitch(pitch)
      track.play()
      var written = 0
      val chunk = maxOf(audio.rate / 5, 1024)
      while (written < pcm.size && mine == epoch.get()) {
        val sent = track.write(pcm, written, minOf(chunk, pcm.size - written))
        check(sent >= 0) { "No se pudo reproducir la voz ($sent)." }
        written += sent
      }
      if (mine != epoch.get()) {
        track.pause()
        track.flush()
      } else {
        // Escribimos 40 ms de silencio final y llamamos stop() antes de esperar al cabezal para drenar sin Buffer_Timeout.
        val tail = ShortArray(audio.rate / 25)
        track.write(tail, 0, tail.size)
        track.stop()
        val deadline = SystemClock.elapsedRealtime() + 800
        while (mine == epoch.get() && track.playbackHeadPosition < written && SystemClock.elapsedRealtime() < deadline) {
          Thread.sleep(15)
        }
        if (mine != epoch.get()) {
          track.pause()
          track.flush()
        }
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
