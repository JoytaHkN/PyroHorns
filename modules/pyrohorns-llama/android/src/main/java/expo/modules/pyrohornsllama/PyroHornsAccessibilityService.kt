package expo.modules.pyrohornsllama

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.delay

/**
 * Confirma en el Reloj de Huawei las alarmas que se le piden (elegido por el usuario el 2026-12-01). No escucha, no captura la
 * pantalla ni hace gestos: solo pulsa el ✓ del editor de alarmas justo después de pedir una.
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

  companion object {
    private const val CLOCK = "com.huawei.deskclock"
    /** El ✓ de la barra del editor; «icon1» es cancelar. */
    private const val SAVE_ID = "android:id/icon2"

    @Volatile var instance: PyroHornsAccessibilityService? = null
      private set
  }
}
