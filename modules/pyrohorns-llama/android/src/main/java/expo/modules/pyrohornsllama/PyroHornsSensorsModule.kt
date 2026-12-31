package expo.modules.pyrohornsllama

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.HandlerThread
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Locale
import kotlin.math.log10
import kotlin.math.sqrt

/** Sensores ambientales usados por Explorar → Medición (P075, etapa 2). */
class PyroHornsSensorsModule : Module(), SensorEventListener {
  private val lock = Any()
  private var sensorManager: SensorManager? = null
  private var lightSensor: Sensor? = null
  private var sensorThread: HandlerThread? = null
  private var sensorHandler: Handler? = null
  @Volatile private var recording = false
  private var audioRecord: AudioRecord? = null
  private var audioThread: Thread? = null

  override fun definition() = ModuleDefinition {
    Name("PyroHornsSensors")
    Events("onSensorReading")

    val startLuxFn = AsyncFunction("startLux") { startLux() }
    startLuxFn.runOnQueue(PyroHornsThreads.sensors)
    val stopLuxFn = AsyncFunction("stopLux") { stopLux() }
    stopLuxFn.runOnQueue(PyroHornsThreads.sensors)
    val startSoundFn = AsyncFunction("startSound") { startSound() }
    startSoundFn.runOnQueue(PyroHornsThreads.sensors)
    val stopSoundFn = AsyncFunction("stopSound") { stopSound() }
    stopSoundFn.runOnQueue(PyroHornsThreads.sensors)

    OnDestroy {
      stopSound()
      stopLux()
    }
  }

  private fun context(): Context =
    appContext.reactContext ?: throw IllegalStateException("PyroHorns ya no está disponible.")

  private fun startLux(): Boolean = synchronized(lock) {
    if (sensorThread?.isAlive == true && lightSensor != null) return@synchronized true
    val manager = context().getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return@synchronized false
    val sensor = manager.getDefaultSensor(Sensor.TYPE_LIGHT) ?: return@synchronized false
    val thread = HandlerThread("PyroHornsLightSensor").apply { start() }
    sensorManager = manager
    lightSensor = sensor
    sensorThread = thread
    sensorHandler = Handler(thread.looper)
    if (!manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, sensorHandler)) {
      sensorManager = null
      lightSensor = null
      sensorHandler = null
      sensorThread = null
      thread.quitSafely()
      return@synchronized false
    }
    true
  }

  private fun stopLux() = synchronized(lock) {
    sensorManager?.let { manager -> runCatching { manager.unregisterListener(this) } }
    sensorThread?.quitSafely()
    sensorManager = null
    lightSensor = null
    sensorHandler = null
    sensorThread = null
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (event.sensor.type != Sensor.TYPE_LIGHT || event.values.isEmpty()) return
    sendEvent(
      "onSensorReading",
      mapOf("type" to "lux", "value" to event.values[0].toDouble(), "at" to System.currentTimeMillis()),
    )
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  private fun startSound(): Boolean = synchronized(lock) {
    if (recording) return@synchronized true
    val ctx = context()
    check(ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
      "Se necesita permiso de micrófono para medir el nivel de sonido."
    }

    val rate = 16_000
    val minBuffer = AudioRecord.getMinBufferSize(
      rate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
    )
    check(minBuffer > 0) { "Este teléfono no permite iniciar el sonómetro." }
    val bufferBytes = maxOf(minBuffer, rate / 5 * 2)
    val recorder = AudioRecord(
      MediaRecorder.AudioSource.MIC,
      rate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
      bufferBytes,
    )
    check(recorder.state == AudioRecord.STATE_INITIALIZED) {
      recorder.release()
      "No se pudo iniciar el micrófono para medir el sonido."
    }
    try {
      recorder.startRecording()
    } catch (e: Exception) {
      recorder.release()
      throw IllegalStateException("No se pudo iniciar el micrófono para medir el sonido.", e)
    }
    recording = true
    audioRecord = recorder
    val samples = ShortArray(rate / 10)
    audioThread = Thread({
      while (recording) {
        val count = try {
          recorder.read(samples, 0, samples.size)
        } catch (_: Exception) {
          break
        }
        if (count <= 0) continue
        var squares = 0.0
        for (i in 0 until count) {
          val sample = samples[i].toDouble()
          squares += sample * sample
        }
        val rms = sqrt(squares / count)
        // dBFS is relative to the digital full-scale signal. The built-in mic is not calibrated for dB SPL.
        val dbfs = if (rms <= 0.0) -120.0 else (20.0 * log10(rms / 32768.0)).coerceAtLeast(-120.0)
        sendEvent(
          "onSensorReading",
          mapOf("type" to "sound", "value" to String.format(Locale.US, "%.2f", dbfs).toDouble(), "at" to System.currentTimeMillis()),
        )
      }
    }, "PyroHornsSoundMeter").apply {
      isDaemon = true
      start()
    }
    true
  }

  private fun stopSound() {
    val (recorder, thread) = synchronized(lock) {
      recording = false
      val oldRecorder = audioRecord
      val oldThread = audioThread
      audioRecord = null
      audioThread = null
      oldRecorder to oldThread
    }
    if (recorder != null) {
      runCatching { recorder.stop() }
      runCatching { recorder.release() }
    }
    if (thread != null && thread !== Thread.currentThread()) runCatching { thread.join(500) }
  }
}
