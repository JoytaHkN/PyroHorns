package expo.modules.pyrohornsllama

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log

/**
 * Servicio en primer plano mientras hay trabajo (P41): respuesta, Autoprueba, descargas o lectura en voz. Así Android no lo
 * frena al bloquear el teléfono o cambiar de app. El aviso no lleva textos de la conversación (S9). No usa el micrófono.
 */
class PyroHornsWorkService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Android exige mostrar el aviso al arrancar, también si la orden es parar.
    startForeground(NOTIFICATION_ID, notification(intent?.getStringExtra(EXTRA_LABEL) ?: "Trabajando", intent?.getStringExtra(EXTRA_ROUTE) ?: ""))
    if (intent == null || intent.action == ACTION_STOP) {
      running = false
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
    } else {
      running = true
      // Esperando a que vuelva el cupo no hace falta la CPU: de eso avisa una alarma.
      if (intent.getBooleanExtra(EXTRA_AWAKE, true)) holdCpu() else releaseCpu()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    wakeLock?.takeIf { it.isHeld }?.release()
    wakeLock = null
    super.onDestroy()
  }

  // Android 15 limita este tipo de servicio a unas horas al día: al agotarse, se detiene sin fallar.
  override fun onTimeout(startId: Int, fgsType: Int) {
    stopSelf()
  }

  /** CPU despierta con la pantalla apagada; con tope, por si algo no avisara de que terminó. */
  private fun holdCpu() {
    val lock = wakeLock ?: (getSystemService(Context.POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PyroHorns:trabajo")
      .also {
        it.setReferenceCounted(false)
        wakeLock = it
      }
    lock.acquire(WAKE_LIMIT_MS)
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
    private const val EXTRA_AWAKE = "awake"
    private const val ACTION_STOP = "io.github.joytahkn.pyrohorns.STOP_WORK"
    // Una descarga de varios GB puede tardar horas.
    private const val WAKE_LIMIT_MS = 3 * 60 * 60 * 1000L

    /** ¿Está el servicio en marcha? (lo mira la Autoprueba). */
    @Volatile var running = false
      private set

    /** Se pidió arrancar y aún no se ha pedido parar. */
    @Volatile private var wanted = false

    fun start(context: Context, label: String, route: String = "", awake: Boolean = true) {
      val intent = Intent(context, PyroHornsWorkService::class.java).putExtra(EXTRA_LABEL, label).putExtra(EXTRA_ROUTE, route).putExtra(EXTRA_AWAKE, awake)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
        wanted = true
      } catch (e: IllegalStateException) {
        // Android no deja arrancarlo con la app ya en segundo plano; el trabajo sigue sin él.
        Log.w("PyroHornsWork", "No se pudo arrancar el servicio", e)
      }
    }

    fun stop(context: Context) {
      if (!wanted) return
      wanted = false
      try {
        context.startService(Intent(context, PyroHornsWorkService::class.java).setAction(ACTION_STOP))
      } catch (e: IllegalStateException) {
        context.stopService(Intent(context, PyroHornsWorkService::class.java))
      }
    }
  }
}
