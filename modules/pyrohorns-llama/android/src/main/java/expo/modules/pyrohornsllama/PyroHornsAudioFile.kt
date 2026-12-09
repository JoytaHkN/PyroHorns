package expo.modules.pyrohornsllama

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.BufferedOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

/**
 * Transcribir un archivo de audio: Android lo decodifica y se guarda como PCM mono de 16 kHz en la caché (así un audio largo no
 * ocupa memoria). Luego se lee por tramos de hasta 28 s, cortando donde hay más silencio para no partir palabras.
 */
object PyroHornsAudioFile {
  private const val RATE = 16000
  private const val MAX_CHUNK = RATE * 28
  private const val MIN_CHUNK = RATE * 20
  private const val WINDOW = RATE / 5

  private fun pcm(context: Context) = File(context.cacheDir, "transcribir.pcm")

  /** Posiciones (en muestras) donde empieza cada tramo, más el final. */
  @Volatile private var cuts = LongArray(0)

  /** Decodifica y devuelve cuántos tramos hay y los segundos totales. */
  @Synchronized
  fun open(context: Context, uri: String): Map<String, Any> {
    close(context)
    val total = decode(context, Uri.parse(uri), pcm(context))
    check(total > 0) { "No se oyó nada: el archivo no trae audio que se pueda leer." }
    cuts = split(pcm(context), total)
    return mapOf("chunks" to cuts.size - 1, "seconds" to total.toDouble() / RATE)
  }

  /** El tramo `index` como audio en coma flotante; vacío si es silencio (whisper se inventa frases en el silencio). */
  @Synchronized
  fun chunk(context: Context, index: Int): FloatArray {
    check(index >= 0 && index < cuts.size - 1) { "El audio ya no está abierto." }
    val samples = read(pcm(context), cuts[index], (cuts[index + 1] - cuts[index]).toInt())
    var peak = 0
    for (s in samples) peak = maxOf(peak, abs(s.toInt()))
    if (peak < 300) return FloatArray(0)
    val gain = minOf(8f, 29000f / peak)
    return FloatArray(samples.size) { samples[it] * gain / 32768f }
  }

  @Synchronized
  fun close(context: Context) {
    cuts = LongArray(0)
    pcm(context).delete()
  }

  private fun read(file: File, from: Long, count: Int): ShortArray {
    val bytes = ByteArray(count * 2)
    RandomAccessFile(file, "r").use { it.seek(from * 2); it.readFully(bytes) }
    val out = ShortArray(count)
    ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(out)
    return out
  }

  private fun split(file: File, total: Long): LongArray {
    val marks = mutableListOf(0L)
    var start = 0L
    while (total - start > MAX_CHUNK) {
      val tail = read(file, start + MIN_CHUNK, MAX_CHUNK - MIN_CHUNK)
      var best = 0
      var quietest = Long.MAX_VALUE
      var at = 0
      while (at + WINDOW <= tail.size) {
        var energy = 0L
        for (i in at until at + WINDOW) energy += abs(tail[i].toInt())
        if (energy < quietest) {
          quietest = energy
          best = at + WINDOW / 2
        }
        at += WINDOW / 2
      }
      start += MIN_CHUNK + best
      marks.add(start)
    }
    marks.add(total)
    return marks.toLongArray()
  }

  /** Escribe el audio como PCM mono de 16 kHz y devuelve cuántas muestras quedaron. */
  private fun decode(context: Context, uri: Uri, out: File): Long {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      extractor.setDataSource(context, uri, null)
      val track = (0 until extractor.trackCount).firstOrNull {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: throw IllegalStateException("Ese archivo no tiene audio.")
      extractor.selectTrack(track)
      val input = extractor.getTrackFormat(track)
      val decoder = MediaCodec.createDecoderByType(input.getString(MediaFormat.KEY_MIME)!!)
      codec = decoder
      decoder.configure(input, null, null, 0)
      decoder.start()

      var rate = input.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var channels = input.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      var float = false
      // Remuestreo por interpolación: `position` es dónde cae la siguiente muestra de salida, medida en muestras de entrada.
      var position = 0.0
      var seen = 0L
      var previous = 0f
      var written = 0L
      val info = MediaCodec.BufferInfo()
      var fed = false
      var ended = false
      var idle = 0

      BufferedOutputStream(out.outputStream(), 1 shl 16).use { stream ->
        while (!ended) {
          if (!fed) {
            val slot = decoder.dequeueInputBuffer(10_000)
            if (slot >= 0) {
              val size = extractor.readSampleData(decoder.getInputBuffer(slot)!!, 0)
              if (size < 0) {
                decoder.queueInputBuffer(slot, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                fed = true
              } else {
                decoder.queueInputBuffer(slot, 0, size, extractor.sampleTime, 0)
                extractor.advance()
              }
            }
          }
          val index = decoder.dequeueOutputBuffer(info, 10_000)
          if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            val format = decoder.outputFormat
            rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            float = format.containsKey(MediaFormat.KEY_PCM_ENCODING) && format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
          } else if (index >= 0) {
            idle = 0
            val buffer = decoder.getOutputBuffer(index)!!
            buffer.position(info.offset)
            buffer.limit(info.offset + info.size)
            val data = buffer.slice().order(ByteOrder.nativeOrder())
            val frames = data.remaining() / (channels * if (float) 4 else 2)
            val floats = if (float) data.asFloatBuffer() else null
            val shorts = if (float) null else data.asShortBuffer()
            val step = rate.toDouble() / RATE
            for (frame in 0 until frames) {
              var sum = 0f
              for (c in 0 until channels) sum += floats?.get(frame * channels + c) ?: (shorts!!.get(frame * channels + c) / 32768f)
              val sample = sum / channels
              while (position <= seen) {
                val part = (position - (seen - 1)).toFloat().coerceIn(0f, 1f)
                val value = ((previous + (sample - previous) * part) * 32767f).toInt().coerceIn(-32768, 32767)
                stream.write(value and 0xff)
                stream.write((value shr 8) and 0xff)
                written++
                position += step
              }
              previous = sample
              seen++
            }
            decoder.releaseOutputBuffer(index, false)
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) ended = true
          } else if (fed && ++idle > 500) {
            throw IllegalStateException("El teléfono no pudo terminar de leer ese audio.")
          }
        }
      }
      return written
    } finally {
      runCatching { codec?.stop() }
      codec?.release()
      extractor.release()
    }
  }
}
