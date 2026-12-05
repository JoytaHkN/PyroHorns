package expo.modules.pyrohornsllama

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import org.json.JSONArray
import org.json.JSONObject
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.AlarmClock
import android.provider.Settings
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.io.File
import java.io.FileOutputStream
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.coroutines.suspendCoroutine
import kotlinx.coroutines.delay

/**
 * Control automático de la Autoprueba (P45, elegido por el usuario). No escucha ni guarda nada por su cuenta: solo actúa
 * cuando la Autoprueba lo pide. Por defecto, solo en PyroHorns y en las apps que ella abre (Reloj, Calendario, Teléfono,
 * Ajustes e inicio); «en cualquier app» es una elección aparte. Nunca pulsa llamar.
 * Toques: en PyroHorns y, desde el 2026-12-01 (elegido por el usuario), el ✓ del editor de alarmas del Reloj de Huawei,
 * solo justo después de pedir una alarma.
 */
class PyroHornsAccessibilityService : AccessibilityService() {
  override fun onServiceConnected() {
    instance = this
  }

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

  override fun onInterrupt() {}

  private fun foreground(): String = rootInActiveWindow?.packageName?.toString().orEmpty()

  /**
   * Captura la pantalla en `path`. Con `external`, antes espera a que la otra app esté delante y después trae PyroHorns de
   * vuelta (pulsar «atrás» a ciegas dejaba las capturas corridas). Devuelve la app capturada, «skip:app» o «none».
   */
  suspend fun capture(path: String, delayMs: Long, everywhere: Boolean, external: Boolean): String {
    // Las esperas son nativas: los temporizadores de JavaScript no corren con la app en segundo plano.
    // «systemui» aparece un instante durante la transición: no cuenta como la otra app.
    val other = { app: String -> app.isNotEmpty() && app != packageName && app != "com.android.systemui" }
    if (external && !waitFor(6000, other)) return "none"
    delay(delayMs)
    if (external && !waitFor(3000, other)) return "none"
    val app = foreground()
    try {
      if (!everywhere && app !in allowed(this)) return "skip:$app"
      screenshot(path)
      return app
    } finally {
      if (external) returnToApp()
    }
  }

  private suspend fun waitFor(limitMs: Long, done: (String) -> Boolean): Boolean {
    var waited = 0L
    while (!done(foreground())) {
      if (waited >= limitMs) return false
      delay(200)
      waited += 200
    }
    return true
  }

  private suspend fun returnToApp() {
    val intent = packageManager.getLaunchIntentForPackage(packageName) ?: return
    startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
    if (!waitFor(5000) { it == packageName }) performGlobalAction(GLOBAL_ACTION_BACK)
  }

  @SuppressLint("NewApi")
  private suspend fun screenshot(path: String) {
    check(Build.VERSION.SDK_INT >= 30) { "Capturar pide Android 11 o superior." }
    suspendCoroutine { done ->
      takeScreenshot(Display.DEFAULT_DISPLAY, mainExecutor, object : TakeScreenshotCallback {
        override fun onSuccess(result: ScreenshotResult) {
          try {
            val full = Bitmap.wrapHardwareBuffer(result.hardwareBuffer, result.colorSpace)!!.copy(Bitmap.Config.ARGB_8888, false)
            val small = Bitmap.createScaledBitmap(full, full.width / 2, full.height / 2, true)
            val file = File(path)
            file.parentFile?.mkdirs()
            FileOutputStream(file).use { small.compress(Bitmap.CompressFormat.PNG, 100, it) }
            done.resume(Unit)
          } catch (e: Exception) {
            done.resumeWithException(e)
          } finally {
            result.hardwareBuffer.close()
          }
        }

        override fun onFailure(errorCode: Int) {
          done.resumeWithException(IllegalStateException("Android no dio la captura (código $errorCode)."))
        }
      })
    }
  }

  /**
   * Abre el editor de alarmas con `open` y pulsa su ✓. Solo actúa si delante está la pantalla de edición de la alarma del
   * Reloj de Huawei (por su selector de hora). Devuelve «guardada», «sin_editor», «sin_boton» o «no_cerro».
   */
  suspend fun confirmAlarm(open: () -> Unit): String {
    val fromApp = foreground() == packageName
    open()
    if (!waitFor(5000) { alarmEditor() != null }) return "sin_editor"
    delay(500) // la pantalla aún se está animando
    var node: AccessibilityNodeInfo? = alarmEditor()?.findAccessibilityNodeInfosByViewId(SAVE_ID)?.firstOrNull()
    while (node != null && !node.isClickable) node = node.parent
    if (node?.performAction(AccessibilityNodeInfo.ACTION_CLICK) != true) return "sin_boton"
    if (!waitFor(3000) { alarmEditor() == null }) return "no_cerro"
    if (fromApp) returnToApp() // si se pidió dentro de PyroHorns, se vuelve a donde estaba
    return "guardada"
  }

