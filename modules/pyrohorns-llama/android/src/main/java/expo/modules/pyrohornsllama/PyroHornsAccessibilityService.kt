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

  // --- Pasos dentro de otras apps (fase 4d, pedido el 2026-12-21). Solo cuando el usuario lanza una rutina o tarea suya. ---

  /** Busca por texto visible o descripción (sin mayúsculas) y pulsa el primer elemento que se pueda tocar. */
  fun tapByText(text: String): Boolean {
    val root = rootInActiveWindow ?: return false
    val wanted = text.trim().lowercase()
    if (wanted.isEmpty()) return false
    val found = mutableListOf<AccessibilityNodeInfo>()
    collect(root, wanted, found)
    for (node in found) {
      var target: AccessibilityNodeInfo? = node
      while (target != null && !target.isClickable) target = target.parent
      if (target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return true
    }
    return false
  }

  private fun collect(node: AccessibilityNodeInfo, wanted: String, out: MutableList<AccessibilityNodeInfo>) {
    if (out.size >= 20) return
    val label = (node.text?.toString() ?: node.contentDescription?.toString() ?: "").lowercase()
    if (label.isNotEmpty() && label.contains(wanted) && !node.isPassword) out.add(node)
    for (i in 0 until node.childCount) node.getChild(i)?.let { collect(it, wanted, out) }
  }

  /** Escribe en el campo con foco; si no hay, en el primer campo editable. Nunca en campos de contraseña. */
  fun typeText(value: String): Boolean {
    val root = rootInActiveWindow ?: return false
    val field = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable && !it.isPassword } ?: firstEditable(root) ?: return false
    val args = android.os.Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value) }
    return field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
  }

  private fun firstEditable(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
    if (node.isEditable && !node.isPassword) return node
    for (i in 0 until node.childCount) node.getChild(i)?.let { child -> firstEditable(child)?.let { return it } }
    return null
  }

  fun goBack(): Boolean = performGlobalAction(GLOBAL_ACTION_BACK)

  /** Textos visibles de la pantalla de delante (sin contraseñas), para decidir el siguiente paso. */
  fun visibleTexts(): String {
    val out = StringBuilder()
    fun walk(n: AccessibilityNodeInfo) {
      if (out.length > 4000) return
      if (!n.isPassword) (n.text ?: n.contentDescription)?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { out.append(it).append('\n') }
      for (i in 0 until n.childCount) n.getChild(i)?.let { walk(it) }
    }
    rootInActiveWindow?.let { walk(it) }
    return out.toString()
  }

  companion object {
    private const val CLOCK = "com.huawei.deskclock"
    /** El ✓ de la barra del editor; «icon1» es cancelar. */
    private const val SAVE_ID = "android:id/icon2"

    @Volatile var instance: PyroHornsAccessibilityService? = null
      private set
  }
}
