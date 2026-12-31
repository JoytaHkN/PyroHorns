package expo.modules.pyrohornsllama

import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher

/**
 * Expo atiende todas las AsyncFunction en un único hilo (`expo.modules.AsyncFunctionQueue`) salvo que se les dé otro con
 * `runOnQueue`. Por eso una copia de archivo, una consulta a la agenda o un comando largo podía hacer esperar a todo lo demás,
 * incluido recoger lo que comparte otra app.
 *
 * Cada familia tiene aquí su hilo o su cola con nombre:
 * - Las que comparten estado o deben ir en orden usan un hilo único (como Linux, que conserva el suyo en PyroHornsTerminal).
 * - Las independientes comparten un pool acotado, así cada llamada simultánea tiene el suyo sin crear hilos sin límite.
 * - Los diálogos de permisos y el selector de archivos siguen en `Queues.MAIN`.
 */
object PyroHornsThreads {
  private fun thread(name: String, runnable: Runnable): Thread =
    Thread(runnable, name).apply { isDaemon = true }

  /** Cola de un solo hilo: las llamadas de una misma familia siguen una tras otra, como antes. */
  private fun serial(name: String): CoroutineScope {
    val executor = Executors.newSingleThreadExecutor { thread(name, it) }
    return CoroutineScope(SupervisorJob() + executor.asCoroutineDispatcher())
  }

  /**
   * Pool con tope: hasta `max` llamadas simultáneas, cada una en su hilo; el resto espera en la cola del pool.
   * Base = tope a propósito: con una cola sin límite, Java solo crea hilos por encima de la base cuando la cola se llena (nunca),
   * así que con base 2 el pool se quedaba en 2 hilos y dos trabajos largos hacían esperar a todos. Los hilos ociosos se cierran
   * a los 60 s (`allowCoreThreadTimeOut`).
   */
  private fun pool(name: String, max: Int): CoroutineScope {
    val next = AtomicInteger()
    val executor = ThreadPoolExecutor(
      max,
      max,
      60L,
      TimeUnit.SECONDS,
      LinkedBlockingQueue(),
      { thread("$name-${next.incrementAndGet()}", it) },
    ).apply { allowCoreThreadTimeOut(true) }
    return CoroutineScope(SupervisorJob() + executor.asCoroutineDispatcher())
  }

  /** Lo que llega de fuera (enlaces compartidos, notificaciones): no debe esperar a nada largo. */
  val intake = serial("PyroHorns.intake")
  val sms = serial("PyroHorns.sms")
  val calendar = serial("PyroHorns.calendar")
  /** Poner una alarma espera hasta 8 s a que el Reloj confirme: va aparte del calendario. */
  val alarm = serial("PyroHorns.alarm")
  val contacts = serial("PyroHorns.contacts")
  /** Copiar un archivo para compartirlo o leer/escribir texto: I/O de disco aparte de la agenda. */
  val files = serial("PyroHorns.files")
  val voice = serial("PyroHorns.voice")
  /** Estado compartido del decodificador de audio, del OCR y del motor GGUF: un hilo por familia. */
  val audio = serial("PyroHorns.audio")
  val ocr = serial("PyroHorns.ocr")
  /** Lectura y parada ordenadas de los sensores de Medición. */
  val sensors = serial("PyroHorns.sensors")
  val model = serial("PyroHorns.model")
  /** Cancelar una generación no puede esperar detrás de la generación que se quiere interrumpir. */
  val modelControl = serial("PyroHorns.modelControl")
  /** Generación de imágenes, descargas, IMAP, Chromecast, escáner, diagnóstico…: trabajo independiente. */
  val work = pool("PyroHorns.work", 8)
  /**
   * Órdenes sueltas en Debian (`linuxRun`): comprobar una cuenta, leer un video, una herramienta de un agente, la actualización de
   * Finanzas (hasta 15 min)… Cada una es un proceso aparte; en un solo hilo, la de Finanzas hacía esperar a todas las demás.
   */
  val linuxRun = pool("PyroHorns.linuxRun", 4)
}
