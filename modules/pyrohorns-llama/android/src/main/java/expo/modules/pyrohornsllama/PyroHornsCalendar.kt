package expo.modules.pyrohornsllama

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.provider.CalendarContract
import android.provider.CalendarContract.Calendars
import android.provider.CalendarContract.Events
import org.json.JSONArray
import org.json.JSONObject
import java.util.TimeZone

/**
 * PyroHorns como calendario: lee y escribe en los calendarios que Android ya tiene (los que sincronizan las cuentas del
 * teléfono, o uno local), puede ofrecerse como app de calendario y avisa de los eventos.
 */
object PyroHornsCalendar {
  /** Marca de «abrir el calendario» (acceso directo y avisos). */
  const val EXTRA_OPEN = "pyrohorns.calendario"
  private const val PREFS = "pyrohorns_calendario"
  private const val CHANNEL = "calendario"

  private fun main(context: Context) = ComponentName(context.packageName, "${context.packageName}.MainActivity")
  private fun alias(context: Context) = ComponentName(context.packageName, "${context.packageName}.CalendarAlias")

  private fun allowed(context: Context) {
    check(context.checkSelfPermission(android.Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED) { "Sin permiso de calendario." }
  }

  fun calendars(context: Context): String {
    allowed(context)
    val out = JSONArray()
    context.contentResolver.query(
      Calendars.CONTENT_URI,
      arrayOf(Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.ACCOUNT_NAME, Calendars.CALENDAR_COLOR, Calendars.CALENDAR_ACCESS_LEVEL, Calendars.VISIBLE, Calendars.IS_PRIMARY),
      null, null, null
    )?.use { c ->
      while (c.moveToNext()) {
        out.put(
          JSONObject()
            .put("id", c.getLong(0).toString())
            .put("name", c.getString(1) ?: "Calendario")
            .put("account", c.getString(2) ?: "")
            .put("color", String.format("#%06X", c.getInt(3) and 0xFFFFFF))
            .put("writable", c.getInt(4) >= Calendars.CAL_ACCESS_CONTRIBUTOR)
            .put("visible", c.getInt(5) == 1)
            .put("primary", c.getInt(6) == 1)
        )
      }
    }
    return out.toString()
  }

  fun events(context: Context, start: Long, end: Long): String {
    allowed(context)
    val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
      ContentUris.appendId(it, start - 86_400_000)
      ContentUris.appendId(it, end + 86_400_000)
    }.build()
    val out = JSONArray()
    context.contentResolver.query(
      uri,
      arrayOf(
        CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END,
        CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.EVENT_LOCATION, CalendarContract.Instances.DESCRIPTION,
        CalendarContract.Instances.CALENDAR_ID, CalendarContract.Instances.DISPLAY_COLOR, CalendarContract.Instances.RRULE
      ),
      "${CalendarContract.Instances.VISIBLE} = 1", null, "${CalendarContract.Instances.BEGIN} ASC"
    )?.use { c ->
      while (c.moveToNext() && out.length() < 1500) {
        out.put(
          JSONObject()
            .put("id", c.getLong(0).toString())
            .put("title", c.getString(1) ?: "")
            .put("start", c.getLong(2))
            .put("end", c.getLong(3))
            .put("allDay", c.getInt(4) == 1)
            .put("location", c.getString(5) ?: "")
            .put("notes", c.getString(6) ?: "")
            .put("calendarId", c.getLong(7).toString())
            .put("color", String.format("#%06X", c.getInt(8) and 0xFFFFFF))
            .put("repeats", !c.getString(9).isNullOrEmpty())
        )
      }
    }
    return out.toString()
  }

  /** Minutos del primer aviso del evento; -1 si no tiene. */
  fun reminder(context: Context, id: Long): Int {
    allowed(context)
    context.contentResolver.query(
      CalendarContract.Reminders.CONTENT_URI, arrayOf(CalendarContract.Reminders.MINUTES),
      "${CalendarContract.Reminders.EVENT_ID} = ?", arrayOf(id.toString()), null
    )?.use { c -> if (c.moveToFirst()) return c.getInt(0) }
    return -1
  }

