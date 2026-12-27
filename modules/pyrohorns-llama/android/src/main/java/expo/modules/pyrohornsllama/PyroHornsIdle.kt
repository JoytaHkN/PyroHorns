package expo.modules.pyrohornsllama

import android.app.Activity
import android.app.AlarmManager
import android.app.Application
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Process
import android.os.SystemClock
import android.util.Log
import java.lang.ref.WeakReference

/**
 * P108: cierre automático. Si la app queda en segundo plano (ninguna de sus pantallas a la vista, tampoco el orbe) y no hay nada en
 * marcha (`PyroHornsKeep`), al cumplirse los minutos elegidos (15 / 20 / 30 / nunca; 20 por defecto) se cierra. El plazo cuenta desde
 * lo último que pasó: salir de la app o que termine lo que estaba en marcha. Una alarma que despierta al teléfono (inexacta, sin permisos
 * nuevos) hace la revisión: los temporizadores de JavaScript se detienen con la pantalla apagada. Misma lógica que `decideIdle` en
 * `src/lib/inactividad.ts`.
 */
object PyroHornsIdle : Application.ActivityLifecycleCallbacks {
  const val ACTION_CHECK = "io.github.joytahkn.pyrohorns.IDLE_CHECK"
  const val ACTION_CLOSE = "io.github.joytahkn.pyrohorns.CLOSE_APP"
  private const val PREFS = "pyrohorns-idle"
  private const val KEY_MINUTES = "minutes"
  private const val KEY_LAST = "last"
  private const val DEFAULT_MINUTES = 20
  private const val TAG = "PyroHornsIdle"

  private val lock = Any()
  /** Pantallas de la app a la vista (entre onStart y onStop). */
  private val started = HashSet<Int>()
  /** Pantallas vivas, para cerrarlas al final. */
  private val alive = ArrayList<WeakReference<Activity>>()
  @Volatile private var app: Context? = null
  /** Cuándo pasó a segundo plano (0 = está a la vista o nunca pasó en esta sesión), en `elapsedRealtime`. */
  @Volatile private var backgroundAt = 0L
  /** Cuándo terminó lo último que estaba en marcha. */
  @Volatile private var idleAt = 0L

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Se llama al arrancar el módulo (con la pantalla que ya esté abierta, porque su onStart pudo pasar antes). */
  fun install(context: Context, current: Activity?) {
    val application = context.applicationContext as? Application ?: return
    synchronized(lock) {
      if (app != null) return
      app = application
      if (current != null) {
        alive.add(WeakReference(current))
        started.add(System.identityHashCode(current))
      }
    }
    application.registerActivityLifecycleCallbacks(this)
  }

  /** El ajuste vive en JavaScript; se copia aquí para cuando JavaScript no corre. 0 = nunca. */
  fun setMinutes(context: Context, minutes: Int) {
    val value = if (minutes == 0 || minutes == 15 || minutes == 20 || minutes == 30) minutes else DEFAULT_MINUTES
    prefs(context.applicationContext).edit().putInt(KEY_MINUTES, value).apply()
    schedule()
  }

  private fun minutes(context: Context): Int = prefs(context).getInt(KEY_MINUTES, DEFAULT_MINUTES)

  /** El último cierre automático o con «Cerrar» (para el diagnóstico); se borra al leerlo. */
  fun takeLast(context: Context): String {
    val p = prefs(context.applicationContext)
    val last = p.getString(KEY_LAST, "") ?: ""
    if (last.isNotEmpty()) p.edit().remove(KEY_LAST).apply()
    return last
  }

  /** Ya no queda nada en marcha: el plazo empieza a contar desde ahora. */
  fun onIdle() {
    idleAt = SystemClock.elapsedRealtime()
    schedule()
  }

  private fun foreground(): Boolean = synchronized(lock) { started.isNotEmpty() }

  /** Igual que `decideIdle`: -1 = nada, 0 = cerrar, otro = esperar hasta ese momento. */
  private fun decide(context: Context, now: Long): Long {
    val mins = minutes(context)
    val since = backgroundAt
    if (mins <= 0 || foreground() || since <= 0L || PyroHornsKeep.busy()) return -1L
    val at = maxOf(since, idleAt) + mins * 60_000L
    return if (now >= at) 0L else at
  }

