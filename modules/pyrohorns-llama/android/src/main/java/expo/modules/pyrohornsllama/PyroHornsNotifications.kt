package expo.modules.pyrohornsllama

import android.app.Notification
import android.app.RemoteInput
import android.content.Context
import android.content.pm.PackageManager
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Notificaciones para el asistente general (P20): a diferencia de PyroHornsBank (solo bancos/correo, cola propia para
 * Finanzas), esto guarda TODAS las notificaciones recientes para que el asistente pueda leerlas si se le pregunta. Nada
 * sale del teléfono ni se registra en el diagnóstico.
 */
object PyroHornsNotifications {
  private const val PREFS = "pyrohorns-notificaciones"
  private const val MAX = 50

  /** Guarda una notificación nueva (salvo las de la propia app). Se llama desde PyroHornsNotificationService. */
  @Synchronized
  fun record(context: Context, sbn: StatusBarNotification) {
    if (sbn.packageName == context.packageName) return
    val extras = sbn.notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
    if (title.isEmpty() && text.isEmpty()) return
    val label = appLabel(context, sbn.packageName)
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = JSONArray(prefs.getString("list", "[]"))
    // La misma notificación se reemplaza (actualizaciones de mensajería), no se duplica.
    val out = JSONArray()
    for (i in 0 until list.length()) {
      val item = list.getJSONObject(i)
      if (item.optString("key") != sbn.key) out.put(item)
    }
    out.put(JSONObject().put("key", sbn.key).put("package", sbn.packageName).put("appLabel", label).put("title", title).put("text", text).put("at", sbn.postTime))
    val trimmed = JSONArray()
    for (i in maxOf(0, out.length() - MAX) until out.length()) trimmed.put(out.getJSONObject(i))
    prefs.edit().putString("list", trimmed.toString()).apply()
  }

  /** Quita una notificación guardada cuando ya no está activa (descartada, leída o reemplazada). */
  @Synchronized
  fun forget(context: Context, key: String) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = JSONArray(prefs.getString("list", "[]"))
    val out = JSONArray()
    for (i in 0 until list.length()) {
      val item = list.getJSONObject(i)
      if (item.optString("key") != key) out.put(item)
    }
    prefs.edit().putString("list", out.toString()).apply()
  }

  /** Las últimas `limit` notificaciones guardadas, de la más reciente a la más vieja. JSON: [{key, package, appLabel, title, text, at}]. */
  fun recent(context: Context, limit: Int): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = JSONArray(prefs.getString("list", "[]"))
    val out = JSONArray()
    val from = maxOf(0, list.length() - limit.coerceIn(1, MAX))
    for (i in list.length() - 1 downTo from) out.put(list.getJSONObject(i))
    return out.toString()
  }

  private fun appLabel(context: Context, packageName: String): String =
    try {
      context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(packageName, 0)).toString()
    } catch (e: PackageManager.NameNotFoundException) {
      packageName
    }

  /**
   * Descarta la notificación activa (true si se pudo). Requiere que el listener siga conectado: `cancelNotification`
   * solo lo puede llamar la propia instancia del servicio (no es estático), así que se pide a su referencia activa.
   */
  fun dismiss(key: String): Boolean {
    val service = PyroHornsNotificationService.instance ?: return false
    return try {
      service.cancelNotification(key)
      true
    } catch (e: SecurityException) {
      false
    }
  }

  /**
   * Intenta responder con la acción de «Responder rápido» de la propia notificación, si la trae (RemoteInput). No todas
   * las apps la exponen de la misma forma: WhatsApp y Telegram suelen traerla; otras, no. Si no hay ninguna acción con
   * RemoteInput, devuelve false y el asistente debe decirlo (no puede fingir que respondió).
   */
  fun reply(key: String, text: String): Boolean {
    val service = PyroHornsNotificationService.instance ?: return false
    val sbn = service.activeNotifications.firstOrNull { it.key == key } ?: return false
    val action = sbn.notification.actions?.firstOrNull { (it.remoteInputs?.size ?: 0) > 0 } ?: return false
    val remoteInputs = action.remoteInputs ?: return false
    val intent = android.content.Intent()
    val bundle = android.os.Bundle()
    for (input in remoteInputs) bundle.putCharSequence(input.resultKey, text)
    RemoteInput.addResultsToIntent(remoteInputs, intent, bundle)
    return try {
      action.actionIntent.send(service.applicationContext, 0, intent)
      true
    } catch (e: android.app.PendingIntent.CanceledException) {
      false
    }
  }
}
