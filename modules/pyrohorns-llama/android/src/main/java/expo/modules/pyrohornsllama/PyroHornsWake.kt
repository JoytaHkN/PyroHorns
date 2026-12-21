package expo.modules.pyrohornsllama

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Palabra de activación propia («Hola Pyro», fase 2b del reemplazo de Celia; elegida por el usuario el 2026-12-21, apagada por
 * defecto). Este servicio NO escucha: solo es el servicio en primer plano de tipo micrófono que Android exige para que la app
 * pueda usar el micrófono con la pantalla apagada o en otra app, y mantiene la CPU despierta. La escucha y el reconocimiento
 * (en el teléfono, sin nube) los hace el código de la app (`lib/wake-word.ts`), que se detiene al apagar el interruptor.
 * El aviso permanente lo dice y trae el botón «Apagar».
 */
class PyroHornsWakeService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notice = notification()
    if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(NOTIFICATION_ID, notice)
    if (intent == null || intent.action == ACTION_STOP) {
      running = false
      wanted = false
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }
    running = true
    val lock = wakeLock ?: (getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PyroHorns:palabra").also {
      it.setReferenceCounted(false)
      wakeLock = it
    }
    if (!lock.isHeld) lock.acquire()
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    wakeLock?.takeIf { it.isHeld }?.release()
    wakeLock = null
    super.onDestroy()
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    running = false
    stopSelf()
  }

  private fun notification(): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "Palabra de activación", NotificationManager.IMPORTANCE_LOW))
      Notification.Builder(this, CHANNEL)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    val stop = PendingIntent.getService(
      this,
      42,
      Intent(this, PyroHornsWakeService::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    if (Build.VERSION.SDK_INT >= 31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return builder
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setContentTitle("PyroHorns escucha «Hola Pyro»")
      .setContentText("Se reconoce en el teléfono, sin nube. Se apaga en Ajustes → Asistente o aquí.")
      .addAction(Notification.Action.Builder(null, "Apagar", stop).build())
      .setOngoing(true)
      .build()
  }

  companion object {
    private const val CHANNEL = "pyrohorns-palabra"
    private const val NOTIFICATION_ID = 42
    private const val ACTION_STOP = "io.github.joytahkn.pyrohorns.STOP_WAKE"

    @Volatile var running = false
      private set

    /** Lo apagó el usuario desde el aviso: la app lo consulta para detener la escucha. */
    @Volatile var wanted = false
      private set

    fun start(context: Context): Boolean {
      return try {
        val intent = Intent(context, PyroHornsWakeService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
        wanted = true
        true
      } catch (e: Exception) {
        // Android no deja arrancarlo con la app en segundo plano o sin permiso de micrófono.
        Log.w("PyroHornsWake", "No se pudo arrancar el servicio", e)
        false
      }
    }

    fun stop(context: Context) {
      wanted = false
      try {
        context.startService(Intent(context, PyroHornsWakeService::class.java).setAction(ACTION_STOP))
      } catch (e: Exception) {
        context.stopService(Intent(context, PyroHornsWakeService::class.java))
      }
    }
  }
}

class PyroHornsWakeModule : Module() {
  private fun ctx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PyroHornsWake")
    Function("wakeStart") { PyroHornsWakeService.start(ctx()) }
    Function("wakeStop") { PyroHornsWakeService.stop(ctx()) }
    // ¿Sigue pedido? Si el usuario lo apagó desde el aviso, la escucha de la app se detiene.
    Function("wakeWanted") { PyroHornsWakeService.wanted }
    Function("wakeRunning") { PyroHornsWakeService.running }
    // Abre el orbe cuando se oyó la palabra (desde segundo plano funciona con el permiso de ventanas flotantes).
    Function("openOrb") {
      try {
        ctx().startActivity(PyroHornsAssistActivity.intent(ctx()).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
        true
      } catch (e: Exception) {
        false
      }
    }
  }
}