  private fun alarm(context: Context): PendingIntent = PendingIntent.getBroadcast(
    context, 43,
    Intent(context, PyroHornsIdleReceiver::class.java).setAction(ACTION_CHECK),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun cancel(context: Context) {
    runCatching { (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(alarm(context)) }
  }

  /** Programa la revisión (o la quita si no toca). Nunca cierra desde aquí: solo la alarma o «Cerrar». */
  private fun schedule() {
    val context = app ?: return
    val at = decide(context, SystemClock.elapsedRealtime())
    if (at <= 0L) {
      if (at < 0L) cancel(context)
      return
    }
    runCatching {
      (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
        .setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, alarm(context))
    }.onFailure { Log.w(TAG, "No se pudo programar la revisión", it) }
  }

  /** La alarma: si se cumplió el plazo y sigue sin haber nada, se cierra; si no, se vuelve a programar. */
  fun check(context: Context) {
    if (app == null) return // la app se abrió de nuevo desde cero: nada que cerrar
    val at = decide(context, SystemClock.elapsedRealtime())
    if (at == 0L) closeApp(context, "inactividad") else schedule()
  }

  /**
   * Detiene lo que corre (terminal, agentes, servidores, OpenCode, LocalSend, el servicio), cierra las pantallas y termina el
   * proceso. La VPN vive en su propio proceso y no se toca. Se llama en el hilo principal (desde el receptor).
   */
  fun closeApp(context: Context, reason: String) {
    val appContext = context.applicationContext
    Log.i(TAG, "Cierre: $reason")
    prefs(appContext).edit().putString(KEY_LAST, "$reason ${System.currentTimeMillis()}").commit()
    cancel(appContext)
    PyroHornsKeep.clear()
    PyroHornsWorkService.stopAll(appContext)
    runCatching { PyroHornsFloating.close(appContext) }
    runCatching { PyroHornsShell.closeAll() }
    runCatching { PyroHornsLocalSend.stop() }
    val activities = synchronized(lock) { alive.mapNotNull { it.get() } }
    activities.forEach { runCatching { it.finishAndRemoveTask() } }
    Thread {
      runCatching { PyroHornsAgent.stopAll() }
      runCatching { PyroHornsOpenCode.stop() }
      // Tiempo para que los procesos de Linux terminen (los agentes se fuerzan a los 1,2 s) y las pantallas se cierren.
      SystemClock.sleep(1500)
      Process.killProcess(Process.myPid())
    }.start()
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
    synchronized(lock) {
      alive.removeAll { it.get() == null || it.get() === activity }
      alive.add(WeakReference(activity))
    }
  }

  override fun onActivityStarted(activity: Activity) {
    val wasHidden = synchronized(lock) {
      val hidden = started.isEmpty()
      started.add(System.identityHashCode(activity))
      hidden
    }
    if (wasHidden) {
      backgroundAt = 0L
      app?.let { cancel(it) }
    }
  }

  override fun onActivityStopped(activity: Activity) {
    val nowHidden = synchronized(lock) {
      started.remove(System.identityHashCode(activity))
      started.isEmpty()
    }
    if (nowHidden && backgroundAt == 0L) {
      backgroundAt = SystemClock.elapsedRealtime()
      schedule()
    }
  }

  override fun onActivityDestroyed(activity: Activity) {
    val nowHidden = synchronized(lock) {
      val removed = started.remove(System.identityHashCode(activity))
      alive.removeAll { it.get() == null || it.get() === activity }
      removed && started.isEmpty()
    }
    // Por si se cerró sin pasar por onStop (no debería): cuenta como salir de la app.
    if (nowHidden && backgroundAt == 0L) {
      backgroundAt = SystemClock.elapsedRealtime()
      schedule()
    }
  }

  override fun onActivityResumed(activity: Activity) {}

  override fun onActivityPaused(activity: Activity) {}

  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
}

/** La revisión del cierre automático y el botón «Cerrar» del aviso de trabajo. Solo la propia app la usa (no exportado). */
class PyroHornsIdleReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      PyroHornsIdle.ACTION_CHECK -> PyroHornsIdle.check(context)
      PyroHornsIdle.ACTION_CLOSE -> PyroHornsIdle.closeApp(context, "boton")
    }
  }
}
