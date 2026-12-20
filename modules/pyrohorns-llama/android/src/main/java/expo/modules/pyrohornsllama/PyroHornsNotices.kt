package expo.modules.pyrohornsllama

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject

/**
 * Avisos sueltos de la app (Finanzas: anotar al final del día, revisar saldos y vencimientos de préstamos). A la hora llega una
 * notificación que abre la pantalla indicada. Los diarios se repiten solos; todos se reponen al reiniciar el teléfono.
 */
object PyroHornsNotices {
  const val ACTION = "pyrohorns.NOTICE"
  const val EXTRA_ID = "pyrohorns_notice_id"
  private const val PREFS = "pyrohorns-notices"
  private const val CHANNEL = "pyrohorns-notices"
  private const val DONE_CHANNEL = "pyrohorns-done"
  private const val DAY = 24L * 60 * 60 * 1000

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun intent(context: Context, id: String) = PendingIntent.getBroadcast(
    context, "notice:$id".hashCode(),
    Intent(context, PyroHornsAutomationReceiver::class.java).setAction(ACTION).putExtra(EXTRA_ID, id),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun arm(context: Context, id: String, at: Long) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(context, id))
    else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(context, id))
  }

  fun schedule(context: Context, id: String, title: String, text: String, at: Long, repeatDaily: Boolean, route: String) {
    prefs(context).edit().putString(id, JSONObject().put("title", title).put("text", text).put("at", at).put("daily", repeatDaily).put("route", route).toString()).apply()
    arm(context, id, at)
  }

  fun cancel(context: Context, id: String) {
    prefs(context).edit().remove(id).apply()
    (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(intent(context, id))
  }

  fun rearmAll(context: Context) {
    val now = System.currentTimeMillis()
    for ((id, value) in prefs(context).all) {
      if (value !is String) continue
      val data = JSONObject(value)
      var at = data.getLong("at")
      if (data.getBoolean("daily")) while (at <= now) at += DAY
      arm(context, id, maxOf(at, now + 5000))
    }
  }

  fun fire(context: Context, id: String) {
    val data = JSONObject(prefs(context).getString(id, null) ?: return)
    if (data.getBoolean("daily")) {
      var next = data.getLong("at") + DAY
      while (next <= System.currentTimeMillis()) next += DAY
      data.put("at", next)
      prefs(context).edit().putString(id, data.toString()).apply()
      arm(context, id, next)
    } else {
      prefs(context).edit().remove(id).apply()
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "Avisos de Finanzas", NotificationManager.IMPORTANCE_DEFAULT))
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(PyroHornsWorkService.EXTRA_ROUTE, data.getString("route"))
    val builder = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(context, CHANNEL) else @Suppress("DEPRECATION") android.app.Notification.Builder(context)
    manager.notify(
      "notice:$id".hashCode(),
      builder.setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(data.getString("title"))
        .setContentText(data.getString("text"))
        .setContentIntent(PendingIntent.getActivity(context, "notice:$id".hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        .setAutoCancel(true)
        .build(),
    )
  }

  /**
   * «Terminó»: aviso inmediato de una tarea que acabó (chat, Taller, descargas, instalaciones…) con su título y un resumen.
   * Canal propio («Tareas terminadas»): se silencia desde los ajustes de Android, como en cualquier app. El mismo `id` reemplaza al anterior.
   */
  fun done(context: Context, id: String, title: String, text: String, route: String) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(DONE_CHANNEL, "Tareas terminadas", NotificationManager.IMPORTANCE_DEFAULT))
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(PyroHornsWorkService.EXTRA_ROUTE, route)
    val key = "done:$id".hashCode()
    val builder = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(context, DONE_CHANNEL) else @Suppress("DEPRECATION") android.app.Notification.Builder(context)
    manager.notify(
      key,
      builder.setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(title)
        .setContentText(text)
        .setStyle(android.app.Notification.BigTextStyle().bigText(text))
        .setContentIntent(PendingIntent.getActivity(context, key, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        .setAutoCancel(true)
        .build(),
    )
  }
}