  /** Crea o cambia un evento. `repeat`: "keep", "" o DAILY/WEEKLY/MONTHLY/YEARLY. `reminder`: -2 no tocar, -1 sin aviso. */
  fun save(context: Context, json: String): String {
    allowed(context)
    val e = JSONObject(json)
    val id = e.optString("id").toLongOrNull()
    val allDay = e.optBoolean("allDay")
    var start = e.getLong("start")
    val length = maxOf(0L, e.getLong("end") - start)
    var rule: String? = e.optString("repeat").let { if (it.isEmpty() || it == "keep") null else "FREQ=$it" }
    var exdate = false
    if (id != null) {
      context.contentResolver.query(
        ContentUris.withAppendedId(Events.CONTENT_URI, id), arrayOf(Events.DTSTART, Events.RRULE), null, null, null
      )?.use { c ->
        check(c.moveToFirst()) { "Ese evento ya no existe." }
        val old = c.getString(1)
        if (!old.isNullOrEmpty()) {
          // Es una serie: se desplaza entera lo mismo que se movió esta repetición, sin perder las anteriores.
          if (e.optString("repeat") == "keep") rule = old
          if (rule != null && e.has("instanceStart")) start = c.getLong(0) + (start - e.getLong("instanceStart"))
          exdate = true
        } else if (e.optString("repeat") == "keep") rule = null
      }
    }
    val values = ContentValues().apply {
      put(Events.TITLE, e.getString("title"))
      put(Events.EVENT_LOCATION, e.optString("location"))
      put(Events.DESCRIPTION, e.optString("notes"))
      put(Events.ALL_DAY, if (allDay) 1 else 0)
      put(Events.EVENT_TIMEZONE, if (allDay) "UTC" else TimeZone.getDefault().id)
      put(Events.DTSTART, start)
      if (rule != null) {
        put(Events.RRULE, rule)
        put(Events.DURATION, if (allDay) "P${maxOf(1L, length / 86_400_000)}D" else "P${length / 1000}S")
        putNull(Events.DTEND)
      } else {
        if (exdate) {
          putNull(Events.RRULE)
          putNull(Events.DURATION)
        }
        put(Events.DTEND, start + length)
      }
    }
    val saved = if (id == null) {
      values.put(Events.CALENDAR_ID, e.getString("calendarId").toLong())
      val uri = context.contentResolver.insert(Events.CONTENT_URI, values)
      ContentUris.parseId(checkNotNull(uri) { "El calendario no aceptó el evento." })
    } else {
      check(context.contentResolver.update(ContentUris.withAppendedId(Events.CONTENT_URI, id), values, null, null) > 0) { "El calendario no aceptó el cambio." }
      id
    }
    val minutes = e.optInt("reminder", -2)
    if (minutes != -2) {
      context.contentResolver.delete(CalendarContract.Reminders.CONTENT_URI, "${CalendarContract.Reminders.EVENT_ID} = ?", arrayOf(saved.toString()))
      if (minutes >= 0) {
        context.contentResolver.insert(CalendarContract.Reminders.CONTENT_URI, ContentValues().apply {
          put(CalendarContract.Reminders.EVENT_ID, saved)
          put(CalendarContract.Reminders.MINUTES, minutes)
          put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT)
        })
      }
    }
    return saved.toString()
  }

  /** Borra el evento; con `instanceStart` mayor que 0 quita solo esa repetición de la serie. */
  fun remove(context: Context, id: Long, instanceStart: Long): Boolean {
    allowed(context)
    if (instanceStart > 0) {
      val values = ContentValues().apply {
        put(Events.ORIGINAL_INSTANCE_TIME, instanceStart)
        put(Events.STATUS, Events.STATUS_CANCELED)
      }
      return context.contentResolver.insert(ContentUris.withAppendedId(Events.CONTENT_EXCEPTION_URI, id), values) != null
    }
    return context.contentResolver.delete(ContentUris.withAppendedId(Events.CONTENT_URI, id), null, null) > 0
  }

  /** Un calendario que vive solo en el teléfono, para cuando no hay ninguna cuenta sincronizada. */
  fun createLocal(context: Context, name: String): String {
    allowed(context)
    val uri = Calendars.CONTENT_URI.buildUpon()
      .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
      .appendQueryParameter(Calendars.ACCOUNT_NAME, "PyroHorns")
      .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
      .build()
    val values = ContentValues().apply {
      put(Calendars.ACCOUNT_NAME, "PyroHorns")
      put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
      put(Calendars.NAME, name)
      put(Calendars.CALENDAR_DISPLAY_NAME, name)
      put(Calendars.CALENDAR_COLOR, 0xFFFF6A1A.toInt())
      put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER)
      put(Calendars.OWNER_ACCOUNT, "PyroHorns")
      put(Calendars.VISIBLE, 1)
      put(Calendars.SYNC_EVENTS, 1)
      put(Calendars.CALENDAR_TIME_ZONE, TimeZone.getDefault().id)
    }
    return ContentUris.parseId(checkNotNull(context.contentResolver.insert(uri, values)) { "No se pudo crear el calendario." }).toString()
  }

  fun isCalendarApp(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("app", false)

  /** Enciende o apaga el papel de app de calendario: icono «Agenda», órdenes de otras apps y avisos. */
  fun setCalendarApp(context: Context, on: Boolean) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("app", on).apply()
    context.packageManager.setComponentEnabledSetting(
      alias(context),
      if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
      PackageManager.DONT_KILL_APP
    )
  }

  /** Pide al inicio que ponga un acceso directo; Android pregunta antes de añadirlo. */
  fun pinShortcut(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 26) return false
    val manager = context.getSystemService(ShortcutManager::class.java) ?: return false
    if (!manager.isRequestPinShortcutSupported) return false
    val shortcut = ShortcutInfo.Builder(context, "agenda")
      .setShortLabel("Agenda")
      .setLongLabel("Agenda PyroHorns")
      .setIcon(Icon.createWithResource(context, R.drawable.pyrohorns_calendar))
      .setIntent(Intent(Intent.ACTION_VIEW).setComponent(main(context)).putExtra(EXTRA_OPEN, true))
      .build()
    return manager.requestPinShortcut(shortcut, null)
  }

  /** Si lo que abrió la app es una orden de calendario, qué hay que mostrar; null si no lo es. */
  fun request(context: Context, intent: Intent): JSONObject? {
    val data = intent.data
    val fromCalendar = data?.authority == CalendarContract.AUTHORITY
    val isEvent = intent.type == "vnd.android.cursor.item/event" || intent.type == "vnd.android.cursor.dir/event"
    val fromIcon = intent.component?.className == alias(context).className
    if (!fromIcon && !fromCalendar && !isEvent && !intent.getBooleanExtra(EXTRA_OPEN, false)) return null
    val out = JSONObject().put("open", "home")
    val segments = data?.pathSegments ?: emptyList()
    val eventId = if (segments.getOrNull(0) == "events") segments.getOrNull(1)?.toLongOrNull() else null
    if (intent.action == Intent.ACTION_INSERT || (intent.action == Intent.ACTION_EDIT && eventId == null)) {
      out.put("open", "new")
        .put("title", intent.getStringExtra(Events.TITLE) ?: "")
        .put("location", intent.getStringExtra(Events.EVENT_LOCATION) ?: "")
        .put("notes", intent.getStringExtra(Events.DESCRIPTION) ?: "")
        .put("start", intent.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, 0L))
        .put("end", intent.getLongExtra(CalendarContract.EXTRA_EVENT_END_TIME, 0L))
        .put("allDay", intent.getBooleanExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, false))
    } else if (segments.getOrNull(0) == "time") {
      out.put("open", "day").put("start", segments.getOrNull(1)?.toLongOrNull() ?: 0L)
    } else {
      val begin = intent.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, 0L)
      if (begin > 0) out.put("open", "day").put("start", begin)
    }
    // Se deja como un arranque normal para no repetir la orden al volver.
    intent.action = Intent.ACTION_MAIN
    intent.setDataAndType(null, null)
    intent.removeExtra(EXTRA_OPEN)
    intent.component = main(context)
    return out
  }

  /** Muestra los avisos que ya tocan y los marca como mostrados. */
  fun notifyDue(context: Context) {
    if (!isCalendarApp(context)) return
    if (context.checkSelfPermission(android.Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "Calendario", NotificationManager.IMPORTANCE_HIGH))
    val now = System.currentTimeMillis()
    context.contentResolver.query(
      CalendarContract.CalendarAlerts.CONTENT_URI,
      arrayOf(CalendarContract.CalendarAlerts._ID, CalendarContract.CalendarAlerts.TITLE, CalendarContract.CalendarAlerts.BEGIN, CalendarContract.CalendarAlerts.ALL_DAY, CalendarContract.CalendarAlerts.EVENT_LOCATION),
      "${CalendarContract.CalendarAlerts.STATE} = ? AND ${CalendarContract.CalendarAlerts.ALARM_TIME} <= ? AND ${CalendarContract.CalendarAlerts.BEGIN} >= ?",
      arrayOf(CalendarContract.CalendarAlerts.STATE_SCHEDULED.toString(), (now + 60_000).toString(), (now - 86_400_000).toString()),
      null
    )?.use { c ->
      while (c.moveToNext()) {
        val id = c.getLong(0)
        val whenText = if (c.getInt(3) == 1) "Todo el día" else java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.SHORT, java.text.DateFormat.SHORT).format(java.util.Date(c.getLong(2)))
        val place = c.getString(4)
        val open = PendingIntent.getActivity(
          context, 7001, Intent(Intent.ACTION_VIEW).setComponent(main(context)).putExtra(EXTRA_OPEN, true),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        @Suppress("DEPRECATION")
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
        manager.notify(
          (id % Int.MAX_VALUE).toInt(),
          builder.setSmallIcon(R.drawable.pyrohorns_calendar)
            .setContentTitle(c.getString(1) ?: "Evento")
            .setContentText(if (place.isNullOrEmpty()) whenText else "$whenText · $place")
            .setContentIntent(open)
            .setCategory(Notification.CATEGORY_EVENT)
            .setAutoCancel(true)
            .build()
        )
        runCatching {
          context.contentResolver.update(
            ContentUris.withAppendedId(CalendarContract.CalendarAlerts.CONTENT_URI, id),
            ContentValues().apply { put(CalendarContract.CalendarAlerts.STATE, CalendarContract.CalendarAlerts.STATE_FIRED) },
            null, null
          )
        }
      }
    }
  }
}

/** El sistema avisa aquí cuando toca recordar un evento (lo envía el almacén de calendarios de Android). */
class PyroHornsCalendarReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != CalendarContract.ACTION_EVENT_REMINDER) return
    runCatching { PyroHornsCalendar.notifyDue(context.applicationContext) }
  }
}
