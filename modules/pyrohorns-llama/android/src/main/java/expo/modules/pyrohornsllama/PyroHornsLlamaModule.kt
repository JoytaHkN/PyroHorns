package expo.modules.pyrohornsllama

import android.app.role.RoleManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.Manifest
import android.app.ActivityManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.ClipData
import android.provider.MediaStore
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.CalendarContract
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import android.content.ActivityNotFoundException
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.os.Handler
import android.os.Looper
import android.view.FrameMetrics
import android.view.Window
import android.view.WindowInsetsController
import java.lang.ref.WeakReference
import android.view.WindowManager
import androidx.core.os.bundleOf
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.modules.ModuleDefinitionBuilder
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.PI
import kotlin.math.sin
import kotlin.math.sqrt
import java.io.FileOutputStream
import org.json.JSONArray
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class PyroHornsLlamaModule : Module() {
  private val native = PyroHornsLlamaNative()
  /** Promesa en espera de que el chooser de archivos devuelva un resultado. */
  private var pendingPick: Promise? = null

  companion object {
    // Amplio en las versiones de prueba (2026-11-30); se reduce antes de la v1 (P36).
    private const val APP_LOG_MAX = 3_000_000
    // Voz (P26-B): el umbral sale del ruido de la sala medido en los primeros 0,5 s, entre estos límites.
    private const val NOTES_ROLE = "android.app.role.NOTES"
    private const val CALIBRATION_FRAMES = 5 // tramos de 100 ms
    private const val THRESHOLD_MIN = 0.006
    private const val THRESHOLD_MAX = 0.03
    private const val NO_SPEECH_SECONDS = 8
    private const val SPEECH_CHUNKS = 3 // 0,3 s seguidos
    // El dictado se sube hasta este pico (sin pasar de MAX_GAIN veces) para que whisper lo oiga bien.
    private const val PEAK_TARGET = 0.9f
    private const val MAX_GAIN = 10f
    private const val PICK_FILE_REQUEST = 9872
  }

  private fun diagnosticsDir(): File {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    return File(context.filesDir, "diagnostics").apply { mkdirs() }
  }

  private fun appCtx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** Copia un PNG a la galería y devuelve su content://. Si ya estaba (mismo nombre), devuelve el que hay. */
  private fun saveToGallery(context: Context, source: File): String {
    require(source.isFile) { "La imagen ya no está en el teléfono" }
    val resolver = context.contentResolver
    val images = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    resolver.query(images, arrayOf(MediaStore.Images.Media._ID), "${MediaStore.Images.Media.DISPLAY_NAME}=?", arrayOf(source.name), null)?.use {
      if (it.moveToFirst()) return ContentUris.withAppendedId(images, it.getLong(0)).toString()
    }
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, source.name)
      put(MediaStore.Images.Media.MIME_TYPE, "image/png")
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/PyroHorns")
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }
    }
    val target = resolver.insert(images, values) ?: error("Android no dejó crear la imagen en la galería")
    try {
      val out = resolver.openOutputStream(target) ?: error("No se pudo escribir en la galería")
      out.use { sink -> source.inputStream().use { it.copyTo(sink) } }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        resolver.update(target, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
      }
    } catch (e: Exception) {
      resolver.delete(target, null, null)
      throw e
    }
    return target.toString()
  }

  /**
   * P118: copia un video o un audio descargado a la galería (Películas o Música → PyroHorns) y devuelve su content://. Siempre
   * crea uno nuevo: si ya había uno con ese nombre (otra calidad del mismo video), Android le pone «(1)» al nuevo.
   */
  // P044: `folder` es la carpeta dentro de PyroHorns (vacía = PyroHorns). Se limpia de nuevo aquí: nada de «..» ni barras.
  private fun saveMediaToGallery(context: Context, source: File, mime: String, folder: String = ""): String {
    require(source.isFile) { "El archivo descargado ya no está en el teléfono" }
    val audio = mime.startsWith("audio/")
    val collection = if (audio) MediaStore.Audio.Media.EXTERNAL_CONTENT_URI else MediaStore.Video.Media.EXTERNAL_CONTENT_URI
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, source.name)
      put(MediaStore.MediaColumns.MIME_TYPE, mime)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val sub = folder.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]+"), " ").trim().trim('.').trim()
        val path = if (sub.isEmpty() || sub == "PyroHorns") "PyroHorns" else "PyroHorns/$sub"
        put(MediaStore.MediaColumns.RELATIVE_PATH, "${if (audio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES}/$path")
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
    }
    val target = resolver.insert(collection, values) ?: error("Android no dejó crear el archivo en la galería")
    try {
      val out = resolver.openOutputStream(target) ?: error("No se pudo escribir en la galería")
      out.use { sink -> source.inputStream().use { it.copyTo(sink, 1 shl 16) } }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        resolver.update(target, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      }
    } catch (e: Exception) {
      resolver.delete(target, null, null)
      throw e
    }
    return target.toString()
  }

  // --- Fluidez (P42): cuánto tarda cada fotograma que dibuja la app, en tramos de 1 ms hasta 100. ---
  // P48: desde el último cambio de pantalla; `screenFrames` lo lee y lo vacía.
  private val screenBuckets = IntArray(101)
  private var frameWindow = WeakReference<Window>(null)
  private val frameListener = Window.OnFrameMetricsAvailableListener { _, metrics, _ ->
    val ms = (metrics.getMetric(FrameMetrics.TOTAL_DURATION) / 1_000_000).toInt().coerceIn(0, 100)
    synchronized(screenBuckets) { screenBuckets[ms]++ }
  }

  private fun watchFrames() {
    val window = appContext.currentActivity?.window ?: return
    if (frameWindow.get() === window) return
    frameWindow = WeakReference(window)
    window.decorView.post { window.addOnFrameMetricsAvailableListener(frameListener, Handler(Looper.getMainLooper())) }
  }

  private fun screenFrames(): String = statsOf(
    synchronized(screenBuckets) {
      val copy = screenBuckets.copyOf()
      screenBuckets.fill(0)
      copy
    },
  )

  private fun statsOf(counts: IntArray): String {
    val total = counts.sum()
    var seen = 0
    var p90 = 0
    for (ms in counts.indices) {
      seen += counts[ms]
      if (seen >= total * 0.9) {
        p90 = ms
        break
      }
    }
    // Más de 32 ms: se perdió al menos un fotograma a 60 Hz.
    // El peor fotograma (100 = 100 ms o más) delata los tirones sueltos que la media esconde.
    val worst = counts.indices.lastOrNull { counts[it] > 0 } ?: 0
    return JSONObject().put("frames", total).put("slow", counts.drop(33).sum()).put("p90", p90).put("worst", worst).toString()
  }

  // --- Voz (P25): micrófono y whisper.cpp ---
  private val whisperNative by lazy { PyroHornsWhisperNative() }
  private var whisperHandle = 0L
  private var whisperPath = ""
  // Último dictado, solo en memoria (S9), por si hay que repasar un nombre de contacto con whisper (P48).
  @Volatile private var lastSpeech: FloatArray? = null
  private val stopListening = AtomicBoolean(false)
  private val discardListening = AtomicBoolean(false)

  // El modelo se carga una vez y se reutiliza mientras sea el mismo archivo.
  private fun whisperFor(path: String): Long = synchronized(this) {
    if (whisperHandle == 0L || whisperPath != path) {
      if (whisperHandle != 0L) whisperNative.free(whisperHandle)
      whisperHandle = whisperNative.load(path)
      whisperPath = path
    }
    check(whisperHandle != 0L) { "No se pudo abrir el modelo de voz." }
    whisperHandle
  }

  // Escucha hasta el silencio tras hablar, hasta que se pulse parar o hasta el tiempo máximo; luego transcribe en español.
  // `onLevel` informa del volumen cada 100 ms y avisa cuando la grabación termina (P34).
  /** Idioma con que se transcribe la grabación en curso (solo cambia en el apartado de Idiomas). */
  @Volatile private var speechLanguage = "es"

  private fun listenAndTranscribe(
    modelPath: String,
    threads: Int,
    maxSeconds: Double,
    silenceSeconds: Double,
    prompt: String,
    onLevel: (Double, Boolean) -> Unit
  ): String {
    // Se reinicia al empezar: una orden de parar que llegue mientras se prepara el micrófono no se pierde (P33).
    stopListening.set(false)
    discardListening.set(false)
    val context = appCtx()
    check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
      "Sin permiso de micrófono."
    }
    val rate = 16_000
    val minBuffer = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    check(minBuffer > 0) { "Este teléfono no ofrece micrófono para la voz." }
    val capacity = (maxSeconds * rate).toInt().coerceIn(rate, rate * 30)
    val samples = FloatArray(capacity)
    val recorder = AudioRecord(
      MediaRecorder.AudioSource.VOICE_RECOGNITION,
      rate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
      maxOf(minBuffer, rate * 2)
    )
    check(recorder.state == AudioRecord.STATE_INITIALIZED) { "No se pudo abrir el micrófono." }
    val chunk = ShortArray(rate / 10) // 100 ms
    var n = 0
    var heardSpeech = false
    // Trozos seguidos por encima del umbral: el habla dura; un golpe de teclado o un clic, no.
    var loud = 0
    var silentMs = 0.0
    var speechSamples = 0
    // Final y nivel de cada tramo, para recortar el silencio al terminar.
    val levels = ArrayList<Pair<Int, Double>>()
    val calibration = ArrayList<Double>(CALIBRATION_FRAMES)
    var threshold = THRESHOLD_MIN
    recorder.startRecording()
    // Canary, Parakeet o Moonshine se cargan mientras se habla; si falla, la transcripción da el error.
    if (PyroHornsAsr.handles(modelPath)) Thread { runCatching { PyroHornsAsr.warm(modelPath, threads) } }.start()
    try {
      while (!stopListening.get() && n < capacity) {
        val read = recorder.read(chunk, 0, minOf(chunk.size, capacity - n))
        if (read <= 0) break
        var energy = 0.0
        for (i in 0 until read) {
          val v = chunk[i].toFloat() / 32768f
          samples[n + i] = v
          energy += v * v
        }
        n += read
        val rms = sqrt(energy / read)
        levels.add(n to rms)
        onLevel(rms, false)
        if (rms <= threshold) loud = 0
        if (calibration.size < CALIBRATION_FRAMES) {
          // Los primeros 0,5 s miden el ruido de la sala: el umbral es tres veces el más bajo de ellos.
          calibration.add(rms)
          if (calibration.size == CALIBRATION_FRAMES) {
            threshold = ((calibration.minOrNull() ?: 0.0) * 3).coerceIn(THRESHOLD_MIN, THRESHOLD_MAX)
          }
        } else if (rms > threshold && ++loud >= SPEECH_CHUNKS) {
          heardSpeech = true
          silentMs = 0.0
          speechSamples += if (loud == SPEECH_CHUNKS) read * SPEECH_CHUNKS else read
        } else if (heardSpeech) {
          silentMs += read * 1000.0 / rate
          if (silentMs >= silenceSeconds * 1000) break
        }
        if (!heardSpeech && n >= rate * NO_SPEECH_SECONDS) break // ocho segundos sin voz: nada que transcribir
      }
    } finally {
      recorder.stop()
      recorder.release()
    }
    onLevel(0.0, true)
    val seconds = n.toDouble() / rate
    if (discardListening.get()) {
      appendDiag("voz grabacion s=%.1f voz_s=%.1f habla=%b umbral=%.4f silencio=%.1f termico=%d".format(seconds, speechSamples.toDouble() / rate, heardSpeech, threshold, silenceSeconds, thermalStatus(context)))
      appendDiag("voz descartada")
      return ""
    }
    if (!heardSpeech) {
      appendDiag("voz grabacion s=%.1f voz_s=%.1f habla=%b umbral=%.4f silencio=%.1f termico=%d".format(seconds, speechSamples.toDouble() / rate, heardSpeech, threshold, silenceSeconds, thermalStatus(context)))
      return ""
    }
    // Recorta el silencio inicial/final dejando 250 ms de margen: acelera la transcripción y evita alucinaciones al final.
    val pad = rate / 4
    // Cuenta cualquier tramo con voz, aunque sea corto: una palabra suelta tras una pausa no llega a los 0,3 s seguidos.
    val first = levels.indexOfFirst { it.second > threshold }
    val last = levels.indexOfLast { it.second > threshold }
    // Si ya se hablaba mientras se medía el ruido, el principio no se toca.
    val trimFrom = if (first > CALIBRATION_FRAMES) maxOf(0, levels[first - 1].first - pad) else 0
    val trimTo = if (last >= 0) minOf(n, levels[last].first + pad) else n
    val trimmed = samples.copyOfRange(trimFrom, trimTo)
    val (rawPeak, gain) = normalize(trimmed, trimmed.size)
    // Sin texto ni nombres en el diagnóstico (S9): solo duración, niveles y tiempos.
    appendDiag(
      "voz grabacion s=%.1f recortado_ms=%d voz_s=%.1f habla=%b umbral=%.4f pico=%.4f ganancia=%.1f silencio=%.1f termico=%d".format(
        seconds, (trimmed.size * 1000) / rate, speechSamples.toDouble() / rate, heardSpeech, threshold, rawPeak, gain, silenceSeconds, thermalStatus(context)
      )
    )
    lastSpeech = trimmed
    val trimmedSeconds = trimmed.size.toDouble() / rate
    // 50 posiciones por segundo de audio y un margen; por debajo de 512 la precisión se resiente.
    val audioCtx = (ceil(trimmedSeconds * 50).toInt() + 192).coerceIn(512, 1500)
    val started = System.nanoTime()
    // Con muy poca voz y mucho texto (o bucles repetidos sobre ruido), el modelo está inventando (visto el 2026-12-01).
    val voiced = speechSamples.toDouble() / rate
    fun hasLoop(t: String): Boolean {
      val words = t.lowercase().split(Regex("[^\\p{L}\\p{N}]+")).filter { it.isNotEmpty() }
      if (words.size < 12) return false
      for (len in 3..6) {
        for (i in 0..(words.size - len * 3)) {
          val phrase = words.subList(i, i + len)
          if (words.subList(i + len, i + len * 2) == phrase && words.subList(i + len * 2, i + len * 3) == phrase) return true
        }
      }
      return false
    }
    fun plausible(text: String): String {
      val trimmedText = text.trim()
      val length = trimmedText.length
      if (hasLoop(trimmedText)) {
        appendDiag("voz texto_descartado motivo=bucle caracteres=$length voz_s=${"%.1f".format(voiced)}")
        return ""
      }
      if (voiced >= 1.5 || length <= 8 || length <= voiced * 30) return text
      appendDiag("voz texto_descartado motivo=proporcion caracteres=$length voz_s=${"%.1f".format(voiced)}")
      return ""
    }
    // P48: Canary, Parakeet o Moonshine si se eligió uno (carpeta con «tipo»); si no, whisper.
    if (PyroHornsAsr.handles(modelPath)) {
      val text = PyroHornsAsr.transcribe(modelPath, trimmed.copyOf(), threads)
      appendDiag(
        "voz transcripcion ms=${(System.nanoTime() - started) / 1_000_000} hilos=$threads caracteres=${text.length} " +
          "termico=${thermalStatus(context)} motor=${File(modelPath).name}"
      )
      return plausible(text)
    }
    val handle = whisperFor(modelPath)
    val loaded = System.nanoTime()
    val text = whisperNative.transcribe(handle, trimmed.copyOf(), threads, prompt, audioCtx, speechLanguage)
    val done = System.nanoTime()
    appendDiag(
      "voz transcripcion ms=${(done - loaded) / 1_000_000} cargaMs=${(loaded - started) / 1_000_000} ventana=$audioCtx hilos=$threads " +
        "caracteres=${text.length} termico=${thermalStatus(context)} motor=${PyroHornsWhisperNative.variant}"
    )
    return plausible(text)
  }

  // Lecturas directas del kernel, para contrastar el «estado térmico» de Android: sensores del chip y de la carcasa (si el
  // teléfono deja leerlos) y el tope de frecuencia actual de cada grupo de núcleos frente a su máximo.
  private fun thermalSensors(): String {
    fun read(path: String): String? = runCatching { File(path).readText().trim() }.getOrNull()
    val wanted = mapOf("soc_thermal" to "chip", "shell_front" to "pantalla", "shell_back" to "trasera", "shell_frame" to "marco")
    val found = linkedMapOf<String, Int>()
    for (zone in File("/sys/class/thermal").listFiles().orEmpty()) {
      val label = wanted[read("${zone.path}/type")] ?: continue
      val value = read("${zone.path}/temp")?.toIntOrNull() ?: continue
      if (value > 0) found[label] = if (value > 1000) value / 1000 else value
    }
    val caps = (0..15).mapNotNull { n ->
      val cpu = "/sys/devices/system/cpu/cpu$n/cpufreq"
      val cap = read("$cpu/scaling_max_freq")?.toLongOrNull() ?: return@mapNotNull null
      val max = read("$cpu/cpuinfo_max_freq")?.toLongOrNull() ?: return@mapNotNull null
      cap / 1000 to max / 1000
    }.distinct()
    return listOfNotNull(
      found.entries.joinToString(" ") { "${it.key} ${it.value} °C" }.ifEmpty { null },
      caps.joinToString(" ") { "${it.first}/${it.second}" }.ifEmpty { null }?.let { "tope CPU (MHz) $it" },
    ).joinToString(" · ")
  }

  // Localidades (GeoNames, sin internet): las más cercanas a un punto, con la distancia y el rumbo. JSON [{name, cc, km, dir}].
  private val places: List<Triple<String, String, DoubleArray>> by lazy {
    appCtx().assets.open("places/cities.tsv").bufferedReader().useLines { lines ->
      lines.mapNotNull { line ->
        val f = line.split('\t')
        if (f.size < 4) null else Triple(f[0], f[1], doubleArrayOf(f[2].toDouble(), f[3].toDouble()))
      }.toList()
    }
  }

  private fun nearestPlaces(lat: Double, lon: Double, count: Int): String {
    val toRad = Math.PI / 180
    val compass = arrayOf("norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste")
    val ranked = places.map { (name, cc, at) ->
      val dLat = (at[0] - lat) * toRad
      val dLon = (at[1] - lon) * toRad
      val a = Math.sin(dLat / 2).let { it * it } + Math.cos(lat * toRad) * Math.cos(at[0] * toRad) * Math.sin(dLon / 2).let { it * it }
      val km = 2 * 6371.0 * Math.asin(Math.sqrt(a))
      val bearing = (Math.toDegrees(Math.atan2(Math.sin(dLon) * Math.cos(at[0] * toRad), Math.cos(lat * toRad) * Math.sin(at[0] * toRad) - Math.sin(lat * toRad) * Math.cos(at[0] * toRad) * Math.cos(dLon))) + 360) % 360
      Triple(name, cc, km to compass[((bearing + 22.5) / 45).toInt() % 8])
    }.sortedBy { it.third.first }.take(count)
    val out = JSONArray()
    for ((name, cc, pair) in ranked) out.put(JSONObject().put("name", name).put("cc", cc).put("km", Math.round(pair.first * 10) / 10.0).put("dir", pair.second))
    return out.toString()
  }

  // P073: el GPS del EXIF (lat, lon y fecha) o null. El Selector de fotos de Android borra la ubicación de la copia que recibe la
  // app; por eso aquí se lee el ARCHIVO ORIGINAL (con acceso total, la lectura directa no se redacta; si no, `setRequireOriginal`).
  @Suppress("DEPRECATION")
  private fun exifGpsJson(exif: android.media.ExifInterface): String? {
    val out = FloatArray(2)
    if (!exif.getLatLong(out)) return null
    val lat = out[0].toDouble()
    val lon = out[1].toDouble()
    if (lat == 0.0 && lon == 0.0) return null
    val json = JSONObject().put("lat", lat).put("lon", lon)
    val date = exif.getAttribute(android.media.ExifInterface.TAG_DATETIME_ORIGINAL)
      ?: exif.getAttribute(android.media.ExifInterface.TAG_DATETIME)
    if (date != null) json.put("date", date)
    return json.toString()
  }

  /** El id de MediaStore que lleva un uri de documento de medios («image:1234») o del selector («…/media/1234»), o null. */
  private fun mediaIdOf(srcUri: String): Long? {
    val u = try { Uri.parse(srcUri) } catch (_: Throwable) { return null }
    if (u.scheme != "content") return null
    val doc = try {
      if (android.provider.DocumentsContract.isDocumentUri(appCtx(), u)) android.provider.DocumentsContract.getDocumentId(u) else null
    } catch (_: Throwable) { null }
    if (doc != null) {
      (doc.substringAfter(':', "").toLongOrNull() ?: doc.toLongOrNull())?.let { return it }
    }
    return u.lastPathSegment?.toLongOrNull()
  }

  /** El GPS de un archivo de MediaStore: lectura directa (con acceso total no se redacta) o, si no, pidiendo el original. */
  private fun gpsOfMedia(id: Long, data: String?): String? {
    if (data != null) {
      val f = java.io.File(data)
      if (f.canRead()) exifGpsJson(android.media.ExifInterface(data))?.let { return it }
    }
    if (Build.VERSION.SDK_INT >= 29) {
      try {
        val base = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id)
        val orig = MediaStore.setRequireOriginal(base)
        appCtx().contentResolver.openInputStream(orig)?.use { ins -> exifGpsJson(android.media.ExifInterface(ins))?.let { return it } }
      } catch (_: Throwable) {}
    }
    return null
  }

  // Busca la foto original y devuelve su GPS (JSON {lat, lon, date}) o un JSON {reason} con el motivo: sin_nombre, no_en_galeria,
  // sin_gps_en_original o error:<tipo>. Orden: (1) por el id de MediaStore que lleve el uri, (2) por el nombre, (3) el uri mismo.
  private fun photoGps(fileName: String, srcUri: String): String {
    var why = if (fileName.isBlank() && mediaIdOf(srcUri) == null) "sin_nombre" else "no_en_galeria"
    try {
      val resolver = appCtx().contentResolver
      val proj = arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DATA)
      val byId = mediaIdOf(srcUri)
      if (byId != null) {
        resolver.query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, proj, "${MediaStore.Images.Media._ID} = ?", arrayOf(byId.toString()), null)?.use { c ->
          if (c.moveToFirst()) {
            why = "sin_gps_en_original"
            gpsOfMedia(byId, if (!c.isNull(1)) c.getString(1) else null)?.let { return it }
          }
        }
      }
      if (fileName.isNotBlank()) {
        val sel = "${MediaStore.Images.Media.DISPLAY_NAME} = ?"
        val order = "${MediaStore.Images.Media.DATE_ADDED} DESC"
        resolver.query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, proj, sel, arrayOf(fileName), order)?.use { c ->
          while (c.moveToNext()) {
            why = "sin_gps_en_original"
            gpsOfMedia(c.getLong(0), if (!c.isNull(1)) c.getString(1) else null)?.let { return it }
          }
        }
      }
      // Último intento: el uri mismo (un archivo real legible, o un documento de medios con ACCESS_MEDIA_LOCATION).
      val u = Uri.parse(srcUri)
      if (u.scheme == "content") {
        try {
          resolver.openInputStream(u)?.use { ins -> exifGpsJson(android.media.ExifInterface(ins))?.let { return it } }
        } catch (_: Throwable) {}
      } else {
        val path = u.path
        if (path != null) {
          val f = java.io.File(path)
          if (f.canRead()) exifGpsJson(android.media.ExifInterface(path))?.let { return it }
        }
      }
    } catch (e: Throwable) {
      why = "error:" + e.javaClass.simpleName
    }
    // Sin el permiso de ubicación de medios, Android entrega el original con el GPS borrado: no es que la foto no lo tenga (P116).
    if (why == "sin_gps_en_original" && appCtx().checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) != PackageManager.PERMISSION_GRANTED) {
      why = "sin_permiso_ubicacion"
    }
    // Lo que tiene concedido la app, para que el informe diga por qué Android no entrega el GPS (HarmonyOS lo agrupa distinto).
    val ctx = appCtx()
    fun g(p: String) = if (ctx.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) "sí" else "no"
    val detalle = "Android ${Build.VERSION.SDK_INT} · fotos: " +
      (if (Build.VERSION.SDK_INT >= 33) g(Manifest.permission.READ_MEDIA_IMAGES) else g(Manifest.permission.READ_EXTERNAL_STORAGE)) +
      " · ubicación de multimedia: " + g(Manifest.permission.ACCESS_MEDIA_LOCATION) +
      " · ubicación precisa: " + g(Manifest.permission.ACCESS_FINE_LOCATION) +
      " · acceso total a archivos: " + (if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || Environment.isExternalStorageManager()) "sí" else "no")
    return JSONObject().put("reason", why).put("detalle", detalle).toString()
  }

  private fun coarsePlace(context: Context): String {
    check(context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
      "Sin permiso de ubicación."
    }
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as android.location.LocationManager
    val fix = listOf(android.location.LocationManager.NETWORK_PROVIDER, android.location.LocationManager.PASSIVE_PROVIDER)
      .mapNotNull { provider -> runCatching { manager.getLastKnownLocation(provider) }.getOrNull() }
      .maxByOrNull { it.time } ?: return ""
    // Dos decimales: unos 1,1 km. Sin servicio de nombres de lugar: nada sale del teléfono.
    val lat = Math.round(fix.latitude * 100) / 100.0
    val lon = Math.round(fix.longitude * 100) / 100.0
    val minutes = (System.currentTimeMillis() - fix.time) / 60_000
    return JSONObject().put("lat", lat).put("lon", lon).put("minutes", minutes).toString()
  }

  // Estado térmico de Android (0 normal … 6 apagado); -1 si no se conoce.
  // P28-F5: lo que llegó por «Compartir» o «crear nota», hasta que la app lo recoge.
  private var incoming: String? = null
  /** El intent que llegó con la app abierta, a la espera de que la pida. */
  @Volatile private var arrived: Intent? = null
  private val intake = Any()

  /** Copia reducida (lado mayor ≤ 896 px), enderezada y en JPEG de una imagen, o null si Android no la puede leer. */
  private fun visionCopy(path: String): java.io.File? {
    val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
    android.graphics.BitmapFactory.decodeFile(path, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val maxSide = 896
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
    val decoded = android.graphics.BitmapFactory.decodeFile(path, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null
    val scale = minOf(1f, maxSide.toFloat() / maxOf(decoded.width, decoded.height))
    val matrix = android.graphics.Matrix()
    if (scale < 1f) matrix.postScale(scale, scale)
    val rotation = runCatching {
      when (android.media.ExifInterface(path).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1)) {
        android.media.ExifInterface.ORIENTATION_ROTATE_90 -> 90f
        android.media.ExifInterface.ORIENTATION_ROTATE_180 -> 180f
        android.media.ExifInterface.ORIENTATION_ROTATE_270 -> 270f
        else -> 0f
      }
    }.getOrDefault(0f)
    if (rotation != 0f) matrix.postRotate(rotation)
    val ready = if (matrix.isIdentity) decoded else android.graphics.Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
    val out = java.io.File(appCtx().cacheDir, "vision-small-${System.currentTimeMillis()}.jpg")
    out.outputStream().use { ready.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, it) }
    if (ready !== decoded) ready.recycle()
    decoded.recycle()
    return out
  }

  private fun captureIncoming(intent: Intent?) {
    intent ?: return
    // Un enlace magnet o un archivo .torrent abierto con PyroHorns: la app lo agrega a «Torrents».
    if (intent.action == Intent.ACTION_VIEW) {
      val data = intent.data
      if (data != null && data.scheme == "magnet") {
        incoming = JSONObject().put("kind", "torrent").put("text", data.toString()).toString()
        intent.action = Intent.ACTION_MAIN
        intent.data = null
        return
      }
      if (data != null && (intent.type == "application/x-bittorrent" || data.path?.endsWith(".torrent", ignoreCase = true) == true)) {
        runCatching {
          val target = java.io.File(appCtx().cacheDir, "entrante-${System.currentTimeMillis()}.torrent")
          appCtx().contentResolver.openInputStream(data)?.use { input -> target.outputStream().use { input.copyTo(it) } }
          if (target.length() in 1..20_000_000) incoming = JSONObject().put("kind", "torrent").put("text", target.absolutePath).toString()
        }
        intent.action = Intent.ACTION_MAIN
        intent.data = null
        return
      }
    }
    // Un archivo de calendario (.ics) abierto con PyroHorns: se lee y la app pregunta si importarlo (S11).
    if (intent.action == Intent.ACTION_VIEW && (intent.type == "text/calendar" || intent.type == "application/ics")) {
      val uri = intent.data
      if (uri != null) {
        runCatching {
          val bytes = appCtx().contentResolver.openInputStream(uri)?.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (out.size() < 3_000_000) {
              val n = input.read(buffer)
              if (n < 0) break
              out.write(buffer, 0, n)
            }
            out.toByteArray()
          }
          if (bytes != null && bytes.isNotEmpty()) incoming = JSONObject().put("kind", "ics").put("text", String(bytes, Charsets.UTF_8)).toString()
        }
      }
      intent.action = Intent.ACTION_MAIN
      intent.data = null
      return
    }
    // Una orden de calendario (icono «Agenda», acceso directo, aviso u otra app que pide crear o ver un evento).
    PyroHornsCalendar.request(appCtx(), intent)?.let {
      incoming = JSONObject().put("kind", "calendar").put("text", it.toString()).toString()
      return
    }
    // Un audio o video compartido (por ejemplo, uno guardado de Instagram) se copia y se abre en «Transcribir».
    val shared = intent.type
    if (intent.action == Intent.ACTION_SEND && shared != null && (shared.startsWith("audio/") || shared.startsWith("video/"))) {
      @Suppress("DEPRECATION")
      val uri = intent.getParcelableExtra<android.net.Uri>(Intent.EXTRA_STREAM)
      if (uri != null) {
        runCatching {
          val target = java.io.File(appCtx().cacheDir, "compartido-${System.currentTimeMillis()}")
          appCtx().contentResolver.openInputStream(uri)?.use { input -> target.outputStream().use { input.copyTo(it) } }
          if (target.length() > 0) incoming = JSONObject().put("kind", "media").put("text", android.net.Uri.fromFile(target).toString()).toString()
        }
        intent.action = Intent.ACTION_MAIN
        intent.removeExtra(Intent.EXTRA_STREAM)
      }
      return
    }
    // P77: una imagen compartida se copia a la caché (el motor abre archivos, no direcciones content://) y se entrega su ruta.
    if (intent.action == Intent.ACTION_SEND && intent.type?.startsWith("image/") == true) {
      @Suppress("DEPRECATION")
      val uri = intent.getParcelableExtra<android.net.Uri>(Intent.EXTRA_STREAM)
      if (uri != null) {
        runCatching {
          val ext = when (intent.type) { "image/png" -> "png"; "image/gif" -> "gif"; "image/bmp" -> "bmp"; else -> "jpg" }
          val target = java.io.File(appCtx().cacheDir, "vision-share-${System.currentTimeMillis()}.$ext")
          appCtx().contentResolver.openInputStream(uri)?.use { input -> target.outputStream().use { input.copyTo(it) } }
          if (target.length() > 0) incoming = JSONObject().put("kind", "image").put("text", target.absolutePath).toString()
        }
        intent.action = Intent.ACTION_MAIN
        intent.removeExtra(Intent.EXTRA_STREAM)
      }
      return
    }
    val kind = when (intent.action) {
      Intent.ACTION_SEND -> "share"
      "android.intent.action.CREATE_NOTE" -> "create"
      else -> return
    }
    val text = (intent.getStringExtra(Intent.EXTRA_TEXT) ?: intent.getStringExtra(Intent.EXTRA_SUBJECT) ?: "").take(20_000)
    if (kind == "share" && text.isEmpty()) return
    incoming = JSONObject().put("kind", kind).put("text", text).toString()
    // Para que al volver a la app no se recoja otra vez.
    intent.action = Intent.ACTION_MAIN
    intent.removeExtra(Intent.EXTRA_TEXT)
  }

  // P70: una línea cada 30 s con las condiciones del teléfono. Android a veces cierra la app sin dejar motivo (señal 9 con 3 GB
  // libres, el 2026-12-01 y 02): así, al arrancar de nuevo, se ve cómo estaba lo último antes del cierre. Sin textos (S9).
  private var heartbeat: java.util.Timer? = null

  private fun startHeartbeat(context: Context) {
    if (heartbeat != null) return
    heartbeat = java.util.Timer("pyrohorns-latido", true).also { timer ->
      timer.scheduleAtFixedRate(object : java.util.TimerTask() {
        override fun run() {
          runCatching { appendDiag(heartbeatLine(context)) }
        }
      }, 30_000L, 30_000L)
    }
  }

  private fun heartbeatLine(context: Context): String {
    val memory = memorySnapshot(context)
    val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    val level = battery?.let { it.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) * 100 / maxOf(scale, 1) } ?: -1
    val plugged = (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
    val screen = (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive
    return "latido rss=${memory.optLong("rssMb")} libre=${memory.optLong("availMb")} termico=${thermalStatus(context)} " +
      "bateria=$level cargando=$plugged pantalla=${if (screen) "on" else "off"} servicio=${PyroHornsWorkService.running}"
  }

  private fun thermalStatus(context: Context): Int =
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) -1
    else (context.getSystemService(Context.POWER_SERVICE) as PowerManager).currentThermalStatus

  // --- Autoprueba (P38): la voz del sistema crea un audio y whisper lo transcribe, sin micrófono. ---
  // Solo dentro de las carpetas de voces y de modelos de dictado (fuera de las copias de seguridad).
  private fun insideVoices(path: String): File {
    val file = File(path)
    val roots = listOf(PyroHornsVoices.root(appCtx()), PyroHornsAsr.root(appCtx())).map { it.canonicalPath + File.separator }
    check(roots.any { file.canonicalPath.startsWith(it) }) { "Ruta fuera de las carpetas de voces." }
    return file
  }

  private fun openTts(context: Context): TextToSpeech {
    val ready = CountDownLatch(1)
    var status = TextToSpeech.ERROR
    val tts = TextToSpeech(context) { result ->
      status = result
      ready.countDown()
    }
    if (ready.await(15, TimeUnit.SECONDS) && status == TextToSpeech.SUCCESS) return tts
    tts.shutdown()
    throw IllegalStateException("La voz del sistema no responde.")
  }

  private fun synthesizeToFile(tts: TextToSpeech, phrase: String, file: File) {
    val done = CountDownLatch(1)
    var failed = false
    tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(utteranceId: String?) {}
      override fun onDone(utteranceId: String?) = done.countDown()

      @Deprecated("Deprecated in Java")
      override fun onError(utteranceId: String?) {
        failed = true
        done.countDown()
      }
    })
    check(tts.synthesizeToFile(phrase, null, file, "autoprueba") == TextToSpeech.SUCCESS) { "No se pudo crear el audio de prueba." }
    check(done.await(30, TimeUnit.SECONDS) && !failed) { "La voz del sistema no creó el audio de prueba." }
  }

  private fun synthesizeSpeech(context: Context, phrase: String, file: File) {
    val tts = openTts(context)
    try {
      tts.language = Locale("es", "ES")
      synthesizeToFile(tts, phrase, file)
    } finally {
      tts.shutdown()
    }
  }

  // Tipo de voz (P44): motor en uso, voces en español y, con una frase, cuántas suenan de verdad distinto.
  // Solo se sintetizan las voces sin internet; las de red no se prueban aquí.
  private fun ttsReport(phrase: String): String {
    val context = appCtx()
    val tts = openTts(context)
    val file = File(context.cacheDir, "voces.wav")
    try {
      val spanish = (tts.voices ?: emptySet())
        .filter { it.locale.language == "es" || it.locale.language == "spa" }
        .sortedBy { it.name }
      val engines = JSONArray()
      for (e in tts.engines) engines.put(JSONObject().put("name", e.name).put("label", e.label))
      val voices = JSONArray()
      for (v in spanish) {
        voices.put(
          JSONObject()
            .put("id", v.name)
            .put("network", v.isNetworkConnectionRequired)
            .put("installed", v.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) != true),
        )
      }
      val out = JSONObject().put("engine", tts.defaultEngine ?: "").put("engines", engines).put("voices", voices)
      val local = spanish.filter { !it.isNetworkConnectionRequired }.take(6)
      if (phrase.isNotEmpty() && local.size > 1) {
        // Una voz que falle no tumba el informe: se anota cuál y se sigue.
        val audio = { voice: android.speech.tts.Voice ->
          runCatching {
            check(tts.setVoice(voice) == TextToSpeech.SUCCESS)
            file.delete()
            synthesizeToFile(tts, phrase, file)
            MessageDigest.getInstance("MD5").digest(file.readBytes()).joinToString("") { "%02x".format(it) }
          }.getOrNull()
        }
        val sounds = local.map(audio)
        // Se repite una que haya sonado: si el motor no da el mismo audio, la comparación no vale.
        val again = sounds.indexOfFirst { it != null }
        val failed = JSONArray()
        local.forEachIndexed { i, v -> if (sounds[i] == null) failed.put(v.name) }
        out.put("compared", sounds.count { it != null })
          .put("failed", failed)
          .put("distinct", sounds.filterNotNull().distinct().size)
          .put("stable", again >= 0 && sounds[again] == audio(local[again]))
      }
      return out.toString()
    } finally {
      file.delete()
      tts.shutdown()
    }
  }

  // WAV de 16 bits → muestras mono a 16 kHz, lo que espera whisper.
  private fun readWav16k(file: File): FloatArray {
    val bytes = file.readBytes()
    check(bytes.size > 44 && String(bytes, 0, 4) == "RIFF" && String(bytes, 8, 4) == "WAVE") { "Audio de prueba no reconocido." }
    val buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    var pos = 12
    var channels = 1
    var rate = 16000
    var bits = 16
    var start = -1
    var length = 0
    while (pos + 8 <= bytes.size) {
      val id = String(bytes, pos, 4)
      val size = buffer.getInt(pos + 4)
      if (id == "fmt ") {
        channels = buffer.getShort(pos + 10).toInt()
        rate = buffer.getInt(pos + 12)
        bits = buffer.getShort(pos + 22).toInt()
      }
      if (id == "data") {
        start = pos + 8
        length = if (size <= 0) bytes.size - start else minOf(size, bytes.size - start)
        break
      }
      if (size < 0) break
      pos += 8 + size + (size and 1)
    }
    check(start >= 0 && bits == 16 && channels >= 1 && rate > 0) { "Audio de prueba no compatible." }
    val frames = length / (2 * channels)
    check(frames > 0) { "El audio de prueba está vacío." }
    val mono = FloatArray(frames) { buffer.getShort(start + it * 2 * channels).toFloat() / 32768f }
    if (rate == 16000) return mono
    val n = (frames.toLong() * 16000 / rate).toInt()
    return FloatArray(n) { i ->
      val x = i.toDouble() * rate / 16000
      val a = x.toInt().coerceAtMost(frames - 1)
      val b = (a + 1).coerceAtMost(frames - 1)
      mono[a] + (mono[b] - mono[a]) * (x - a).toFloat()
    }
  }

  // P62: graba tal como oye la app (misma fuente y frecuencia que el dictado), sin recortar ni subir el volumen, hasta
  // pulsar parar o 30 s. Devuelve los segundos.
  private fun recordSample(path: String): Double {
    stopListening.set(false)
    check(appCtx().checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { "Sin permiso de micrófono." }
    val rate = 16_000
    val minBuffer = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    check(minBuffer > 0) { "Este teléfono no ofrece micrófono para la voz." }
    val recorder = AudioRecord(
      MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minBuffer, rate * 2)
    )
    check(recorder.state == AudioRecord.STATE_INITIALIZED) { "No se pudo abrir el micrófono." }
    val samples = ShortArray(rate * 30)
    var n = 0
    recorder.startRecording()
    try {
      while (!stopListening.get() && n < samples.size) {
        val read = recorder.read(samples, n, minOf(rate / 10, samples.size - n))
        if (read <= 0) break
        n += read
      }
    } finally {
      recorder.stop()
      recorder.release()
    }
    val wav = ByteBuffer.allocate(44 + n * 2).order(ByteOrder.LITTLE_ENDIAN)
    wav.put("RIFF".toByteArray()).putInt(36 + n * 2).put("WAVEfmt ".toByteArray()).putInt(16)
    wav.putShort(1).putShort(1).putInt(rate).putInt(rate * 2).putShort(2).putShort(16)
    wav.put("data".toByteArray()).putInt(n * 2)
    for (i in 0 until n) wav.putShort(samples[i])
    val file = File(path)
    file.parentFile?.mkdirs()
    file.writeBytes(wav.array())
    return n.toDouble() / rate
  }

  // La misma regla que usa la escucha para decidir si hubo voz (P62): umbral = 3 × el tramo más bajo de los 5 primeros de
  // 100 ms, entre THRESHOLD_MIN y THRESHOLD_MAX, y al menos SPEECH_CHUNKS tramos seguidos por encima. Así una grabación de
  // prueba sin voz no se transcribe, como en la app (whisper inventa texto con ruido).
  private fun speechDetected(samples: FloatArray): Boolean {
    val chunk = 1600
    val levels = ArrayList<Double>()
    var i = 0
    while (i + chunk <= samples.size) {
      var energy = 0.0
      for (j in i until i + chunk) energy += samples[j] * samples[j]
      levels.add(sqrt(energy / chunk))
      i += chunk
    }
    if (levels.size <= CALIBRATION_FRAMES) return false
    val threshold = ((levels.take(CALIBRATION_FRAMES).minOrNull() ?: 0.0) * 3).coerceIn(THRESHOLD_MIN, THRESHOLD_MAX)
    var run = 0
    for (k in CALIBRATION_FRAMES until levels.size) {
      run = if (levels[k] > threshold) run + 1 else 0
      if (run >= SPEECH_CHUNKS) return true
    }
    return false
  }

  private fun music(): FloatArray = FloatArray(16_000 * 4) { i ->
    val t = i / 16_000.0
    val chord = sin(2 * PI * 261.6 * t) + sin(2 * PI * 329.6 * t) + sin(2 * PI * 392.0 * t)
    (chord * (0.12 + 0.08 * sin(2 * PI * 2.0 * t))).toFloat()
  }

  // El mismo audio se transcribe con cada modelo, para compararlos (P39-1).
  private fun voiceSelfTest(phrase: String, modelPaths: List<String>, threads: Int, prompt: String): String {
    val context = appCtx()
    val file = File(context.cacheDir, "autoprueba.wav")
    val started = System.nanoTime()
    // Sin frase: cuatro segundos de «música» (un acorde que pulsa) para ver que no se toma por habla (casilla 2).
    // Una ruta .wav es una grabación del usuario (P62).
    val samples = if (phrase.isEmpty()) music() else if (phrase.startsWith("/") && phrase.endsWith(".wav")) readWav16k(File(phrase)) else try {
      synthesizeSpeech(context, phrase, file)
      readWav16k(file)
    } finally {
      file.delete()
    }
    // Una grabación del usuario sin voz (solo ruido o música) no se transcribe: igual que al dictar.
    val recorded = phrase.startsWith("/") && phrase.endsWith(".wav")
    val gated = recorded && !speechDetected(samples)
    normalize(samples, samples.size)
    val synthMs = (System.nanoTime() - started) / 1_000_000
    val seconds = samples.size / 16000.0
    val audioCtx = (ceil(seconds * 50).toInt() + 192).coerceIn(512, 1500)
    val results = JSONArray()
    for (path in modelPaths) {
      val before = System.nanoTime()
      // Un modelo que falle no impide probar los demás: se anota su error.
      val text = runCatching {
        if (gated) {
          ""
        } else if (PyroHornsAsr.handles(path)) {
          PyroHornsAsr.transcribe(path, samples, threads)
        } else {
          whisperNative.transcribe(whisperFor(path), samples, threads, prompt, audioCtx, "es")
        }
      }
      val item = JSONObject().put("text", text.getOrDefault("")).put("transcribeMs", (System.nanoTime() - before) / 1_000_000)
      text.exceptionOrNull()?.let { item.put("error", "${it.javaClass.simpleName}: ${it.message}") }
      results.put(item)
    }
    return JSONObject()
      .put("engine", PyroHornsWhisperNative.variant)
      .put("synthMs", synthMs)
      .put("gated", gated)
      .put("seconds", seconds)
      .put("results", results)
      .toString()
  }

  // Sube el dictado hasta un pico razonable (sin pasar de MAX_GAIN): así se oyen también las voces bajas.
  private fun normalize(samples: FloatArray, n: Int): Pair<Float, Float> {
    var peak = 0f
    for (i in 0 until n) peak = maxOf(peak, abs(samples[i]))
    if (peak <= 0f) return 0f to 1f
    val gain = minOf(PEAK_TARGET / peak, MAX_GAIN).coerceAtLeast(1f)
    for (i in 0 until n) samples[i] = (samples[i] * gain).coerceIn(-1f, 1f)
    return peak to gain
  }

  // SHA-256 en streaming (el modelo pesa ~60 MB): se compara con la huella fijada antes de usarlo.
  private fun sha256Of(path: String): String {
    val digest = java.security.MessageDigest.getInstance("SHA-256")
    File(path).inputStream().use { input ->
      val buffer = ByteArray(1 shl 16)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private data class WritableCalendar(val id: Long, val name: String, val visible: Boolean)

  // El calendario donde se guarda: con permiso de escritura, y de preferencia visible, principal y sincronizado (P26-C3).
  private fun pickCalendar(context: Context): WritableCalendar {
    var best: WritableCalendar? = null
    var bestScore = -1
    context.contentResolver.query(
      CalendarContract.Calendars.CONTENT_URI,
      arrayOf(
        CalendarContract.Calendars._ID,
        CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
        CalendarContract.Calendars.VISIBLE,
        CalendarContract.Calendars.IS_PRIMARY,
        CalendarContract.Calendars.SYNC_EVENTS
      ),
      "${CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL} >= ${CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR}",
      null,
      null
    )?.use { cursor ->
      while (cursor.moveToNext()) {
        val visible = cursor.getInt(2) == 1
        val score = (if (visible) 4 else 0) + (if (cursor.getInt(3) == 1) 2 else 0) + (if (cursor.getInt(4) == 1) 1 else 0)
        if (score > bestScore) {
          bestScore = score
          best = WritableCalendar(cursor.getLong(0), cursor.getString(1) ?: "Calendario", visible)
        }
      }
    }
    return checkNotNull(best) { "No hay ningún calendario en el que escribir. Crea uno en la app Calendario." }
  }

  // Se pide al Reloj con EXTRA_SKIP_UI: la creación es directa. No se puede comprobar desde la app que quedó guardada.
  private fun openClock(intent: Intent) {
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      appCtx().startActivity(intent)
    } catch (e: ActivityNotFoundException) {
      throw IllegalStateException("Este teléfono no tiene una app de reloj que lo admita.", e)
    }
  }

  // Si la sesión anterior no terminó en reposo («idle»/«start»), se guarda su rastro como cierre inesperado.
  private fun rotateSessionLog(dir: File, context: Context) {
    val current = File(dir, "session.log")
    if (current.exists()) {
      // Las líneas del registro de llama.cpp no cuentan para saber en qué estado terminó.
      val lastLine = current.readLines().lastOrNull { it.isNotBlank() && " llama: " !in it } ?: ""
      val clean = lastLine.isEmpty() || lastLine.endsWith(" idle") || lastLine.endsWith(" start") || lastLine.endsWith(" backend ok")
      if (!clean) {
        val saved = File(dir, "crash-last.log")
        current.copyTo(saved, overwrite = true)
        // El motivo que registró Android distingue un fallo del motor de un cierre hecho por el usuario (P32-7).
        lastExitReason(context)?.let { saved.appendText("\n# motivo-android=$it\n") }
      }
      current.delete()
    }
  }

  // Tramos de texto legible de un volcado binario (tombstone): nombres de bibliotecas y funciones.
  private fun printableRuns(bytes: ByteArray): String {
    val out = StringBuilder()
    val run = StringBuilder()
    for (b in bytes) {
      val c = b.toInt() and 0xFF
      if (c in 32..126) {
        run.append(c.toChar())
      } else {
        if (run.length >= 8) out.append(run).append('\n')
        run.setLength(0)
      }
      if (out.length > 20000) break
    }
    if (run.length >= 8 && out.length <= 20000) out.append(run)
    return out.toString().take(20000)
  }

  private fun lastExitReason(context: Context): Int? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    return runCatching {
      val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      manager.getHistoricalProcessExitReasons(context.packageName, 0, 1).firstOrNull()?.reason
    }.getOrNull()
  }

  /** Solo el bloque del hilo principal de la traza de un ANR (nombres de funciones, sin datos). */
  private fun mainThread(reader: java.io.BufferedReader): String {
    val out = StringBuilder()
    var inside = false
    var lines = 0
    while (lines < 80) {
      val line = reader.readLine() ?: break
      if (!inside && line.startsWith("\"main\"")) inside = true
      if (!inside) continue
      if (line.isBlank()) break
      out.appendLine(line.take(200))
      lines++
    }
    return out.toString()
  }

  private fun exitInfos(context: Context, max: Int = 6): JSONArray {
    val result = JSONArray()
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return result
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    for (info in manager.getHistoricalProcessExitReasons(context.packageName, 0, max)) {
      val item = JSONObject()
        .put("reason", info.reason)
        .put("description", info.description ?: "")
        .put("status", info.status)
        .put("timestamp", info.timestamp)
        .put("rssKb", info.rss)
        .put("pssKb", info.pss)
        // 100 = en primer plano; 400 o más = en segundo plano.
        .put("importance", info.importance)
      if (info.reason == android.app.ApplicationExitInfo.REASON_CRASH_NATIVE) {
        val trace = try {
          info.traceInputStream?.use { printableRuns(it.readBytes()) } ?: ""
        } catch (e: Exception) {
          ""
        }
        item.put("trace", trace)
      }
      // «La app dejó de responder»: la traza de Android dice en qué se quedó parado el hilo principal.
      if (info.reason == android.app.ApplicationExitInfo.REASON_ANR) {
        val trace = try {
          info.traceInputStream?.use { mainThread(it.bufferedReader()) } ?: ""
        } catch (e: Exception) {
          ""
        }
        item.put("trace", trace)
      }
      result.put(item)
    }
    return result
  }

  // --- Diagnóstico ampliado de las versiones de prueba. Sin conversaciones, nombres, números ni claves (S9). ---
  private val diagLock = Any()

  private fun appendDiag(line: String) {
    synchronized(diagLock) {
      runCatching {
        val file = File(diagnosticsDir(), "app-events.log")
        if (file.length() > APP_LOG_MAX) file.writeText(file.readText().takeLast(APP_LOG_MAX / 2))
        file.appendText("${SimpleDateFormat("HH:mm:ss.SSS", Locale.US).format(Date())} ${line.replace('\n', ' ').take(8000)}\n")
      }
    }
  }

  // Textos del interruptor «Incluir textos»: en la carpeta que Android no copia a las copias de seguridad.
  private fun textsFile(context: Context) = File(context.noBackupFilesDir, "textos.log")

  private fun appendDiagText(context: Context, line: String) {
    synchronized(diagLock) {
      runCatching {
        val file = textsFile(context)
        if (file.length() > APP_LOG_MAX) file.writeText(file.readText().takeLast(APP_LOG_MAX / 2))
        file.appendText("${SimpleDateFormat("HH:mm:ss.SSS", Locale.US).format(Date())} ${line.replace('\n', ' ').take(8100)}\n")
      }
    }
  }

  // Lo de la sesión anterior se conserva aunque terminara bien: ayuda cuando Android cierra la app en reposo.
  private fun keepPreviousSession(dir: File) {
    val events = File(dir, "app-events.log")
    if (events.exists()) {
      events.copyTo(File(dir, "app-events.prev.log"), overwrite = true)
      events.delete()
    }
    val session = File(dir, "session.log")
    if (session.exists()) session.copyTo(File(dir, "session.prev.log"), overwrite = true)
  }

  private fun memorySnapshot(context: Context): JSONObject {
    val info = ActivityManager.MemoryInfo()
    (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(info)
    val status = runCatching { File("/proc/self/status").readLines() }.getOrDefault(emptyList())
    fun mb(key: String): Long = status.firstOrNull { it.startsWith("$key:") }?.filter { it.isDigit() }?.toLongOrNull()?.div(1024) ?: -1L
    return JSONObject()
      .put("rssMb", mb("VmRSS"))
      .put("peakMb", mb("VmHWM"))
      .put("availMb", info.availMem / 1048576)
      .put("totalMb", info.totalMem / 1048576)
      .put("thresholdMb", info.threshold / 1048576)
      .put("low", info.lowMemory)
  }

  // Avisos y errores del registro de Android; el sistema solo deja ver los de la propia app.
  private fun logcatTail(lines: Int): String = runCatching {
    val process = ProcessBuilder("logcat", "-d", "-v", "time", "-t", lines.toString(), "*:W").redirectErrorStream(true).start()
    val text = process.inputStream.bufferedReader().readText()
    process.waitFor()
    text.takeLast(300_000)
  }.getOrElse { "no disponible: ${it.javaClass.simpleName}" }

  private fun fullDiagnostics(context: Context, logcatLines: Int): String {
    val dir = diagnosticsDir()
    fun read(name: String, max: Int): String = File(dir, name).let { if (it.exists()) it.readText().takeLast(max) else "" }
    val permissions = JSONObject()
    val wanted = listOf(
      "microfono" to Manifest.permission.RECORD_AUDIO,
      "contactos" to Manifest.permission.READ_CONTACTS,
      "calendario" to Manifest.permission.WRITE_CALENDAR
    )
    for ((key, name) in wanted) permissions.put(key, context.checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED)
    permissions.put("todosLosArchivos", Build.VERSION.SDK_INT < Build.VERSION_CODES.R || Environment.isExternalStorageManager())
    return JSONObject()
      .put("device", "${Build.MANUFACTURER} ${Build.MODEL} (${Build.DEVICE}, ${Build.HARDWARE})")
      .put("android", "${Build.VERSION.RELEASE} · SDK ${Build.VERSION.SDK_INT}")
      .put("abis", Build.SUPPORTED_ABIS.joinToString(","))
      .put("memory", memorySnapshot(context))
      .put("storageFreeMb", context.filesDir.usableSpace / 1048576)
      .put("storageTotalMb", context.filesDir.totalSpace / 1048576)
      .put("permissions", permissions)
      .put("crashLog", read("crash-last.log", 400_000))
      .put("crashDate", File(dir, "crash-last.log").let { if (it.exists()) it.lastModified() else 0L })
      .put("sessionLog", read("session.log", 400_000))
      .put("prevSessionLog", read("session.prev.log", 200_000))
      .put("appLog", read("app-events.log", 1_000_000))
      .put("prevAppLog", read("app-events.prev.log", 500_000))
      .put("exits", exitInfos(context, 16))
      .put("logcat", logcatTail(logcatLines))
      .put("texts", textsFile(context).let { if (it.exists()) it.readText().takeLast(600_000) else "" })
      .toString()
  }

  // Acceso «Hablar» al mantener pulsado el icono de la app (P40).
  private fun publishShortcut(context: Context) {
    if (Build.VERSION.SDK_INT < 25) return
    try {
      val shortcut = ShortcutInfo.Builder(context, "hablar")
        .setShortLabel("Hablar")
        .setLongLabel("Hablar con PyroHorns")
        .setIcon(Icon.createWithResource(context, R.drawable.pyrohorns_icono))
        .setIntent(PyroHornsAssistActivity.intent(context).setAction(Intent.ACTION_VIEW))
        .build()
      context.getSystemService(ShortcutManager::class.java)?.dynamicShortcuts = listOf(shortcut)
    } catch (e: Exception) {
      appendDiag("acceso del icono no publicado: ${e.javaClass.simpleName}")
    }
  }

  private var openRoute: String? = null
  private fun captureRoute(intent: Intent?) {
    val route = intent?.getStringExtra(PyroHornsWorkService.EXTRA_ROUTE) ?: return
    openRoute = route
    intent.removeExtra(PyroHornsWorkService.EXTRA_ROUTE)
  }

  // Habilidades tipo Celia y batería: aparte porque `definition()` ya rozaba el límite de 64 KB de la JVM («Method too large»).
  private fun ModuleDefinitionBuilder.defineCeliaFunctions() {
    // Asistente tipo Celia (2026-12-20): una intención genérica (música, mapas, buscar, ajustes…), linterna y captura.
    // `spec` es JSON: {action, data?, type?, package?, extras?{clave:texto}}. Devuelve false si ninguna app la atiende.
    Function("startIntent") { spec: String ->
      val o = JSONObject(spec)
      val intent = Intent(o.getString("action"))
      val data = o.optString("data")
      val type = o.optString("type")
      if (data.isNotEmpty() && type.isNotEmpty()) intent.setDataAndType(Uri.parse(data), type)
      else if (data.isNotEmpty()) intent.data = Uri.parse(data)
      else if (type.isNotEmpty()) intent.type = type
      o.optString("package").takeIf { it.isNotEmpty() }?.let { intent.setPackage(it) }
      o.optJSONObject("extras")?.let { e -> e.keys().forEach { k -> intent.putExtra(k, e.getString(k)) } }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        if (intent.resolveActivity(appCtx().packageManager) == null) false else { appCtx().startActivity(intent); true }
      } catch (e: Exception) { false }
    }
    Function("setTorch") { on: Boolean ->
      val cm = appCtx().getSystemService(Context.CAMERA_SERVICE) as android.hardware.camera2.CameraManager
      val id = cm.cameraIdList.firstOrNull {
        cm.getCameraCharacteristics(it).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
      }
      if (id == null) false else { cm.setTorchMode(id, on); true }
    }
    Function("takeScreenshot") {
      val svc = PyroHornsAccessibilityService.instance
      if (svc == null || android.os.Build.VERSION.SDK_INT < 28) false
      else svc.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT)
    }

    // Sin ahorro de batería: ¿ya está exento? y el diálogo del sistema para pedirlo con un toque (el ajuste lo cambia el usuario).
    Function("ignoringBatteryOptimizations") {
      (appCtx().getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(appCtx().packageName)
    }
    Function("requestIgnoreBatteryOptimizations") {
      val ctx = appCtx()
      val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { ctx.startActivity(intent); true } catch (e: Exception) { false }
    }

  }

  /** Mantiene pequeño el método generado por Expo que registra todas las funciones del módulo. */
  private fun ModuleDefinitionBuilder.defineAssistantDeviceFunctions() {
    Function("adjustVolume") { direction: String ->
      val am = appCtx().getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val adjust = when (direction) {
        "subir" -> AudioManager.ADJUST_RAISE
        "silenciar" -> AudioManager.ADJUST_MUTE
        else -> AudioManager.ADJUST_LOWER
      }
      am.adjustStreamVolume(AudioManager.STREAM_MUSIC, adjust, AudioManager.FLAG_SHOW_UI)
    }
    Function("canWriteSettings") { Settings.System.canWrite(appCtx()) }
    Function("openWriteSettings") {
      appCtx().startActivity(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + appCtx().packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("adjustBrightness") { direction: String ->
      if (!Settings.System.canWrite(appCtx())) false else {
        val resolver = appCtx().contentResolver
        val current = try { Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS) } catch (e: Settings.SettingNotFoundException) { 128 }
        val next = (if (direction == "subir") current + 26 else current - 26).coerceIn(10, 255)
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, next)
        true
      }
    }
    Function("openWifiPanel") {
      appCtx().startActivity(Intent(Settings.Panel.ACTION_WIFI).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("notificationsAllowed") { PyroHornsBank.allowed(appCtx()) }
    Function("openNotificationSettings") { PyroHornsBank.openSettings(appCtx()) }
    val recentNotificationsFn = AsyncFunction("recentNotifications") Coroutine { limit: Int ->
      withContext(Dispatchers.IO) { PyroHornsNotifications.recent(appCtx(), limit) }
    }
    recentNotificationsFn.runOnQueue(PyroHornsThreads.intake)
    Function("dismissNotification") { key: String -> PyroHornsNotifications.dismiss(key) }
    Function("replyToNotification") { key: String, text: String -> PyroHornsNotifications.reply(key, text) }
    val requestSmsPermissionFn = AsyncFunction("requestSmsPermission") { promise: Promise ->
      val context = appCtx()
      val wanted = arrayOf(Manifest.permission.READ_SMS, Manifest.permission.SEND_SMS)
      if (wanted.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *wanted)
      }
    }
    requestSmsPermissionFn.runOnQueue(Queues.MAIN)
    val readRecentSmsFn = AsyncFunction("readRecentSms") { limit: Int ->
      val context = appCtx()
      check(context.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED) { "Sin permiso de SMS." }
      val out = JSONArray()
      context.contentResolver.query(Uri.parse("content://sms"), arrayOf("address", "body", "date"), null, null, "date DESC")?.use { cursor ->
        var left = limit.coerceIn(1, 20)
        while (left > 0 && cursor.moveToNext()) {
          val from = cursor.getString(0)?.trim().orEmpty()
          val body = cursor.getString(1)?.trim().orEmpty()
          if (from.isEmpty() && body.isEmpty()) continue
          out.put(JSONObject().put("from", from).put("body", body).put("at", cursor.getLong(2)))
          left--
        }
      }
      out.toString()
    }
    readRecentSmsFn.runOnQueue(PyroHornsThreads.sms)
    val sendSmsFn = AsyncFunction("sendSms") { number: String, body: String, promise: Promise ->
      val context = appCtx()
      check(context.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) { "Sin permiso de SMS." }
      try {
        @Suppress("DEPRECATION")
        val manager = android.telephony.SmsManager.getDefault()
        manager.sendMultipartTextMessage(number, null, manager.divideMessage(body), null, null)
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("sms_enviar", e.message ?: "No se pudo enviar el SMS.", e)
      }
    }
    sendSmsFn.runOnQueue(PyroHornsThreads.sms)
  }

  override fun definition() = ModuleDefinition {
    defineParte1()
    defineParte2()
    defineParte3()
    defineParte4()
  }

  // Parte de `definition()`: el registro de todas las funciones está cerca del tope de 64 KB de Java por método.
  private fun ModuleDefinitionBuilder.defineParte1() {
    Name("PyroHornsLlama")

    Events("onEvent", "onVoiceLevel", "onDownload")

    // El orbe fuera de la app (P40).
    Function("closeAssistant") {
      val activity = appContext.currentActivity
      if (activity is PyroHornsAssistActivity) activity.runOnUiThread { activity.finish() }
    }

    Function("isAssistant") {
      Build.VERSION.SDK_INT >= 29 &&
        (appCtx().getSystemService(Context.ROLE_SERVICE) as RoleManager).isRoleHeld(RoleManager.ROLE_ASSISTANT)
    }

    // P28-F5: texto que llega de otras apps («Compartir → PyroHorns») o la acción «crear nota» del sistema. Va al editor de notas y
    // el usuario decide si lo guarda (S11). JSON {"kind":"share"|"create","text":"…"} o vacío; se entrega una sola vez.
    // Copiar un video compartido tarda: se hace aquí, fuera del hilo principal (en OnNewIntent congelaba la app).
    val takeIncomingFn = AsyncFunction("takeIncoming") Coroutine { ->
      withContext(Dispatchers.IO) {
        synchronized(intake) {
          if (incoming == null) captureIncoming(arrived ?: appContext.currentActivity?.intent)
          arrived = null
          val value = incoming ?: ""
          incoming = null
          value
        }
      }
    }
    takeIncomingFn.runOnQueue(PyroHornsThreads.intake)
    OnNewIntent { intent ->
      arrived = intent
      captureRoute(intent)
    }

    // Tocar el aviso de trabajo lleva a la conversación que lo puso. Se entrega una sola vez.
    Function("takeRoute") {
      captureRoute(appContext.currentActivity?.intent)
      val value = openRoute ?: ""
      openRoute = null
      value
    }
    // ¿El teléfono está enchufado? (La materia desde Drive se actualiza sola solo cargando.)
    Function("isCharging") {
      val battery = appCtx().registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
      (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
    }

    // ¿La red cobra por uso (datos móviles o un punto de acceso)?
    Function("isMetered") {
      (appCtx().getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager).isActiveNetworkMetered
    }

    // Otra app del teléfono por su nombre (Gestor de archivos +): {"package","label"} o vacío. Solo apps con icono de inicio.
    Function("findLauncherApp") { labels: List<String> ->
      val pm = appCtx().packageManager
      val wanted = labels.map { it.trim().lowercase() }
      val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val hit = pm.queryIntentActivities(main, 0).firstOrNull { wanted.contains(it.loadLabel(pm).toString().trim().lowercase()) }
      if (hit == null) "" else JSONObject().put("package", hit.activityInfo.packageName).put("label", hit.loadLabel(pm).toString()).toString()
    }
    Function("launchApp") { packageName: String ->
      val intent = appCtx().packageManager.getLaunchIntentForPackage(packageName)
      if (intent == null) false else {
        appCtx().startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      }
    }

    defineAssistantDeviceFunctions()
    defineCeliaFunctions()

    // Apps predeterminadas del teléfono (P28-F5). El rol «Notas» existe desde Android 14.
    Function("openDefaultAppsSettings") {
      appCtx().startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("notesRoleState") {
      if (Build.VERSION.SDK_INT < 34) return@Function "unavailable"
      val roles = appCtx().getSystemService(Context.ROLE_SERVICE) as RoleManager
      when {
        !roles.isRoleAvailable(NOTES_ROLE) -> "unavailable"
        roles.isRoleHeld(NOTES_ROLE) -> "held"
        else -> "available"
      }
    }
    Function("requestNotesRole") {
      if (Build.VERSION.SDK_INT >= 34) {
        val roles = appCtx().getSystemService(Context.ROLE_SERVICE) as RoleManager
        if (roles.isRoleAvailable(NOTES_ROLE)) {
          appCtx().startActivity(roles.createRequestRoleIntent(NOTES_ROLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
      }
    }

    // P70: pantallas del teléfono que deciden si la app sigue viva en segundo plano. «startup»: Inicio de aplicaciones de Huawei
    // (o los detalles de la app en otros teléfonos); «battery»: optimización de batería. Devuelve lo que abrió.
    Function("openBackgroundSettings") { which: String ->
      val ctx = appCtx()
      val tries = if (which == "startup") listOf(
        Intent().setClassName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
        Intent().setClassName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + ctx.packageName)),
      ) else listOf(
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + ctx.packageName)),
      )
      for ((i, intent) in tries.withIndex()) {
        try {
          ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          return@Function if (i == tries.lastIndex) "detalles" else which
        } catch (e: Exception) {
          // siguiente alternativa
        }
      }
      "ninguna"
    }

    // Donde el teléfono deja elegir el asistente (gesto o botón).
    Function("openAssistantSettings") {
      val open = { action: String -> appCtx().startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      try {
        open(Settings.ACTION_VOICE_INPUT_SETTINGS)
      } catch (e: ActivityNotFoundException) {
        open(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
      }
    }

    // Voces propias (P47). La carpeta, la descompresión de paquetes y la lectura con sherpa-onnx.
    Function("voicesDir") { PyroHornsVoices.root(appCtx()).path }
    val voiceExtractFn = AsyncFunction("voiceExtract") Coroutine { source: String, dest: String, data: String, stamp: String ->
      withContext(Dispatchers.IO) { PyroHornsVoices.extract(appCtx(), source, insideVoices(dest), insideVoices(data), stamp) }
    }
    voiceExtractFn.runOnQueue(PyroHornsThreads.voice)
    Function("voicePrune") { keep: List<String> -> PyroHornsVoices.prune(appCtx(), keep) }
    // P48: modelos de dictado de sherpa-onnx.
    Function("dictationDir") { PyroHornsAsr.root(appCtx()).path }
    val dictationExtractFn = AsyncFunction("dictationExtract") Coroutine { archive: String, dest: String, kind: String, stamp: String ->
      withContext(Dispatchers.IO) { PyroHornsAsr.extract(insideVoices(archive), insideVoices(dest), kind, stamp) }
    }
    dictationExtractFn.runOnQueue(PyroHornsThreads.voice)
    val voiceSpeakFn = AsyncFunction("voiceSpeak") { dir: String, data: String, text: String, sid: Int, speed: Double, pitch: Double, promise: Promise ->
      PyroHornsVoices.speak(File(dir), File(data), text, sid, speed.toFloat(), pitch.toFloat()) { error ->
        if (error == null) promise.resolve(null) else promise.reject("ERR_VOICE", error.message ?: "No se pudo leer con la voz.", error)
      }
    }
    voiceSpeakFn.runOnQueue(PyroHornsThreads.voice)
    Function("voiceStop") { PyroHornsVoices.stop() }
    Function("voiceWarm") { dir: String, data: String -> PyroHornsVoices.warm(File(dir), File(data)) }
    val voiceMeasureFn = AsyncFunction("voiceMeasure") Coroutine { dir: String, data: String, text: String, sid: Int ->
      withContext(Dispatchers.IO) { PyroHornsVoices.measure(File(dir), File(data), text, sid) }
    }
    voiceMeasureFn.runOnQueue(PyroHornsThreads.voice)
    // P061 (B): el podcast del cuaderno con las voces propias, frase a frase a WAV.
    val voiceToFileFn = AsyncFunction("voiceToFile") Coroutine { dir: String, data: String, text: String, sid: Int, speed: Double, out: String ->
      withContext(Dispatchers.IO) { PyroHornsVoices.toFile(File(dir), File(data), text, sid, speed.toFloat(), File(out)) }
    }
    voiceToFileFn.runOnQueue(PyroHornsThreads.voice)
    Function("voiceDelete") { path: String ->
      PyroHornsVoices.release()
      PyroHornsAsr.release()
      insideVoices(path).deleteRecursively()
    }

    // Ajustes de «Texto a voz»: elegir motor o descargar voces (P44).
    Function("openTtsSettings") {
      val open = { action: String -> appCtx().startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      try {
        open("com.android.settings.TTS_SETTINGS")
      } catch (e: Exception) {
        open(Settings.ACTION_SETTINGS)
      }
    }

    // Trabajo en curso (P41): servicio en primer plano con aviso.
    Function("startWork") { label: String, route: String, awake: Boolean -> PyroHornsWorkService.start(appCtx(), label, route, awake) }
    Function("stopWork") { PyroHornsWorkService.stop(appCtx()) }
    Function("isWorking") { PyroHornsWorkService.running }

    // Fluidez (P42).
    Function("watchFrames") { watchFrames() }
    Function("screenFrames") { screenFrames() }

    // v1 etapa 3: documentos.
    val readDocumentFn = AsyncFunction("readDocument") Coroutine { uri: String, kind: String ->
      withContext(Dispatchers.IO) { PyroHornsDocuments.read(appCtx(), uri, kind) }
    }
    readDocumentFn.runOnQueue(PyroHornsThreads.work)
    // Auditoría de privacidad en el teléfono: permisos de las apps con icono y contenido de un APK.
    val appsAuditFn = AsyncFunction("appsAudit") Coroutine { -> withContext(Dispatchers.IO) { PyroHornsAppAudit.apps(appCtx()) } }
    appsAuditFn.runOnQueue(PyroHornsThreads.work)
    val apkAuditFn = AsyncFunction("apkAudit") Coroutine { path: String -> withContext(Dispatchers.IO) { PyroHornsAppAudit.apk(appCtx(), path) } }
    apkAuditFn.runOnQueue(PyroHornsThreads.work)
    // Los colores del orbe siguen al tema elegido.
    Function("setOrbColors") { colors: List<String> -> OrbColors.set(appCtx(), colors) }
    // Transmitir a la tele: pantalla del sistema, DLNA y Chromecast.
    Function("castMirror") { PyroHornsCast.mirrorSettings(appCtx()) }
    val castDiscoverFn = AsyncFunction("castDiscover") Coroutine { -> withContext(Dispatchers.IO) { PyroHornsCast.discover(appCtx()) } }
    castDiscoverFn.runOnQueue(PyroHornsThreads.work)
    val castPlayFn = AsyncFunction("castPlay") Coroutine { device: String, uri: String, mime: String, title: String ->
      withContext(Dispatchers.IO) { PyroHornsCast.play(appCtx(), device, uri, mime, title) }
    }
    castPlayFn.runOnQueue(PyroHornsThreads.work)
    val castStopFn = AsyncFunction("castStop") Coroutine { -> withContext(Dispatchers.IO) { PyroHornsCast.stop(appCtx()) } }
    castStopFn.runOnQueue(PyroHornsThreads.work)
    val castSinkFn = AsyncFunction("castSink") Coroutine { device: String -> withContext(Dispatchers.IO) { PyroHornsCast.sink(appCtx(), device) } }
    castSinkFn.runOnQueue(PyroHornsThreads.work)
    val castRemuxFn = AsyncFunction("castRemux") Coroutine { uri: String -> withContext(Dispatchers.IO) { PyroHornsCast.remux(appCtx(), uri) } }
    castRemuxFn.runOnQueue(PyroHornsThreads.work)
    val castStatusFn = AsyncFunction("castStatus") Coroutine { -> withContext(Dispatchers.IO) { PyroHornsCast.status() } }
    castStatusFn.runOnQueue(PyroHornsThreads.work)
    val castControlFn = AsyncFunction("castControl") Coroutine { action: String, value: Int -> withContext(Dispatchers.IO) { PyroHornsCast.control(action, value) } }
    castControlFn.runOnQueue(PyroHornsThreads.work)
    // Salud: pide a Gadgetbridge que exporte ya (solo lo hace si el usuario lo permitió allí).
    Function("healthExport") {
      var found = false
      for (app in listOf("nodomain.freeyourgadget.gadgetbridge", "nodomain.freeyourgadget.gadgetbridge.nightly")) {
        if (appCtx().packageManager.getLaunchIntentForPackage(app) == null) continue
        appCtx().sendBroadcast(Intent("nodomain.freeyourgadget.gadgetbridge.command.TRIGGER_DATABASE_EXPORT").setPackage(app))
        found = true
      }
      found
    }
    // Finanzas: avisos del banco por notificaciones o por IMAP.
    Function("bankAllowed") { PyroHornsBank.allowed(appCtx()) }
    Function("bankSettings") { PyroHornsBank.openSettings(appCtx()) }
    Function("bankTake") { PyroHornsBank.take(appCtx()) }
    val bankImapFn = AsyncFunction("bankImap") Coroutine { host: String, user: String, password: String, after: Double, days: Int, terms: List<String> ->
      withContext(Dispatchers.IO) { PyroHornsBank.imap(host, user, password, after.toLong(), days, terms) }
    }
    bankImapFn.runOnQueue(PyroHornsThreads.work)
    // PyroHorns como calendario (A): calendarios y eventos de Android, avisos, icono y acceso directo.
    val calendarListFn = AsyncFunction("calendarList") { PyroHornsCalendar.calendars(appCtx()) }
    calendarListFn.runOnQueue(PyroHornsThreads.calendar)
    val calendarEventsFn = AsyncFunction("calendarEvents") { start: Double, end: Double -> PyroHornsCalendar.events(appCtx(), start.toLong(), end.toLong()) }
    calendarEventsFn.runOnQueue(PyroHornsThreads.calendar)
    val calendarReminderFn = AsyncFunction("calendarReminder") { id: String -> PyroHornsCalendar.reminder(appCtx(), id.toLong()) }
    calendarReminderFn.runOnQueue(PyroHornsThreads.calendar)
    val calendarSaveFn = AsyncFunction("calendarSave") { json: String -> PyroHornsCalendar.save(appCtx(), json) }
    calendarSaveFn.runOnQueue(PyroHornsThreads.calendar)
    val calendarRemoveFn = AsyncFunction("calendarRemove") { id: String, instanceStart: Double -> PyroHornsCalendar.remove(appCtx(), id.toLong(), instanceStart.toLong()) }
    calendarRemoveFn.runOnQueue(PyroHornsThreads.calendar)
    val calendarCreateLocalFn = AsyncFunction("calendarCreateLocal") { name: String -> PyroHornsCalendar.createLocal(appCtx(), name) }
    calendarCreateLocalFn.runOnQueue(PyroHornsThreads.calendar)
    Function("isCalendarApp") { PyroHornsCalendar.isCalendarApp(appCtx()) }
    val setCalendarAppFn = AsyncFunction("setCalendarApp") { on: Boolean -> PyroHornsCalendar.setCalendarApp(appCtx(), on) }
    setCalendarAppFn.runOnQueue(PyroHornsThreads.calendar)
    val pinCalendarShortcutFn = AsyncFunction("pinCalendarShortcut") { PyroHornsCalendar.pinShortcut(appCtx()) }
    pinCalendarShortcutFn.runOnQueue(PyroHornsThreads.calendar)
    // Material de una asignatura: descomprimir un .zip y reconocer el texto de una foto.
    val unzipFilesFn = AsyncFunction("unzipFiles") Coroutine { uri: String -> withContext(Dispatchers.IO) { PyroHornsDocuments.unzip(appCtx(), uri) } }
    unzipFilesFn.runOnQueue(PyroHornsThreads.work)
    // Escáner de documentos (OpenCV): detectar el papel, enderezarlo y limpiarlo, y juntar las páginas en un PDF.
    val scanDetectFn = AsyncFunction("scanDetect") Coroutine { path: String, minArea: Double -> withContext(Dispatchers.IO) { PyroHornsScanner.detect(path, minArea) } }
    scanDetectFn.runOnQueue(PyroHornsThreads.work)
    val scanProcessFn = AsyncFunction("scanProcess") Coroutine { path: String, corners: String, mode: String, rotate: Int, out: String, maxSide: Int ->
      withContext(Dispatchers.IO) { PyroHornsScanner.process(path, corners, mode, rotate, out, maxSide) }
    }
    scanProcessFn.runOnQueue(PyroHornsThreads.work)
    val scanComposeFn = AsyncFunction("scanCompose") Coroutine { front: String, back: String, out: String -> withContext(Dispatchers.IO) { PyroHornsScanner.compose(front, back, out) } }
    scanComposeFn.runOnQueue(PyroHornsThreads.work)
    val scanSealFn = AsyncFunction("scanSeal") Coroutine { path: String, tint: String, sensitivity: Double, out: String -> withContext(Dispatchers.IO) { PyroHornsScanner.seal(path, tint, sensitivity, out) } }
    scanSealFn.runOnQueue(PyroHornsThreads.work)
    val scanStampsFn = AsyncFunction("scanStamps") Coroutine { path: String, stamps: String, out: String -> withContext(Dispatchers.IO) { PyroHornsScanner.stamps(path, stamps, out) } }
    scanStampsFn.runOnQueue(PyroHornsThreads.work)
    val scanPdfFn = AsyncFunction("scanPdf") Coroutine { paths: String, texts: String, out: String -> withContext(Dispatchers.IO) { PyroHornsScanner.pdf(appCtx(), paths, texts, out) } }
    scanPdfFn.runOnQueue(PyroHornsThreads.work)
    val ocrImageFn = AsyncFunction("ocrImage") Coroutine { uri: String, dataDir: String, language: String ->
      withContext(Dispatchers.IO) { PyroHornsOcr.recognizeImage(appCtx(), uri, dataDir, language) }
    }
    ocrImageFn.runOnQueue(PyroHornsThreads.ocr)
    // Transcribir un archivo de audio por tramos (el texto de cada uno, con el modelo de dictado elegido).
    val audioOpenFn = AsyncFunction("audioOpen") Coroutine { uri: String -> withContext(Dispatchers.IO) { PyroHornsAudioFile.open(appCtx(), uri) } }
    audioOpenFn.runOnQueue(PyroHornsThreads.audio)
    val audioChunkFn = AsyncFunction("audioChunk") Coroutine { index: Int, modelPath: String, threads: Int ->
      withContext(Dispatchers.IO) {
        val samples = PyroHornsAudioFile.chunk(appCtx(), index)
        when {
          samples.isEmpty() -> ""
          PyroHornsAsr.handles(modelPath) -> PyroHornsAsr.transcribe(modelPath, samples, threads)
          else -> whisperNative.transcribe(whisperFor(modelPath), samples, threads, "", (ceil(samples.size / 16000.0 * 50).toInt() + 192).coerceIn(512, 1500), "es")
        }
      }
    }
    audioChunkFn.runOnQueue(PyroHornsThreads.audio)
    val audioCloseFn = AsyncFunction("audioClose") Coroutine { -> withContext(Dispatchers.IO) { PyroHornsAudioFile.close(appCtx()) } }
    audioCloseFn.runOnQueue(PyroHornsThreads.audio)
  }
  // Parte de `definition()`: el registro de todas las funciones está cerca del tope de 64 KB de Java por método.
  private fun ModuleDefinitionBuilder.defineParte2() {
    // PDF escaneados: texto por página y reconocimiento de la foto de una página.
    val pdfPageTextsFn = AsyncFunction("pdfPageTexts") Coroutine { uri: String ->
      withContext(Dispatchers.IO) { PyroHornsOcr.pageTexts(appCtx(), uri) }
    }
    pdfPageTextsFn.runOnQueue(PyroHornsThreads.ocr)
    val ocrPageFn = AsyncFunction("ocrPage") Coroutine { uri: String, index: Int, dataDir: String, language: String ->
      withContext(Dispatchers.IO) { PyroHornsOcr.recognize(appCtx(), uri, index, dataDir, language) }
    }
    ocrPageFn.runOnQueue(PyroHornsThreads.ocr)
    // P061: la página de una cita del cuaderno, como imagen.
    val pdfRenderPageFn = AsyncFunction("pdfRenderPage") Coroutine { uri: String, index: Int, out: String, maxSide: Int ->
      withContext(Dispatchers.IO) { PyroHornsOcr.renderPage(appCtx(), uri, index, out, maxSide) }
    }
    pdfRenderPageFn.runOnQueue(PyroHornsThreads.ocr)
    val ocrCloseFn = AsyncFunction("ocrClose") Coroutine { -> withContext(Dispatchers.IO) { PyroHornsOcr.close() } }
    ocrCloseFn.runOnQueue(PyroHornsThreads.ocr)
    val embedTextsFn = AsyncFunction("embedTexts") Coroutine { model: String, texts: List<String>, threads: Int ->
      withContext(Dispatchers.IO) {
        val flat = native.embed(model, texts.toTypedArray(), threads) ?: error("No se pudo usar el modelo de búsqueda.")
        val size = if (texts.isEmpty()) 0 else flat.size / texts.size
        List(texts.size) { i -> List(size) { j -> flat[i * size + j].toDouble() } }
      }
    }
    embedTextsFn.runOnQueue(PyroHornsThreads.model)
    val embedFreeFn = AsyncFunction("embedFree") Coroutine { -> withContext(Dispatchers.IO) { native.embedFree() } }
    embedFreeFn.runOnQueue(PyroHornsThreads.model)
    // S15: con algo por aprobar, los toques que llegan con otra app tapando la pantalla se ignoran.
    Function("filterObscuredTouches") { on: Boolean ->
      val view = appContext.currentActivity?.window?.decorView
      view?.post { view.filterTouchesWhenObscured = on }
      Unit
    }
    Function("orbStatus") { OrbStatus.text() }

    // Iconos de las barras del sistema oscuros en el tema claro (el ajuste de la librería no se aplicaba en el Huawei).
    Function("setLightBars") { light: Boolean ->
      val activity = appContext.currentActivity
      if (activity != null && Build.VERSION.SDK_INT >= 30) {
        activity.runOnUiThread {
          val mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
          activity.window.insetsController?.setSystemBarsAppearance(if (light) mask else 0, mask)
        }
      }
    }

    // P85: generar imágenes con stable-diffusion.cpp (biblioteca aparte; se carga y se libera en cada imagen).
    Function("imageGenAvailable") { PyroHornsImageNative.available }
    // Expo admite pocos parámetros en las funciones de corrutina: las opciones van juntas en un mapa.
    val imageGenerateFn = AsyncFunction("imageGenerate") Coroutine { model: String, prompt: String, o: Map<String, Any?> ->
      fun num(k: String, d: Double) = (o[k] as? Number)?.toDouble() ?: d
      withContext(Dispatchers.IO) {
        PyroHornsImageNative.render(
          model, prompt, (o["negative"] as? String) ?: "", num("width", 512.0).toInt(), num("height", 512.0).toInt(),
          num("steps", 20.0).toInt(), num("seed", 42.0).toLong(), num("cfg", 7.0).toFloat(), num("threads", 4.0).toInt(),
          (o["out"] as? String) ?: error("Falta la ruta de salida"),
          (o["method"] as? String) ?: "euler_a", (o["lora"] as? String) ?: "", (o["taesd"] as? String) ?: ""
        ) ?: ""
      }
    }
    imageGenerateFn.runOnQueue(PyroHornsThreads.work)
    Function("imageProgress") { if (PyroHornsImageNative.available) PyroHornsImageNative.progress().toList() else listOf(0, 0) }
    Function("imageCancel") { if (PyroHornsImageNative.available) PyroHornsImageNative.cancel() }

    // P85: lo generado vive en la carpeta privada de la app (la galería no la ve). Esto lo copia a Imágenes/PyroHorns.
    val saveImageToGalleryFn = AsyncFunction("saveImageToGallery") Coroutine { path: String ->
      withContext(Dispatchers.IO) { saveToGallery(appCtx(), File(path)) }
    }
    saveImageToGalleryFn.runOnQueue(PyroHornsThreads.files)
    // Compartir un archivo de un proyecto: se copia a la caché y sale por el proveedor de archivos de la app.
    val shareFileFn = AsyncFunction("shareFile") { path: String, mime: String ->
      val context = appCtx()
      val source = java.io.File(path)
      check(source.isFile) { "El archivo ya no está." }
      val folder = java.io.File(context.cacheDir, "compartir").apply { deleteRecursively(); mkdirs() }
      val copy = java.io.File(folder, source.name)
      source.copyTo(copy, overwrite = true)
      val uri = androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.FileSystemFileProvider", copy)
      val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      send.clipData = ClipData.newRawUri(source.name, uri)
      context.startActivity(
        Intent.createChooser(send, "Compartir archivo").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      )
    }
    shareFileFn.runOnQueue(PyroHornsThreads.files)
    Function("shareImage") { uri: String ->
      val image = Uri.parse(uri)
      val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, image)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      send.clipData = ClipData.newRawUri("imagen", image)
      appCtx().startActivity(
        Intent.createChooser(send, "Compartir imagen").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      )
    }

    // P118: videos y audios descargados (yt-dlp en Debian) a la galería, y abrirlos o compartirlos desde allí.
    val saveMediaToGalleryFn = AsyncFunction("saveMediaToGallery") Coroutine { path: String, mime: String, folder: String? ->
      withContext(Dispatchers.IO) { saveMediaToGallery(appCtx(), File(path), mime, folder ?: "") }
    }
    saveMediaToGalleryFn.runOnQueue(PyroHornsThreads.files)
    Function("openMedia") { uri: String, mime: String ->
      val view = Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(uri), mime)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        appCtx().startActivity(view)
      } catch (_: ActivityNotFoundException) {
        throw IllegalStateException("No hay ninguna app para abrir este archivo.")
      }
    }
    Function("shareMedia") { uri: String, mime: String ->
      val media = Uri.parse(uri)
      val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, media)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      send.clipData = ClipData.newRawUri("archivo", media)
      appCtx().startActivity(
        Intent.createChooser(send, "Compartir").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      )
    }
    // P118 (B1): las cookies que el navegador de la app tiene para una dirección (también las HttpOnly, que la página no ve),
    // para guardar la sesión cifrada y pasársela a yt-dlp. Y olvidarlas al cerrar la sesión.
    Function("webCookies") { url: String -> android.webkit.CookieManager.getInstance().getCookie(url) ?: "" }
    Function("forgetWebCookies") { url: String ->
      val manager = android.webkit.CookieManager.getInstance()
      val host = Uri.parse(url).host ?: ""
      val names = (manager.getCookie(url) ?: "").split(";").map { it.substringBefore('=').trim() }.filter { it.isNotEmpty() }
      // El dominio exacto y cada dominio padre («.www.ejemplo.com», «.ejemplo.com»): la cookie pudo guardarse en cualquiera.
      val labels = host.split('.').filter { it.isNotEmpty() }
      val domains = (0 until maxOf(labels.size - 1, 0)).map { "." + labels.drop(it).joinToString(".") }
      for (name in names) {
        manager.setCookie(url, "$name=; Max-Age=0; Path=/")
        for (domain in domains) manager.setCookie(url, "$name=; Max-Age=0; Path=/; Domain=$domain")
      }
      manager.flush()
      names.size
    }

    // P94: VPN propia (WireGuard). El túnel lo lleva PyroHornsVpnController en el proceso «:vpn».
    Function("vpnSaveConf") { text: String ->
      val error = PyroHornsVpnStore.validate(text)
      if (error == null) PyroHornsVpnStore.saveConf(appCtx(), text)
      error ?: ""
    }
    Function("vpnHasConf") { PyroHornsVpnStore.hasConf(appCtx()) }
    Function("vpnClear") {
      PyroHornsVpnController.stop(appCtx())
      PyroHornsVpnStore.clear(appCtx())
    }
    Function("vpnSetScope") { scope: String, apps: List<String> -> PyroHornsVpnStore.saveScope(appCtx(), scope, apps) }
    Function("vpnGetScope") {
      val (scope, apps) = PyroHornsVpnStore.loadScope(appCtx())
      org.json.JSONObject().put("scope", scope).put("apps", org.json.JSONArray(apps)).toString()
    }
    Function("vpnPrepared") { android.net.VpnService.prepare(appCtx()) == null }
    // Muestra el permiso de VPN de Android; al volver, la app mira `vpnPrepared`.
    Function("vpnRequestPermission") {
      val intent = android.net.VpnService.prepare(appCtx()) ?: return@Function true
      val activity = appContext.currentActivity ?: return@Function false
      activity.startActivityForResult(intent, 4294)
      false
    }
    Function("vpnStart") { PyroHornsVpnController.start(appCtx()) }
    Function("vpnStop") { PyroHornsVpnController.stop(appCtx()) }
    Function("vpnStatus") { PyroHornsVpnController.status(appCtx()) }
    // «Bloquear conexiones sin VPN» y «VPN siempre activa» son ajustes de Android (decisión 1-c): se abren para activarlos.
    Function("vpnOpenSystemSettings") {
      appCtx().startActivity(Intent(Settings.ACTION_VPN_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    // Apps con icono de inicio, para elegir cuáles no pasan por la VPN.
    Function("launchableApps") {
      val pm = appCtx().packageManager
      val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val out = org.json.JSONArray()
      pm.queryIntentActivities(main, 0).map { it.activityInfo.packageName to it.loadLabel(pm).toString() }.distinctBy { it.first }
        .sortedBy { it.second.lowercase() }.forEach { (pkg, label) -> out.put(org.json.JSONObject().put("pkg", pkg).put("label", label)) }
      out.toString()
    }

    // Control automático de la Autoprueba (P45).
    Function("a11yEnabled") { PyroHornsAccessibilityService.instance != null }
    Function("openAccessibilitySettings") {
      appCtx().startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // Descarga de modelos (P44).
    val downloadFileFn = AsyncFunction("downloadFile") Coroutine { url: String, dest: String ->
      withContext(Dispatchers.IO) {
        PyroHornsDownloader.download(url, dest) { done, total ->
          sendEvent("onDownload", bundleOf("path" to dest, "done" to done.toDouble(), "total" to total.toDouble()))
        }
      }
    }
    downloadFileFn.runOnQueue(PyroHornsThreads.work)
    Function("cancelDownload") { dest: String -> PyroHornsDownloader.cancel(dest) }

    View(PyroHornsOrbView::class) {
      Prop("state") { view: PyroHornsOrbView, state: String -> view.state = state }
      Prop("band") { view: PyroHornsOrbView, band: Boolean -> view.band = band }
    }

    OnCreate {
      val dir = diagnosticsDir()
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      publishShortcut(context)
      keepPreviousSession(dir)
      rotateSessionLog(dir, context)
      OrbStatus.sink = { appendDiag(it) }
      PyroHornsVoices.sink = { appendDiag(it) }
      startHeartbeat(context)
      // Los avisos de memoria de Android preceden a los cierres por memoria.
      context.applicationContext.registerComponentCallbacks(object : ComponentCallbacks2 {
        override fun onTrimMemory(level: Int) {
          appendDiag("memoria aviso nivel=$level ${memorySnapshot(context)}")
          // P47: con la memoria al límite se suelta la voz; se vuelve a cargar al leer.
          if (level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL) {
            PyroHornsVoices.release()
            PyroHornsAsr.release()
          }
        }
        override fun onLowMemory() {
          appendDiag("memoria baja ${memorySnapshot(context)}")
          PyroHornsVoices.release()
          PyroHornsAsr.release()
        }
        override fun onConfigurationChanged(newConfig: Configuration) {}
      })
      native.initBackend(File(dir, "session.log").path, context.applicationInfo.nativeLibraryDir)
    }

    // Rastros del motor y motivos de cierre que registra Android (sin conversaciones ni claves, S9).
    Function("diagnostics") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val dir = diagnosticsDir()
      fun read(name: String): String = File(dir, name).let { if (it.exists()) it.readText().takeLast(6000) else "" }
      JSONObject()
        .put("crashLog", read("crash-last.log"))
        .put("sessionLog", read("session.log"))
        .put("exits", exitInfos(context))
        .put("sdk", Build.VERSION.SDK_INT)
        .put("device", "${Build.MANUFACTURER} ${Build.MODEL}")
        .toString()
    }

    Function("appendDiag") { line: String -> appendDiag(line) }

    Function("appendDiagText") { line: String -> appendDiagText(appCtx(), line) }

    Function("clearDiagTexts") {
      textsFile(appCtx()).delete()
    }

    val fullDiagnosticsFn = AsyncFunction("fullDiagnostics") Coroutine { logcatLines: Int ->
      withContext(Dispatchers.IO) { fullDiagnostics(appCtx(), logcatLines) }
    }
    fullDiagnosticsFn.runOnQueue(PyroHornsThreads.work)

    // Para guardar el informe donde el usuario y su agente puedan leerlo (con «todos los archivos»).
    val writeTextFileFn = AsyncFunction("writeTextFile") { path: String, text: String ->
      val file = File(path)
      file.parentFile?.mkdirs()
      file.writeText(text)
    }
    writeTextFileFn.runOnQueue(PyroHornsThreads.files)

    Function("clearDiagnostics") {
      File(diagnosticsDir(), "crash-last.log").delete()
    }

    val isAvailableFn = AsyncFunction("isAvailable") { true }
    isAvailableFn.runOnQueue(PyroHornsThreads.work)

    // «Acceso a todos los archivos» (S3-A): permite abrir los GGUF directo desde /sdcard.
    Function("hasAllFilesAccess") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.R || Environment.isExternalStorageManager()
    }

    // Tamaño en bytes del archivo, o -1 si no existe o no se puede leer (ruta tal cual, sin pasar por URI).
    Function("fileSize") { path: String ->
      val file = File(path)
      if (file.isFile && file.canRead()) file.length() else -1L
    }

  }
  // Parte de `definition()`: el registro de todas las funciones está cerca del tope de 64 KB de Java por método.
  private fun ModuleDefinitionBuilder.defineParte3() {
    Function("requestAllFilesAccess") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val specific = Intent(
        Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
        Uri.parse("package:${context.packageName}")
      ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(specific)
      } catch (e: ActivityNotFoundException) {
        context.startActivity(
          Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }

    val requestCalendarPermissionFn = AsyncFunction("requestCalendarPermission") { promise: Promise ->
      val context = appCtx()
      val wanted = arrayOf(Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR)
      if (wanted.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *wanted)
      }
    }
    requestCalendarPermissionFn.runOnQueue(Queues.MAIN)

    // Ubicación aproximada (P55-B): solo al preguntar por dónde está el teléfono; permiso de «ubicación aproximada».
    val requestLocationPermissionFn = AsyncFunction("requestLocationPermission") { promise: Promise ->
      val context = appCtx()
      val wanted = arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION)
      if (context.checkSelfPermission(wanted[0]) == PackageManager.PERMISSION_GRANTED) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *wanted)
      }
    }
    requestLocationPermissionFn.runOnQueue(Queues.MAIN)

    // La última posición conocida del teléfono, redondeada a ~1 km; no se guarda ni sale del teléfono. JSON o "".
    // Consulta rápida de la última posición guardada por el sistema: no hace falta un hilo aparte.
    val coarsePlaceFn = AsyncFunction("coarsePlace") { coarsePlace(appCtx()) }
    coarsePlaceFn.runOnQueue(PyroHornsThreads.work)

    // Las localidades más cercanas a un punto (P55-E). Primero la más cercana, luego las siguientes.
    val nearestPlacesFn = AsyncFunction("nearestPlaces") { lat: Double, lon: Double, count: Int ->
      nearestPlaces(lat, lon, count)
    }
    nearestPlacesFn.runOnQueue(PyroHornsThreads.work)

    // P073: permiso de ubicación de medios, para leer el GPS del archivo original de una foto.
    val requestMediaLocationPermissionFn = AsyncFunction("requestMediaLocationPermission") { promise: Promise ->
      val context = appCtx()
      // Android 13+: sin READ_MEDIA_IMAGES, «ubicación de medios» no sirve y el GPS del original sale redactado (P116).
      val wanted = if (Build.VERSION.SDK_INT >= 33)
        arrayOf(Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.ACCESS_MEDIA_LOCATION)
      else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION)
      if (wanted.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *wanted)
      }
    }
    requestMediaLocationPermissionFn.runOnQueue(Queues.MAIN)

    // P073: el GPS del archivo original de una foto (el selector borra la ubicación de la copia). JSON {lat, lon, date} o "".
    val photoGpsFn = AsyncFunction("photoGps") { fileName: String, uri: String ->
      photoGps(fileName, uri)
    }
    photoGpsFn.runOnQueue(PyroHornsThreads.work)

    val requestContactsPermissionFn = AsyncFunction("requestContactsPermission") { promise: Promise ->
      val context = appCtx()
      val wanted = arrayOf(Manifest.permission.READ_CONTACTS)
      if (context.checkSelfPermission(wanted[0]) == PackageManager.PERMISSION_GRANTED) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *wanted)
      }
    }
    requestContactsPermissionFn.runOnQueue(Queues.MAIN)

    // Toda la agenda: id, nombre, favorito y si tiene teléfono, para buscar por una parte del nombre (P37-6).
    val contactIndexFn = AsyncFunction("contactIndex") {
      val context = appCtx()
      check(context.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) {
        "Sin permiso de contactos."
      }
      val out = JSONArray()
      context.contentResolver.query(
        ContactsContract.Contacts.CONTENT_URI,
        arrayOf(
          ContactsContract.Contacts._ID,
          ContactsContract.Contacts.DISPLAY_NAME_PRIMARY,
          ContactsContract.Contacts.STARRED,
          ContactsContract.Contacts.HAS_PHONE_NUMBER
        ),
        null,
        null,
        null
      )?.use { cursor ->
        while (cursor.moveToNext()) {
          val name = cursor.getString(1)?.trim().orEmpty()
          if (name.isEmpty()) continue
          out.put(
            JSONObject().put("id", cursor.getString(0)).put("name", name)
              .put("starred", cursor.getInt(2) == 1).put("phone", cursor.getInt(3) > 0)
          )
        }
      }
      out.toString()
    }
    contactIndexFn.runOnQueue(PyroHornsThreads.contacts)

    // Teléfonos y correos de los contactos elegidos, en el orden pedido (JSON).
    val contactDetailsFn = AsyncFunction("contactDetails") { ids: List<String> ->
      val context = appCtx()
      check(context.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) {
        "Sin permiso de contactos."
      }
      fun values(uri: Uri, column: String, idColumn: String, id: String): JSONArray {
        val list = JSONArray()
        context.contentResolver.query(uri, arrayOf(column), "$idColumn = ?", arrayOf(id), null)?.use { c ->
          while (c.moveToNext()) list.put(c.getString(0))
        }
        return list
      }
      val out = JSONArray()
      for (id in ids.take(10)) {
        var name = ""
        context.contentResolver.query(
          ContactsContract.Contacts.CONTENT_URI,
          arrayOf(ContactsContract.Contacts.DISPLAY_NAME_PRIMARY),
          "${ContactsContract.Contacts._ID} = ?",
          arrayOf(id),
          null
        )?.use { c -> if (c.moveToFirst()) name = c.getString(0)?.trim().orEmpty() }
        if (name.isEmpty()) continue
        out.put(
          JSONObject()
            .put("name", name)
            .put("phones", values(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.CONTACT_ID, id))
            .put("emails", values(ContactsContract.CommonDataKinds.Email.CONTENT_URI, ContactsContract.CommonDataKinds.Email.ADDRESS, ContactsContract.CommonDataKinds.Email.CONTACT_ID, id))
        )
      }
      out.toString()
    }
    contactDetailsFn.runOnQueue(PyroHornsThreads.contacts)

    // Abre el marcador con el número; no llama: el usuario pulsa llamar.
    val dialNumberFn = AsyncFunction("dialNumber") { number: String ->
      appCtx().startActivity(
        Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
    dialNumberFn.runOnQueue(PyroHornsThreads.contacts)

    // Abre el chat de WhatsApp con el número; el usuario envía el mensaje.
    val openWhatsAppFn = AsyncFunction("openWhatsApp") { number: String ->
      val digits = number.filter { it.isDigit() }
      check(digits.isNotEmpty()) { "El número no tiene dígitos." }
      try {
        appCtx().startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$digits")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (e: ActivityNotFoundException) {
        throw IllegalStateException("No hay WhatsApp ni navegador para abrir el chat.", e)
      }
    }
    openWhatsAppFn.runOnQueue(PyroHornsThreads.contacts)

    val requestMicrophonePermissionFn = AsyncFunction("requestMicrophonePermission") { promise: Promise ->
      val context = appCtx()
      val wanted = Manifest.permission.RECORD_AUDIO
      if (context.checkSelfPermission(wanted) == PackageManager.PERMISSION_GRANTED) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, wanted)
      }
    }
    requestMicrophonePermissionFn.runOnQueue(Queues.MAIN)

    // Escucha y devuelve lo dicho en español. Se resuelve cuando termina la escucha (silencio, parar o tiempo máximo).
    // `prompt` es el vocabulario que se enseña a whisper (órdenes y nombres de contactos).
    // El mismo audio del último dictado con whisper (los nombres de contactos, P48); se suelta al usarlo.
    val transcribeLastFn = AsyncFunction("transcribeLast") Coroutine { modelPath: String, threads: Int, prompt: String ->
      withContext(Dispatchers.IO) {
        val samples = lastSpeech
        lastSpeech = null
        if (samples == null) {
          ""
        } else {
          val started = System.nanoTime()
          val audioCtx = (ceil(samples.size / 16000.0 * 50).toInt() + 192).coerceIn(512, 1500)
          val text = whisperNative.transcribe(whisperFor(modelPath), samples, threads, prompt, audioCtx, "es")
          appendDiag("voz repaso_nombres ms=${(System.nanoTime() - started) / 1_000_000} caracteres=${text.length}")
          text
        }
      }
    }
    transcribeLastFn.runOnQueue(PyroHornsThreads.voice)

    val listenOnceFn = AsyncFunction("listenOnce") Coroutine { modelPath: String, threads: Int, maxSeconds: Double, silenceSeconds: Double, prompt: String, language: String ->
      withContext(Dispatchers.IO) {
        speechLanguage = language.ifBlank { "es" }
        try {
          listenAndTranscribe(modelPath, threads, maxSeconds, silenceSeconds, prompt) { rms, ended ->
            // De 0 a 1; la raíz hace visible también la voz baja.
            val level = sqrt(rms / 0.2).coerceAtMost(1.0)
            OrbMic.level = level.toFloat()
            sendEvent("onVoiceLevel", bundleOf("level" to level, "ended" to ended))
          }
        } finally {
          speechLanguage = "es"
        }
      }
    }
    listenOnceFn.runOnQueue(PyroHornsThreads.voice)

    // Nombres de los favoritos (pista para la voz). Lista vacía sin permiso de contactos.
    val contactNamesFn = AsyncFunction("contactNames") { limit: Int ->
      val context = appCtx()
      val names = mutableListOf<String>()
      if (context.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) {
        context.contentResolver.query(
          ContactsContract.Contacts.CONTENT_URI,
          arrayOf(ContactsContract.Contacts.DISPLAY_NAME_PRIMARY),
          // Como pista para la voz, solo los favoritos (P37-3); al llamar se busca en toda la agenda.
          "${ContactsContract.Contacts.HAS_PHONE_NUMBER} = 1 AND ${ContactsContract.Contacts.STARRED} = 1",
          null,
          "${ContactsContract.Contacts.DISPLAY_NAME_PRIMARY} ASC"
        )?.use { cursor ->
          while (cursor.moveToNext() && names.size < limit) {
            val name = cursor.getString(0)?.trim().orEmpty()
            if (name.isNotEmpty() && name !in names) names.add(name)
          }
        }
      }
      names
    }
    contactNamesFn.runOnQueue(PyroHornsThreads.contacts)

    // Abre la app Calendario en el día indicado (solo lectura: no crea nada).
    val openCalendarAtFn = AsyncFunction("openCalendarAt") { millis: Double ->
      val uri = CalendarContract.CONTENT_URI.buildUpon().appendPath("time").appendPath(millis.toLong().toString()).build()
      try {
        appCtx().startActivity(Intent(Intent.ACTION_VIEW).setData(uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (e: ActivityNotFoundException) {
        throw IllegalStateException("Este teléfono no tiene una app de calendario.", e)
      }
    }
    openCalendarAtFn.runOnQueue(PyroHornsThreads.calendar)

    // Síncrona: solo levanta una marca y no espera turno en la cola de funciones del módulo.
    val voiceSelfTestFn = AsyncFunction("voiceSelfTest") Coroutine { phrase: String, modelPaths: List<String>, threads: Int, prompt: String ->
      withContext(Dispatchers.IO) { voiceSelfTest(phrase, modelPaths, threads, prompt) }
    }
    voiceSelfTestFn.runOnQueue(PyroHornsThreads.voice)

    val ttsReportFn = AsyncFunction("ttsReport") Coroutine { phrase: String ->
      withContext(Dispatchers.IO) { ttsReport(phrase) }
    }
    ttsReportFn.runOnQueue(PyroHornsThreads.voice)

    // Cuántos calendarios hay y cuántos admiten escritura, sin escribir nada.
    val calendarSummaryFn = AsyncFunction("calendarSummary") {
      val context = appCtx()
      check(context.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED) {
        "Sin permiso de calendario."
      }
      var total = 0
      var writable = 0
      var visible = 0
      context.contentResolver.query(
        CalendarContract.Calendars.CONTENT_URI,
        arrayOf(CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, CalendarContract.Calendars.VISIBLE),
        null,
        null,
        null
      )?.use { cursor ->
        while (cursor.moveToNext()) {
          total++
          if (cursor.getInt(0) >= CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR) {
            writable++
            if (cursor.getInt(1) == 1) visible++
          }
        }
      }
      JSONObject().put("total", total).put("writable", writable).put("visible", visible).toString()
    }
    calendarSummaryFn.runOnQueue(PyroHornsThreads.calendar)

    // P52: eventos de los calendarios visibles entre dos instantes (JSON), para «¿qué tengo mañana?». Solo lectura.
    val listEventsFn = AsyncFunction("listEvents") { startMs: Double, endMs: Double ->
      val context = appCtx()
      check(context.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED) {
        "Sin permiso de calendario."
      }
      // Un día de margen: los eventos de todo el día vienen en hora UTC; la app filtra después.
      val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
        ContentUris.appendId(it, startMs.toLong() - 86_400_000)
        ContentUris.appendId(it, endMs.toLong() + 86_400_000)
      }.build()
      val events = JSONArray()
      context.contentResolver.query(
        uri,
        arrayOf(
          CalendarContract.Instances.TITLE,
          CalendarContract.Instances.BEGIN,
          CalendarContract.Instances.END,
          CalendarContract.Instances.ALL_DAY
        ),
        "${CalendarContract.Instances.VISIBLE} = 1",
        null,
        "${CalendarContract.Instances.BEGIN} ASC"
      )?.use { cursor ->
        while (cursor.moveToNext() && events.length() < 200) {
          events.put(
            JSONObject()
              .put("title", cursor.getString(0) ?: "")
              .put("start", cursor.getLong(1))
              .put("end", cursor.getLong(2))
              .put("allDay", cursor.getInt(3) == 1)
          )
        }
      }
      events.toString()
    }
    listEventsFn.runOnQueue(PyroHornsThreads.calendar)

    // Texto de un archivo, o vacío si no está (el guion de la Autoprueba).
  }
  // Parte de `definition()`: el registro de todas las funciones está cerca del tope de 64 KB de Java por método.
  private fun ModuleDefinitionBuilder.defineParte4() {
    val readTextFileFn = AsyncFunction("readTextFile") { path: String ->
      val file = File(path)
      if (file.isFile && file.canRead()) file.readText().take(20000) else ""
    }
    readTextFileFn.runOnQueue(PyroHornsThreads.files)

    val recordSampleFn = AsyncFunction("recordSample") Coroutine { path: String ->
      withContext(Dispatchers.IO) { recordSample(path) }
    }
    recordSampleFn.runOnQueue(PyroHornsThreads.voice)

    Function("stopListening") {
      stopListening.set(true)
    }

    // Corta y no transcribe: lo grabado ya no interesa (P37-5).
    Function("discardListening") {
      discardListening.set(true)
      stopListening.set(true)
    }

    val fileSha256Fn = AsyncFunction("fileSha256") Coroutine { path: String ->
      withContext(Dispatchers.IO) { sha256Of(path) }
    }
    fileSha256Fn.runOnQueue(PyroHornsThreads.files)

    // Guarda el evento y lo vuelve a leer: devuelve (JSON) su id, el calendario donde quedó y si ese calendario está visible.
    val addEventFn = AsyncFunction("addEvent") { title: String, startMs: Double, endMs: Double ->
      val context = appCtx()
      val calendar = pickCalendar(context)
      val event = ContentValues().apply {
        put(CalendarContract.Events.CALENDAR_ID, calendar.id)
        put(CalendarContract.Events.TITLE, title)
        put(CalendarContract.Events.DTSTART, startMs.toLong())
        put(CalendarContract.Events.DTEND, endMs.toLong())
        put(CalendarContract.Events.EVENT_TIMEZONE, java.util.TimeZone.getDefault().id)
      }
      val uri = context.contentResolver.insert(CalendarContract.Events.CONTENT_URI, event)
      val id = ContentUris.parseId(checkNotNull(uri) { "El calendario no aceptó el evento." })
      val stored = context.contentResolver.query(
        ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, id),
        arrayOf(CalendarContract.Events._ID),
        null,
        null,
        null
      )?.use { it.moveToFirst() } ?: false
      check(stored) { "El calendario no guardó el evento." }
      val reminder = ContentValues().apply {
        put(CalendarContract.Reminders.EVENT_ID, id)
        put(CalendarContract.Reminders.MINUTES, 10)
        put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT)
      }
      context.contentResolver.insert(CalendarContract.Reminders.CONTENT_URI, reminder)
      JSONObject()
        .put("id", id.toString())
        .put("calendar", calendar.name)
        .put("visible", calendar.visible)
        .toString()
    }
    addEventFn.runOnQueue(PyroHornsThreads.calendar)

    val deleteEventFn = AsyncFunction("deleteEvent") { id: String ->
      val uri = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, id.toLong())
      appCtx().contentResolver.delete(uri, null, null) > 0
    }
    deleteEventFn.runOnQueue(PyroHornsThreads.calendar)

    // Crea la alarma directamente (2026-12-01: sin tocar nada). El Reloj no muestra pantalla; la app ya anunció la hora.
    // El Reloj de Huawei ignora SKIP_UI y abre su editor: con el control por accesibilidad encendido se pulsa su ✓.
    // Devuelve «guardada», «apagado» (sin control), «sin_editor», «sin_boton» o «no_cerro».
    val setAlarmFn = AsyncFunction("setAlarm") Coroutine { hour: Int, minute: Int, label: String ->
      val intent = Intent(AlarmClock.ACTION_SET_ALARM)
        .putExtra(AlarmClock.EXTRA_HOUR, hour)
        .putExtra(AlarmClock.EXTRA_MINUTES, minute)
        .putExtra(AlarmClock.EXTRA_MESSAGE, label)
        .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
      val service = PyroHornsAccessibilityService.instance
      if (service == null) {
        openClock(intent)
        "apagado"
      } else {
        service.confirmAlarm { openClock(intent) }
      }
    }
    setAlarmFn.runOnQueue(PyroHornsThreads.alarm)

    // Abre la lista de alarmas sin crear ninguna (Autoprueba).
    val showAlarmsFn = AsyncFunction("showAlarms") {
      openClock(Intent(AlarmClock.ACTION_SHOW_ALARMS))
    }
    showAlarmsFn.runOnQueue(PyroHornsThreads.alarm)

    val setTimerFn = AsyncFunction("setTimer") { seconds: Int, label: String ->
      openClock(
        Intent(AlarmClock.ACTION_SET_TIMER)
          .putExtra(AlarmClock.EXTRA_LENGTH, seconds)
          .putExtra(AlarmClock.EXTRA_MESSAGE, label)
          .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
      )
    }
    setTimerFn.runOnQueue(PyroHornsThreads.alarm)

    val loadModelFn = AsyncFunction("loadModel") Coroutine { path: String, contextTokens: Int, threads: Int, useMmap: Boolean ->
      withContext(Dispatchers.IO) { native.loadModel(path, contextTokens, threads, useMmap) }
    }
    loadModelFn.runOnQueue(PyroHornsThreads.model)

    val generateFn = AsyncFunction("generate") Coroutine { handle: Long, roles: List<String>, contents: List<String>, threads: Int, noThink: Boolean ->
      withContext(Dispatchers.IO) {
        native.generate(handle, roles.toTypedArray(), contents.toTypedArray(), threads, noThink, object : LlamaEventSink {
          override fun emit(type: String, text: String, usage: String) {
            sendEvent("onEvent", bundleOf(
              "handle" to handle,
              "type" to type,
              "text" to text,
              "usage" to usage
            ))
          }
        })
      }
    }
    generateFn.runOnQueue(PyroHornsThreads.model)

    val warmFn = AsyncFunction("warm") Coroutine { handle: Long, roles: List<String>, contents: List<String>, threads: Int ->
      withContext(Dispatchers.IO) { native.warm(handle, roles.toTypedArray(), contents.toTypedArray(), threads) }
    }
    warmFn.runOnQueue(PyroHornsThreads.model)

    val completeFn = AsyncFunction("complete") Coroutine { handle: Long, roles: List<String>, contents: List<String>, threads: Int, noThink: Boolean, maxTokens: Int, singleLine: Boolean ->
      withContext(Dispatchers.IO) {
        native.complete(handle, roles.toTypedArray(), contents.toTypedArray(), threads, noThink, maxTokens, singleLine)
      }
    }
    completeFn.runOnQueue(PyroHornsThreads.model)

    // Prueba de rendimiento (P13): devuelve JSON con los tiempos de prefill y generación.
    val benchFn = AsyncFunction("bench") Coroutine { handle: Long, nPrompt: Int, nGen: Int, threads: Int ->
      withContext(Dispatchers.IO) { native.bench(handle, nPrompt, nGen, threads) }
    }
    benchFn.runOnQueue(PyroHornsThreads.model)

    // Estado del equipo (P13): batería, temperatura de la batería, estado térmico de Android y ahorro de energía.
    // Todo sin permisos: la batería llega por el broadcast fijo ACTION_BATTERY_CHANGED.
    // Fabricante, modelo y versión de Android: el modelo del teléfono sabe con qué equipo trabaja (sin datos del usuario).
    Function("deviceModel") {
      "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE}"
    }

    Function("deviceStatus") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
      val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
      val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
      val pct = if (level >= 0 && scale > 0) level * 100 / scale else -1
      // Android da la temperatura de la batería en décimas de grado. No es la del procesador, que suele ir por delante.
      val tenthsC = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) ?: -1
      val status = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
      val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      // Estado térmico que usa Android para limitar la CPU: 0 normal … 6 apagado (desde Android 10).
      val thermal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) power.currentThermalStatus else -1
      JSONObject()
        .put("batteryPct", pct)
        .put("batteryTempC", if (tenthsC >= 0) tenthsC / 10.0 else -1.0)
        .put(
          "charging",
          status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
        )
        .put("thermal", thermal)
        .put("sensors", thermalSensors())
        .put("powerSave", power.isPowerSaveMode)
        .toString()
    }

    // Memoria del proceso (RSS y pico) y del sistema, leída de /proc (sin permisos).
    Function("memoryInfo") {
      fun readKb(file: String, key: String): Long = try {
        File(file).useLines { lines ->
          lines.firstOrNull { it.startsWith(key) }?.let { Regex("(\\d+)").find(it)?.value?.toLong() } ?: -1L
        }
      } catch (e: Exception) {
        -1L
      }
      JSONObject()
        .put("rssKb", readKb("/proc/self/status", "VmRSS:"))
        .put("hwmKb", readKb("/proc/self/status", "VmHWM:"))
        .put("availKb", readKb("/proc/meminfo", "MemAvailable:"))
        .put("totalKb", readKb("/proc/meminfo", "MemTotal:"))
        .toString()
    }

    // Reinicia el pico de RAM (VmHWM) para medirlo por prueba; devuelve false si el sistema no lo permite.
    Function("resetPeakMemory") {
      try {
        FileOutputStream("/proc/self/clear_refs").use { it.write("5".toByteArray()) }
        true
      } catch (e: Exception) {
        false
      }
    }

    // Instrucciones y frecuencias de la CPU, para interpretar las medidas (sin permisos).
    Function("cpuInfo") {
      val features = try {
        File("/proc/cpuinfo").useLines { lines ->
          lines.firstOrNull { it.startsWith("Features") }?.substringAfter(":")?.trim() ?: ""
        }
      } catch (e: Exception) {
        ""
      }
      val freqs = JSONArray()
      for (i in 0 until Runtime.getRuntime().availableProcessors()) {
        val khz = try {
          File("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_max_freq").readText().trim().toLong()
        } catch (e: Exception) {
          -1L
        }
        freqs.put(khz)
      }
      JSONObject().put("features", features).put("maxKhz", freqs).toString()
    }

    // Evita que la pantalla se apague durante una prueba larga.
    Function("keepScreenOn") { on: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread {
        if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }

    val cancelFn = AsyncFunction("cancel") Coroutine { handle: Long ->
      withContext(Dispatchers.IO) { native.cancel(handle) }
    }
    cancelFn.runOnQueue(PyroHornsThreads.modelControl)

    val describeImageFn = AsyncFunction("describeImage") Coroutine { handle: Long, mmproj: String, image: String, prompt: String, threads: Int, maxTokens: Int ->
      withContext(Dispatchers.IO) {
        // P77: la foto del móvil (4000 px) tardaba 3-4 minutos en el codificador de imagen. Se reduce a 896 px de lado, se
        // endereza según su EXIF y se guarda en JPEG: así también se leen WebP y HEIC, que el motor no abre.
        val small = runCatching { visionCopy(image) }.getOrNull()
        try {
          native.describeImage(handle, mmproj, small?.absolutePath ?: image, prompt, threads, maxTokens)
        } finally {
          small?.delete()
        }
      }
    }
    describeImageFn.runOnQueue(PyroHornsThreads.model)

    val unloadVisionFn = AsyncFunction("unloadVision") Coroutine { handle: Long ->
      withContext(Dispatchers.IO) { native.unloadVision(handle) }
    }
    unloadVisionFn.runOnQueue(PyroHornsThreads.model)

    val unloadModelFn = AsyncFunction("unloadModel") Coroutine { handle: Long ->
      withContext(Dispatchers.IO) { native.unloadModel(handle) }
    }
    unloadModelFn.runOnQueue(PyroHornsThreads.model)

    // Selector de archivos con chooser del sistema: muestra todos los gestores de archivos instalados.
    // A diferencia de expo-document-picker (ACTION_OPEN_DOCUMENT), ACTION_GET_CONTENT permite elegir app.
    OnActivityResult { _, payload ->
      val pick = pendingPick ?: return@OnActivityResult
      if (payload.requestCode != PICK_FILE_REQUEST) return@OnActivityResult
      pendingPick = null
      if (payload.resultCode != android.app.Activity.RESULT_OK) {
        pick.resolve(null)
        return@OnActivityResult
      }
      val data = payload.data
      val results = JSONArray()
      val uris = mutableListOf<Uri>()
      val clip = data?.clipData
      if (clip != null) {
        for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri)
      } else {
        data?.data?.let { uris.add(it) }
      }
      val resolver = appCtx().contentResolver
      for (uri in uris) {
        val item = JSONObject().put("uri", uri.toString())
        resolver.query(uri, null, null, null, null)?.use { cursor ->
          val nameIdx = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
          val sizeIdx = cursor.getColumnIndex(android.provider.OpenableColumns.SIZE)
          if (cursor.moveToFirst()) {
            if (nameIdx >= 0) item.put("name", cursor.getString(nameIdx) ?: "archivo")
            if (sizeIdx >= 0) item.put("size", cursor.getLong(sizeIdx))
          }
        }
        resolver.getType(uri)?.let { item.put("mimeType", it) }
        results.put(item)
      }
      pick.resolve(results.toString())
    }

    val pickFileChooserFn = AsyncFunction("pickFileChooser") { type: String, multiple: Boolean, promise: Promise ->
      pendingPick?.resolve(null) // cancela selector anterior si lo hubiera
      pendingPick = promise
      val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
        this.type = type.ifEmpty { "*/*" }
        addCategory(Intent.CATEGORY_OPENABLE)
        if (multiple) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
      }
      val chooser = Intent.createChooser(intent, "Elegir archivo")
      val activity = appContext.currentActivity
      if (activity == null) { pendingPick = null; promise.resolve(null) }
      else activity.startActivityForResult(chooser, PICK_FILE_REQUEST)
    }
    pickFileChooserFn.runOnQueue(Queues.MAIN)
  }
}