  private fun alarmEditor(): AccessibilityNodeInfo? {
    val root = rootInActiveWindow ?: return null
    if (root.packageName?.toString() != CLOCK) return null
    return root.takeIf { it.findAccessibilityNodeInfosByViewId("$CLOCK:id/alarm_timePicker").isNotEmpty() }
  }

  /** Toca el elemento de PyroHorns con ese texto o descripción. */
  fun click(label: String): Boolean {
    val root = rootInActiveWindow ?: return false
    if (root.packageName?.toString() != packageName) return false
    var node: AccessibilityNodeInfo? = find(root, label)
    while (node != null && !node.isClickable) node = node.parent
    return node?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
  }

  /** P97: lo que se ve en PyroHorns (texto o descripción, posición y si se puede escribir), para las casillas de pantalla. */
  fun nodes(): String {
    val root = rootInActiveWindow ?: return "[]"
    if (root.packageName?.toString() != packageName) return "[]"
    val out = JSONArray()
    fun walk(n: AccessibilityNodeInfo, depth: Int) {
      if (depth > 60 || out.length() > 600) return
      val label = (n.contentDescription ?: n.text)?.toString()
      if (!label.isNullOrBlank() && n.isVisibleToUser) {
        val r = Rect()
        n.getBoundsInScreen(r)
        out.put(JSONObject().put("t", label.take(120)).put("x", r.left).put("y", r.top).put("w", r.width()).put("h", r.height())
          .put("e", n.isEditable))
      }
      for (i in 0 until n.childCount) n.getChild(i)?.let { walk(it, depth + 1) }
    }
    walk(root, 0)
    return out.toString()
  }

  /** P97: escribe en el campo de PyroHorns con esa descripción (p. ej. «Mensaje»). */
  fun setText(label: String, text: String): Boolean {
    val root = rootInActiveWindow ?: return false
    if (root.packageName?.toString() != packageName) return false
    val node = find(root, label) ?: return false
    val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
    return node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
  }

  /** P97: toques en un punto de PyroHorns (count = 2 es un doble toque). Fuera de la app no hace nada. */
  suspend fun tap(x: Float, y: Float, count: Int): Boolean {
    val root = rootInActiveWindow ?: return false
    if (root.packageName?.toString() != packageName) return false
    val builder = GestureDescription.Builder()
    for (i in 0 until count.coerceIn(1, 3)) {
      val path = Path().apply { moveTo(x, y) }
      builder.addStroke(GestureDescription.StrokeDescription(path, i * 120L, 40L))
    }
    return suspendCoroutine { cont ->
      val ok = dispatchGesture(builder.build(), object : GestureResultCallback() {
        override fun onCompleted(gestureDescription: GestureDescription?) = cont.resume(true)
        override fun onCancelled(gestureDescription: GestureDescription?) = cont.resume(false)
      }, null)
      if (!ok) cont.resume(false)
    }
  }

  private fun find(node: AccessibilityNodeInfo, label: String): AccessibilityNodeInfo? {
    if (node.contentDescription?.toString() == label || node.text?.toString() == label) return node
    for (i in 0 until node.childCount) {
      val found = node.getChild(i)?.let { find(it, label) }
      if (found != null) return found
    }
    return null
  }

  companion object {
    private const val CLOCK = "com.huawei.deskclock"
    /** El ✓ de la barra del editor; «icon1» es cancelar. */
    private const val SAVE_ID = "android:id/icon2"

    @Volatile var instance: PyroHornsAccessibilityService? = null
      private set

    /** Esta app y las que abre la Autoprueba en este teléfono. */
    private fun allowed(context: Context): Set<String> {
      val intents = listOf(
        Intent(Intent.ACTION_DIAL),
        Intent(AlarmClock.ACTION_SHOW_ALARMS),
        Intent(Intent.ACTION_VIEW, Uri.parse("content://com.android.calendar/time/0")),
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME),
        Intent(Settings.ACTION_SETTINGS),
      )
      val others = intents.mapNotNull {
        context.packageManager.resolveActivity(it, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
      }
      return (others + context.packageName).toSet()
    }
  }
}
