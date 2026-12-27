package expo.modules.pyrohornsllama

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log

/**
 * P108: lo que está en marcha ahora (trabajos del aviso que manda JavaScript, terminal abierta…). Mientras haya algo, el servicio
 * en primer plano mantiene viva la app con el teléfono bloqueado y el cierre por inactividad no actúa. Cada cosa tiene su tope
 * (`maxMs`, o 24 h si pide la CPU despierta y no trajo uno), con el reloj que sigue contando con la pantalla apagada: si nadie
 * avisa que terminó, no deja la CPU despierta para siempre. La misma lógica está en `src/lib/inactividad.ts`.
 */
object PyroHornsKeep {
  class Hold(val label: String, val route: String, val awake: Boolean, val until: Long, val order: Long)

  /** Lo que el servicio necesita saber de una vez: qué mostrar, si hace falta la CPU y cuándo vence lo próximo (0 = nada). */
  class Snapshot(val top: Hold?, val awake: Boolean, val nextExpiry: Long)

  const val AWAKE_CAP_MS = 24 * 60 * 60 * 1000L

  private val lock = Any()
  private val holds = HashMap<String, Hold>()
  private var order = 0L

  fun hold(context: Context, key: String, label: String, route: String, awake: Boolean, maxMs: Long) {
    val now = SystemClock.elapsedRealtime()
    val until = if (maxMs > 0) now + maxMs else if (awake) now + AWAKE_CAP_MS else 0L
    synchronized(lock) {
      // Renovar uno que ya estaba no lo pasa al frente del aviso.
      val previous = holds[key]
      holds[key] = Hold(label, route, awake, until, previous?.order ?: ++order)
    }
    PyroHornsWorkService.sync(context.applicationContext)
  }

  fun release(context: Context, key: String) {
    val removed = synchronized(lock) { holds.remove(key) != null }
    if (removed) changed(context.applicationContext)
  }

  /** Suelta todo lo que empiece por `prefix` (al arrancar JavaScript, lo que dejó una ejecución anterior). */
  fun releasePrefix(context: Context, prefix: String) {
    val removed = synchronized(lock) {
      val keys = holds.keys.filter { it.startsWith(prefix) }
      keys.forEach { holds.remove(it) }
      keys.isNotEmpty()
    }
    if (removed) changed(context.applicationContext)
  }

  /** «Cerrar»: se olvida todo sin avisar de nada. */
  fun clear() {
    synchronized(lock) { holds.clear() }
  }

  fun busy(): Boolean = snapshot().top != null

  /** Quita lo vencido y resume lo que queda. Si con eso no queda nada, arranca el plazo de inactividad. */
  fun snapshot(): Snapshot {
    val now = SystemClock.elapsedRealtime()
    var emptied = false
    val result = synchronized(lock) {
      val expired = holds.filterValues { it.until in 1L..now }.keys
      if (expired.isNotEmpty()) {
        expired.forEach { holds.remove(it) }
        emptied = holds.isEmpty()
      }
      val top = holds.values.maxByOrNull { it.order }
      val next = holds.values.filter { it.until > 0 }.minOfOrNull { it.until } ?: 0L
      Snapshot(top, holds.values.any { it.awake }, next)
    }
    if (emptied) PyroHornsIdle.onIdle()
    return result
  }

  private fun changed(context: Context) {
    PyroHornsWorkService.sync(context)
    if (synchronized(lock) { holds.isEmpty() }) PyroHornsIdle.onIdle()
  }
}

/**
 * Servicio en primer plano mientras hay algo en marcha (P41, P108): así Android no lo frena al bloquear el teléfono o cambiar de app.
 * El aviso solo lleva rótulos fijos, nunca textos del usuario (S9), y un botón «Cerrar» que detiene todo y cierra la app. No usa el micrófono.
 * Al acabarse lo último espera 15 s antes de pararse: una tarea encadenada en segundo plano (relevo, cola) lo encuentra encendido, sin tener
 * que volver a arrancarlo (Android 12+ no deja arrancarlo desde segundo plano).
 */
