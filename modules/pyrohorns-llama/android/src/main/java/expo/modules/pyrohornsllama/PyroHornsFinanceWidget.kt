package expo.modules.pyrohornsllama

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/**
 * Widget de la pantalla de inicio: lo gastado hoy, el saldo de tus cuentas y un botón para anotar. La app guarda los textos (ya
 * formateados, o en puntos si se ocultan los saldos) cada vez que cambian los movimientos; el widget solo los muestra.
 */
class PyroHornsFinanceWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) manager.updateAppWidget(id, build(context))
  }

  companion object {
    private const val PREFS = "pyrohorns-finance-widget"

    fun save(context: Context, spent: String, balance: String, day: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("spent", spent).putString("balance", balance).putString("day", day).apply()
      val manager = AppWidgetManager.getInstance(context)
      for (id in manager.getAppWidgetIds(ComponentName(context, PyroHornsFinanceWidget::class.java))) manager.updateAppWidget(id, build(context))
    }

    private fun res(context: Context, name: String, type: String) = context.resources.getIdentifier(name, type, context.packageName)

    private fun build(context: Context): RemoteViews {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val views = RemoteViews(context.packageName, res(context, "pyrohorns_finance_widget", "layout"))
      views.setTextViewText(res(context, "pyrohorns_widget_day", "id"), prefs.getString("day", "Hoy") ?: "Hoy")
      views.setTextViewText(res(context, "pyrohorns_widget_spent", "id"), prefs.getString("spent", "—") ?: "—")
      views.setTextViewText(res(context, "pyrohorns_widget_balance", "id"), prefs.getString("balance", "") ?: "")
      val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        putExtra(PyroHornsWorkService.EXTRA_ROUTE, "/finanzas")
      }
      if (open != null) {
        val tap = PendingIntent.getActivity(context, 7101, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        views.setOnClickPendingIntent(res(context, "pyrohorns_widget_root", "id"), tap)
        views.setOnClickPendingIntent(res(context, "pyrohorns_widget_add", "id"), tap)
      }
      return views
    }
  }
}
