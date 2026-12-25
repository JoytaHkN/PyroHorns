package expo.modules.pyrohornsllama

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * Avisos del banco para Finanzas: A) las notificaciones de las apps de correo y de los bancos; B) el correo por IMAP, en solo
 * lectura. Nada de esto se registra ni sale del teléfono.
 */
object PyroHornsBank {
  private const val PREFS = "pyrohorns-banco"
  private val MAIL_APPS = setOf(
    "com.microsoft.office.outlook", "com.google.android.gm", "com.huawei.email", "com.android.email", "com.samsung.android.email.provider",
    "ch.protonmail.android", "com.yahoo.mobile.client.android.mail", "net.thunderbird.android", "com.fsck.k9", "eu.faircode.email"
  )
  private val BANK_APP = Regex("bancochile|bancoestado|santander|\\bbci\\b|\\.bci\\.|itau|scotiabank|falabella|ripley|tenpo|mercadopago|coopeuch|bice|\\.mach|copec", RegexOption.IGNORE_CASE)
  private val BANK = Regex("banco|bancochile|santander|\\bbci\\b|ita[uú]|scotiabank|\\bbice\\b|falabella|\\bcmr\\b|ripley|tenpo|mercado ?pago|copec ?pay|coopeuch|cuenta ?rut|\\bmach\\b", RegexOption.IGNORE_CASE)
  private val MOVEMENT = Regex("compra|cargo|abono|transferencia|transferiste|giro|pago|dep[oó]sito|recibiste", RegexOption.IGNORE_CASE)

  @Synchronized
  fun consider(context: Context, packageName: String, text: String, at: Long) {
    if (packageName == context.packageName) return
    val fromBank = BANK_APP.containsMatchIn(packageName)
    if (!fromBank && packageName !in MAIL_APPS) return
    if (!Regex("\\$\\s?\\d").containsMatchIn(text) || !MOVEMENT.containsMatchIn(text)) return
    if (!fromBank && !BANK.containsMatchIn(text)) return
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    // La misma notificación vuelve a publicarse al agruparse o actualizarse.
    val seen = JSONArray(prefs.getString("seen", "[]"))
    val key = text.hashCode()
    for (i in 0 until seen.length()) if (seen.getInt(i) == key) return
    val kept = JSONArray()
    for (i in maxOf(0, seen.length() - 99) until seen.length()) kept.put(seen.getInt(i))
    kept.put(key)
    val pending = JSONArray(prefs.getString("pending", "[]"))
    // El nombre del paquete ayuda a saber de qué banco es cuando el aviso no lo dice.
    pending.put(JSONObject().put("text", if (fromBank) "$packageName\n$text" else text).put("at", at))
    prefs.edit().putString("seen", kept.toString()).putString("pending", pending.toString()).apply()
  }

