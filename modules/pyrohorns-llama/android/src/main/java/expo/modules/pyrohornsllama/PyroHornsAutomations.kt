package expo.modules.pyrohornsllama

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Calendar
import java.util.UUID
import org.json.JSONObject

/**
 * v1 etapa 5: tareas programadas «con aviso» (elegido por el usuario): a la hora llega una notificación y la tarea corre al
 * tocarla. La hora es aproximada (Android puede retrasarla unos minutos) y se repone al reiniciar el teléfono.
 */
object PyroHornsAutomations {
  private const val PREFS = "pyrohorns-automations"
  private const val CHANNEL = "pyrohorns-automations"
  const val EXTRA_ID = "pyrohorns_automation"
  const val EXTRA_TOKEN = "pyrohorns_automation_token"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Marca de nuestras notificaciones: otra app no puede disparar una tarea abriendo PyroHorns con el identificador. */
  fun token(context: Context): String =
    prefs(context).getString("token", null) ?: UUID.randomUUID().toString().also { prefs(context).edit().putString("token", it).apply() }

  private fun alarmIntent(context: Context, id: String) = PendingIntent.getBroadcast(
    context, id.hashCode(),
    Intent(context, PyroHornsAutomationReceiver::class.java).setAction("pyrohorns.AUTOMATION").putExtra(EXTRA_ID, id),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun nextTime(hour: Int, minute: Int, weekdays: Boolean): Long {
    val next = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, hour)
      set(Calendar.MINUTE, minute)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    while (next.timeInMillis <= System.currentTimeMillis() + 30_000 ||
      (weekdays && next.get(Calendar.DAY_OF_WEEK) in listOf(Calendar.SATURDAY, Calendar.SUNDAY))) {
      next.add(Calendar.DAY_OF_MONTH, 1)
    }
    return next.timeInMillis
  }

  private fun arm(context: Context, id: String, data: JSONObject) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextTime(data.getInt("hour"), data.getInt("minute"), data.getBoolean("weekdays")), alarmIntent(context, id))
  }

  fun schedule(context: Context, id: String, title: String, hour: Int, minute: Int, weekdays: Boolean) {
    val data = JSONObject().put("title", title).put("hour", hour).put("minute", minute).put("weekdays", weekdays)
    prefs(context).edit().putString("a:$id", data.toString()).apply()
    arm(context, id, data)
  }

  fun cancel(context: Context, id: String) {
    prefs(context).edit().remove("a:$id").apply()
    (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(alarmIntent(context, id))
  }

  fun rearmAll(context: Context) {
    for ((key, value) in prefs(context).all) {
      if (key.startsWith("a:") && value is String) arm(context, key.removePrefix("a:"), JSONObject(value))
    }
  }

  fun fire(context: Context, id: String) {
    val data = JSONObject(prefs(context).getString("a:$id", null) ?: return)
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "Tareas programadas", NotificationManager.IMPORTANCE_DEFAULT))
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(EXTRA_ID, id).putExtra(EXTRA_TOKEN, token(context))
    val builder = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(context, CHANNEL) else @Suppress("DEPRECATION") android.app.Notification.Builder(context)
    manager.notify(
      id.hashCode(),
      builder.setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(data.getString("title"))
        .setContentText("Toca para ejecutar la tarea")
        .setContentIntent(PendingIntent.getActivity(context, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        .setAutoCancel(true)
        .build(),
    )
    arm(context, id, data) // la siguiente vez
  }
}

/**
 * El Taller se detuvo porque se agotó el cupo y el usuario autorizó seguir: una alarma a la hora en que vuelve. Con la app viva
 * se le avisa y sigue sola; si Android la cerró, queda una notificación que al tocarla continúa.
 */
