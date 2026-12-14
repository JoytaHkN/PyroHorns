package expo.modules.pyrohornsllama

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * Widget de notas para la pantalla de inicio: hasta 4 notas (las fijadas primero), un botón «＋» para una nota nueva y otro «☑» para una lista.
 * La app guarda aquí los títulos cada vez que cambian las notas; el widget solo los muestra. Si las notas tienen bloqueo, la app manda
 * `locked` y no se ve ningún título. Tocar una fila abre esa nota.
 */
class PyroHornsNotesWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) manager.updateAppWidget(id, build(context))
  }

  companion object {
    private const val PREFS = "pyrohorns-notes-widget"
    private val ROWS = intArrayOf(0, 1, 2, 3)

    /** `json`: {"locked":bool,"rows":[{"id":"…","text":"…"}]}. */
    fun save(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("data", json).apply()
      val manager = AppWidgetManager.getInstance(context)
      for (id in manager.getAppWidgetIds(ComponentName(context, PyroHornsNotesWidget::class.java))) manager.updateAppWidget(id, build(context))
    }

    private fun res(context: Context, name: String, type: String) = context.resources.getIdentifier(name, type, context.packageName)

    private fun open(context: Context, route: String, code: Int): PendingIntent? {
      val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        putExtra(PyroHornsWorkService.EXTRA_ROUTE, route)
      } ?: return null
      return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun build(context: Context): RemoteViews {
      val views = RemoteViews(context.packageName, res(context, "pyrohorns_notes_widget", "layout"))
      val data = runCatching { JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("data", null) ?: "{}") }.getOrDefault(JSONObject())
      val locked = data.optBoolean("locked", false)
      val rows = data.optJSONArray("rows") ?: JSONArray()
      for (i in ROWS) {
        val view = res(context, "pyrohorns_notes_row$i", "id")
        val row = if (!locked && i < rows.length()) rows.optJSONObject(i) else null
        if (row != null) {
          views.setViewVisibility(view, View.VISIBLE)
          views.setTextViewText(view, row.optString("text"))
          // Las ids de nota son del propio teléfono; la app las vuelve a comprobar al abrir el aviso.
          open(context, "/note?id=" + row.optString("id"), 7210 + i)?.let { views.setOnClickPendingIntent(view, it) }
        } else if (locked && i == 0) {
          views.setViewVisibility(view, View.VISIBLE)
          views.setTextViewText(view, "🔒 Notas bloqueadas")
          open(context, "/agenda", 7210)?.let { views.setOnClickPendingIntent(view, it) }
        } else if (!locked && rows.length() == 0 && i == 0) {
          views.setViewVisibility(view, View.VISIBLE)
          views.setTextViewText(view, "Aún no hay notas")
        } else {
          views.setViewVisibility(view, View.GONE)
        }
      }
      open(context, "/note", 7201)?.let { views.setOnClickPendingIntent(res(context, "pyrohorns_notes_add", "id"), it) }
      open(context, "/note?lista=1", 7202)?.let { views.setOnClickPendingIntent(res(context, "pyrohorns_notes_list", "id"), it) }
      open(context, "/agenda", 7203)?.let { views.setOnClickPendingIntent(res(context, "pyrohorns_notes_title", "id"), it) }
      return views
    }
  }
}