  /** Lo pendiente, y se borra. */
  @Synchronized
  fun take(context: Context): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val pending = prefs.getString("pending", "[]") ?: "[]"
    prefs.edit().remove("pending").apply()
    return pending
  }

  fun allowed(context: Context): Boolean {
    val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
    return enabled.split(":").any { ComponentName.unflattenFromString(it)?.packageName == context.packageName }
  }

  fun openSettings(context: Context) {
    context.startActivity(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  /**
   * Correos que mencionan a un banco, con UID mayor que `after`: JSON [{uid, date, raw}]. EXAMINE y BODY.PEEK: no marca nada
   * como leído ni cambia el buzón.
   */
  fun imap(host: String, user: String, password: String, after: Long, days: Int, terms: List<String>): String {
    val socket = SSLSocketFactory.getDefault().createSocket(host, 993) as SSLSocket
    socket.use {
      socket.soTimeout = 30000
      // Sin esto Android no comprueba que el certificado sea de ese servidor.
      socket.sslParameters = socket.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
      val input = BufferedInputStream(socket.inputStream)
      val output = socket.outputStream
      var number = 0

      fun line(): String {
        val out = ByteArrayOutputStream()
        while (true) {
          val b = input.read()
          check(b >= 0) { "El servidor cortó la conexión." }
          if (b == '\n'.code) break
          if (b != '\r'.code) out.write(b)
        }
        return out.toString("UTF-8")
      }

      /** Envía una orden y devuelve sus líneas; los bloques {n} se entregan aparte. */
      fun command(text: String, literal: ((String, ByteArray) -> Unit)? = null): List<String> {
        val tag = "a${++number}"
        output.write("$tag $text\r\n".toByteArray(Charsets.UTF_8))
        output.flush()
        val lines = mutableListOf<String>()
        while (true) {
          val read = line()
          val size = Regex("\\{(\\d+)\\}$").find(read)?.groupValues?.get(1)?.toInt()
          if (size != null) {
            check(size <= 2_000_000) { "Respuesta demasiado grande." }
            val data = ByteArray(size)
            var at = 0
            while (at < size) {
              val n = input.read(data, at, size - at)
              check(n > 0) { "El servidor cortó la conexión." }
              at += n
            }
            literal?.invoke(read, data)
            continue
          }
          if (read.startsWith("$tag ")) {
            // El mensaje del servidor puede repetir la orden: no se incluye (llevaría la contraseña).
            check(read.startsWith("$tag OK")) {
              // Lo que contestó el servidor ayuda a saber el motivo («Application-specific password required», «Invalid credentials»…); nunca si trae la contraseña.
              val said = read.removePrefix("$tag ").take(160).takeIf { !text.startsWith("LOGIN") || (password.isNotEmpty() && !it.contains(password)) }.orEmpty()
              (if (text.startsWith("LOGIN")) "El correo rechazó el usuario o la contraseña de aplicación." else "El correo rechazó la petición.") + (if (said.isNotBlank()) " Respuesta del servidor: $said" else "")
            }
            return lines
          }
          lines.add(read)
        }
      }

      fun quote(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\r", "").replace("\n", "") + "\""

      line()
      command("LOGIN ${quote(user)} ${quote(password)}")
      command("EXAMINE INBOX")
      val since = SimpleDateFormat("dd-MMM-yyyy", Locale.US).format(Date(System.currentTimeMillis() - days * 86_400_000L))
      val uids = sortedSetOf<Long>()
      for (term in terms) {
        val found = command("UID SEARCH SINCE $since TEXT ${quote(term)}")
        found.filter { it.startsWith("* SEARCH") }.forEach { l -> l.removePrefix("* SEARCH").trim().split(" ").mapNotNull { it.toLongOrNull() }.filter { it > after }.forEach { uids.add(it) } }
      }
      val result = JSONArray()
      // De los más antiguos a los más nuevos, y como mucho 100 por vez.
      for (uid in uids.take(100)) {
        var raw = ""
        var date = ""
        command("UID FETCH $uid (INTERNALDATE BODY.PEEK[]<0.200000>)") { head, data ->
          raw = String(data, Charsets.UTF_8)
          Regex("INTERNALDATE \"([^\"]+)\"").find(head)?.let { date = it.groupValues[1] }
        }
        val at = runCatching { SimpleDateFormat("dd-MMM-yyyy HH:mm:ss Z", Locale.US).parse(date.trim())?.time }.getOrNull() ?: 0L
        if (raw.isNotEmpty()) result.put(JSONObject().put("uid", uid).put("date", at).put("raw", raw))
      }
      runCatching { command("LOGOUT") }
      return result.toString()
    }
  }

  /** Lo más grande que se baja de un correo entero (Gmail admite adjuntos de hasta 25 MB). */
  private const val FETCH_LIMIT = 20_000_000

  /**
   * Un correo entero, para la lupa de «Pagos del mes»: se busca por su Message-ID en la bandeja y, si se archivó, en «Todos» (Gmail);
   * sin Message-ID, por su número en la bandeja. Devuelve {uid, date, raw}.
   */
  fun fetch(host: String, user: String, password: String, messageId: String, uid: Long): String {
    val socket = SSLSocketFactory.getDefault().createSocket(host, 993) as SSLSocket
    socket.use {
      socket.soTimeout = 60000
      socket.sslParameters = socket.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
      val input = BufferedInputStream(socket.inputStream)
      val output = socket.outputStream
      var number = 0

      fun line(): String {
        val out = ByteArrayOutputStream()
        while (true) {
          val b = input.read()
          check(b >= 0) { "El servidor cortó la conexión." }
          if (b == '\n'.code) break
          if (b != '\r'.code) out.write(b)
        }
        return out.toString("UTF-8")
      }

      fun command(text: String, literal: ((String, ByteArray) -> Unit)? = null): List<String> {
        val tag = "a${++number}"
        output.write("$tag $text\r\n".toByteArray(Charsets.UTF_8))
        output.flush()
        val lines = mutableListOf<String>()
        while (true) {
          val read = line()
          val size = Regex("\\{(\\d+)\\}$").find(read)?.groupValues?.get(1)?.toInt()
          if (size != null) {
            check(size <= FETCH_LIMIT) { "El correo pesa más de 20 MB: ábrelo en Gmail." }
            val data = ByteArray(size)
            var at = 0
            while (at < size) {
              val n = input.read(data, at, size - at)
              check(n > 0) { "El servidor cortó la conexión." }
              at += n
            }
            literal?.invoke(read, data)
            continue
          }
          if (read.startsWith("$tag ")) {
            check(read.startsWith("$tag OK")) {
              val said = read.removePrefix("$tag ").take(160).takeIf { !text.startsWith("LOGIN") || (password.isNotEmpty() && !it.contains(password)) }.orEmpty()
              (if (text.startsWith("LOGIN")) "El correo rechazó el usuario o la contraseña de aplicación." else "El correo rechazó la petición.") + (if (said.isNotBlank()) " Respuesta del servidor: $said" else "")
            }
            return lines
          }
          lines.add(read)
        }
      }

      fun quote(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\r", "").replace("\n", "") + "\""

      fun find(box: String): Long? {
        command("EXAMINE ${quote(box)}")
        val found = command("UID SEARCH HEADER Message-ID ${quote(messageId)}")
        return found.filter { it.startsWith("* SEARCH") }.flatMap { l -> l.removePrefix("* SEARCH").trim().split(" ").mapNotNull { it.toLongOrNull() } }.maxOrNull()
      }

      line()
      command("LOGIN ${quote(user)} ${quote(password)}")
      var target: Long? = null
      if (messageId.isNotBlank()) {
        target = find("INBOX")
        if (target == null) {
          // Lo archivado sale de la bandeja pero sigue en «Todos»; su nombre cambia con el idioma, así que se reconoce por \All.
          val all = command("LIST \"\" \"*\"").firstOrNull { it.contains("\\All") }?.let { Regex("\"([^\"]+)\"\\s*$").find(it)?.groupValues?.get(1) }
          if (all != null) target = find(all)
        }
      } else if (uid > 0) {
        command("EXAMINE INBOX")
        target = uid
      }
      checkNotNull(target) { "No encontré ese correo: puede que lo hayas borrado." }
      var raw = ""
      var date = ""
      command("UID FETCH $target (INTERNALDATE BODY.PEEK[])") { head, data ->
        raw = String(data, Charsets.UTF_8)
        Regex("INTERNALDATE \"([^\"]+)\"").find(head)?.let { date = it.groupValues[1] }
      }
      check(raw.isNotEmpty()) { "No encontré ese correo: puede que lo hayas borrado." }
      val at = runCatching { SimpleDateFormat("dd-MMM-yyyy HH:mm:ss Z", Locale.US).parse(date.trim())?.time }.getOrNull() ?: 0L
      runCatching { command("LOGOUT") }
      return JSONObject().put("uid", target).put("date", at).put("raw", raw).toString()
    }
  }
}

/** Android la conecta solo si el usuario le da el «acceso a notificaciones». */
class PyroHornsNotificationService : NotificationListenerService() {
  companion object {
    /** La instancia activa, para que PyroHornsNotifications pueda descartar o responder una notificación (esos métodos
     * de NotificationListenerService solo se pueden llamar desde la propia instancia conectada, no desde fuera). */
    @Volatile var instance: PyroHornsNotificationService? = null
  }

  override fun onListenerConnected() {
    instance = this
  }

  override fun onListenerDisconnected() {
    if (instance === this) instance = null
  }

  override fun onNotificationPosted(notification: StatusBarNotification) {
    val extras = notification.notification.extras ?: return
    val parts = mutableListOf<String>()
    for (key in listOf(Notification.EXTRA_TITLE, Notification.EXTRA_TEXT, Notification.EXTRA_BIG_TEXT, Notification.EXTRA_SUB_TEXT)) {
      extras.getCharSequence(key)?.toString()?.let { if (it !in parts) parts.add(it) }
    }
    extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { parts.add(it.toString()) }
    PyroHornsBank.consider(applicationContext, notification.packageName, parts.joinToString("\n"), notification.postTime)
    // Asistente general (P20): guarda cualquier notificación (menos las de la propia app), no solo bancos/correo.
    PyroHornsNotifications.record(applicationContext, notification)
  }

  override fun onNotificationRemoved(notification: StatusBarNotification) {
    PyroHornsNotifications.forget(applicationContext, notification.key)
  }
}