object PyroHornsResume {
  const val ACTION = "pyrohorns.RESUME"
  const val EXTRA_PATH = "pyrohorns_resume_path"
  private const val PREFS = "pyrohorns-resume"
  private const val CHANNEL = "pyrohorns-resume"
  @Volatile var listener: (() -> Unit)? = null

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun intent(context: Context, path: String) = PendingIntent.getBroadcast(
    context, "resume:$path".hashCode(),
    Intent(context, PyroHornsAutomationReceiver::class.java).setAction(ACTION).putExtra(EXTRA_PATH, path),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun arm(context: Context, path: String, at: Long) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(context, path))
    else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(context, path))
  }

  fun schedule(context: Context, path: String, at: Long, route: String) {
    prefs(context).edit().putString(path, JSONObject().put("at", at).put("route", route).toString()).apply()
    arm(context, path, at)
  }

  fun cancel(context: Context, path: String) {
    prefs(context).edit().remove(path).apply()
    (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(intent(context, path))
  }

  /** Tras reiniciar el teléfono las alarmas se pierden. */
  fun rearmAll(context: Context) {
    for ((path, value) in prefs(context).all) {
      if (value is String) arm(context, path, maxOf(JSONObject(value).getLong("at"), System.currentTimeMillis() + 5000))
    }
  }

  fun fire(context: Context, path: String) {
    val data = JSONObject(prefs(context).getString(path, null) ?: return)
    prefs(context).edit().remove(path).apply()
    listener?.let {
      it()
      return
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "Cupo de Claude", NotificationManager.IMPORTANCE_DEFAULT))
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(PyroHornsWorkService.EXTRA_ROUTE, data.getString("route"))
    val builder = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(context, CHANNEL) else @Suppress("DEPRECATION") android.app.Notification.Builder(context)
    manager.notify(
      "resume:$path".hashCode(),
      builder.setSmallIcon(context.applicationInfo.icon)
        .setContentTitle("Volvió tu cupo de Claude")
        .setContentText("Toca para que siga donde quedó")
        .setContentIntent(PendingIntent.getActivity(context, "resume:$path".hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        .setAutoCancel(true)
        .build(),
    )
  }
}

class PyroHornsAutomationReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      PyroHornsAutomations.rearmAll(context)
      PyroHornsResume.rearmAll(context)
      PyroHornsNotices.rearmAll(context)
      return
    }
    if (intent.action == PyroHornsNotices.ACTION) {
      intent.getStringExtra(PyroHornsNotices.EXTRA_ID)?.let { PyroHornsNotices.fire(context, it) }
      return
    }
    if (intent.action == PyroHornsResume.ACTION) {
      intent.getStringExtra(PyroHornsResume.EXTRA_PATH)?.let { PyroHornsResume.fire(context, it) }
      return
    }
    intent.getStringExtra(PyroHornsAutomations.EXTRA_ID)?.let { PyroHornsAutomations.fire(context, it) }
  }
}

class PyroHornsAutomationsModule : Module() {
  private fun ctx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private var pending: String? = null

  private fun read(intent: Intent?) {
    val id = intent?.getStringExtra(PyroHornsAutomations.EXTRA_ID) ?: return
    if (intent.getStringExtra(PyroHornsAutomations.EXTRA_TOKEN) == PyroHornsAutomations.token(ctx())) pending = id
    intent.removeExtra(PyroHornsAutomations.EXTRA_ID)
  }

  override fun definition() = ModuleDefinition {
    Name("PyroHornsAutomations")
    Events("onResume")
    OnCreate { PyroHornsResume.listener = { sendEvent("onResume", mapOf<String, Any?>()) } }
    OnDestroy { PyroHornsResume.listener = null }
    Function("scheduleResume") { path: String, at: Double, route: String -> PyroHornsResume.schedule(ctx(), path, at.toLong(), route) }
    Function("cancelResume") { path: String -> PyroHornsResume.cancel(ctx(), path) }
    Function("scheduleNotice") { id: String, title: String, text: String, at: Double, repeatDaily: Boolean, route: String ->
      PyroHornsNotices.schedule(ctx(), id, title, text, at.toLong(), repeatDaily, route)
    }
    Function("cancelNotice") { id: String -> PyroHornsNotices.cancel(ctx(), id) }
    Function("showDone") { id: String, title: String, text: String, route: String -> PyroHornsNotices.done(ctx(), id, title, text, route) }
    Function("setNotesWidget") { json: String -> PyroHornsNotesWidget.save(ctx(), json) }
    Function("setFinanceWidget") { spent: String, balance: String, day: String -> PyroHornsFinanceWidget.save(ctx(), spent, balance, day) }
    OnNewIntent { intent -> read(intent) }
    Function("scheduleAutomation") { id: String, title: String, hour: Int, minute: Int, weekdays: Boolean ->
      PyroHornsAutomations.schedule(ctx(), id, title, hour, minute, weekdays)
    }
    Function("cancelAutomation") { id: String -> PyroHornsAutomations.cancel(ctx(), id) }
    /** La tarea cuyo aviso se tocó (una sola vez), o null. */
    Function("takeAutomation") {
      read(appContext.currentActivity?.intent)
      pending.also { pending = null }
    }
  }
}