class PyroHornsWorkService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null
  private val handler = Handler(Looper.getMainLooper())
  private val tick = Runnable { update() }
  /** Cuándo pararse si sigue sin haber nada (0 = hay algo). */
  private var stopAt = 0L
  private var shownLabel: String? = null
  private var shownRoute: String? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Android exige mostrar el aviso al arrancar, también si ya no queda nada.
    val top = PyroHornsKeep.snapshot().top
    val label = top?.label ?: "Trabajando"
    val route = top?.route ?: ""
    startForeground(NOTIFICATION_ID, notification(label, route))
    shownLabel = label
    shownRoute = route
    instance = this
    running = true
    update()
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    if (instance === this) instance = null
    running = false
    releaseCpu()
    wakeLock = null
    super.onDestroy()
    // Si Android lo paró con cosas aún en marcha, se intenta de nuevo (puede negarse si la app está en segundo plano).
    if (PyroHornsKeep.busy()) launch(applicationContext)
  }

  // Android 15 limita algunos tipos de servicio: al agotarse, se detiene sin fallar.
  override fun onTimeout(startId: Int, fgsType: Int) {
    stopNow()
  }

  /** Mira qué hay en marcha: cambia el aviso, pide o suelta la CPU y programa la próxima revisión o la parada. */
  private fun update() {
    if (instance !== this) {
      if (PyroHornsKeep.busy()) launch(applicationContext)
      return
    }
    handler.removeCallbacks(tick)
    val snap = PyroHornsKeep.snapshot()
    val now = SystemClock.elapsedRealtime()
    val top = snap.top
    if (top == null) {
      if (stopAt == 0L) stopAt = now + GRACE_MS
      if (now >= stopAt) {
        stopNow()
        return
      }
      // Los 15 s de gracia con la CPU despierta, para que la parada llegue a tiempo.
      holdCpu(GRACE_MS + 5000)
      handler.postDelayed(tick, stopAt - now)
      return
    }
    stopAt = 0L
    if (top.label != shownLabel || top.route != shownRoute) {
      shownLabel = top.label
      shownRoute = top.route
      runCatching { (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, notification(top.label, top.route)) }
    }
    // Esperando a que vuelva el cupo no hace falta la CPU: de eso avisa una alarma.
    if (snap.awake) holdCpu(WAKE_SLICE_MS) else releaseCpu()
    var delay = WAKE_RENEW_MS
    if (snap.nextExpiry > 0) delay = minOf(delay, maxOf(1000L, snap.nextExpiry - now))
    handler.postDelayed(tick, delay)
  }

  private fun stopNow() {
    handler.removeCallbacks(tick)
    if (instance === this) instance = null
    running = false
    releaseCpu()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  /** CPU despierta con la pantalla apagada, por tramos: se renueva mientras haya trabajo; si la app se congela, vence sola. */
  private fun holdCpu(ms: Long) {
    val lock = wakeLock ?: (getSystemService(Context.POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PyroHorns:trabajo")
      .also {
        it.setReferenceCounted(false)
        wakeLock = it
      }
    lock.acquire(ms)
  }

  private fun releaseCpu() {
    wakeLock?.takeIf { it.isHeld }?.release()
  }

  private fun notification(label: String, route: String): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "Trabajo en curso", NotificationManager.IMPORTANCE_LOW))
      Notification.Builder(this, CHANNEL)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      // Con la actividad por su nombre (y SINGLE_TOP) el aviso llega aunque la app ya esté abierta; así sabe a qué chat ir.
      val open = Intent().setComponent(it.component).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(EXTRA_ROUTE, route)
      builder.setContentIntent(PendingIntent.getActivity(this, 41, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }
    // P108: «Cerrar» detiene todo y cierra la app (lo pidió el usuario).
    val close = PendingIntent.getBroadcast(
      this, 42,
      Intent(this, PyroHornsIdleReceiver::class.java).setAction(PyroHornsIdle.ACTION_CLOSE),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    builder.addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel), "Cerrar", close).build())
    // Android 12 retrasa hasta 10 s el aviso de un servicio si no se pide al momento.
    if (Build.VERSION.SDK_INT >= 31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return builder
      .setSmallIcon(android.R.drawable.stat_notify_sync)
      .setContentTitle("PyroHorns")
      .setContentText(label)
      .setOngoing(true)
      .build()
  }

  companion object {
    private const val CHANNEL = "pyrohorns-trabajo"
    private const val NOTIFICATION_ID = 41
    private const val EXTRA_LABEL = "label"
    const val EXTRA_ROUTE = "pyrohorns_route"
    /** Clave de lo que llega por `startWork` (la vía anterior a P108). */
    private const val LEGACY_KEY = "legado"
    private const val GRACE_MS = 15_000L
    private const val WAKE_SLICE_MS = 30 * 60 * 1000L
    private const val WAKE_RENEW_MS = 10 * 60 * 1000L

    /** ¿Está el servicio en marcha? (va en el diagnóstico). */
    @Volatile var running = false
      private set

    @Volatile private var instance: PyroHornsWorkService? = null

    /** Hubo un cambio en lo que está en marcha: si el servicio vive, se actualiza; si no y hace falta, se arranca. */
    fun sync(context: Context) {
      val service = instance
      if (service != null) {
        service.handler.post { service.update() }
        return
      }
      if (PyroHornsKeep.busy()) launch(context)
    }

    private fun launch(context: Context) {
      val intent = Intent(context, PyroHornsWorkService::class.java).putExtra(EXTRA_LABEL, "Trabajando")
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
      } catch (e: IllegalStateException) {
        // Android no deja arrancarlo con la app ya en segundo plano; el trabajo sigue sin él.
        Log.w("PyroHornsWork", "No se pudo arrancar el servicio", e)
      }
    }

    /** «Cerrar»: parar el servicio ya, sin gracia. */
    fun stopAll(context: Context) {
      val service = instance
      instance = null
      if (service != null) service.handler.post { service.stopNow() }
      runCatching { context.stopService(Intent(context, PyroHornsWorkService::class.java)) }
    }

    fun start(context: Context, label: String, route: String = "", awake: Boolean = true) {
      PyroHornsKeep.hold(context, LEGACY_KEY, label, route, awake, 0L)
    }

    fun stop(context: Context) {
      PyroHornsKeep.release(context, LEGACY_KEY)
    }
  }
}
