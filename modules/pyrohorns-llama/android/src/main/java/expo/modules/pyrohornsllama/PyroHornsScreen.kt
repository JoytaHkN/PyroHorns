package expo.modules.pyrohornsllama

import android.app.assist.AssistContent
import android.app.assist.AssistStructure
import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * «Preguntar por la pantalla» (fase 4a, pedido el 2026-12-21; cubre AI Lens/Touch de Celia). Cuando el usuario llama al
 * asistente (gesto de esquina), Android entrega al asistente el contenido de la pantalla que tenía delante, igual que
 * Circle to Search o Gemini. Aquí solo se guarda el TEXTO (y el enlace si lo hay) en memoria unos minutos; no se guarda
 * en disco ni se envía a ningún sitio. Android lo controla con su propio interruptor «Usar texto de la pantalla»
 * (Ajustes → Apps predeterminadas → Asistente digital); si está apagado, llega vacío y la app lo dice.
 */
object PyroHornsScreen {
  @Volatile private var text: String = ""
  @Volatile private var at: Long = 0L
  private const val MAX_CHARS = 12000

  fun store(structure: AssistStructure?, content: AssistContent?) {
    val out = StringBuilder()
    if (structure != null) {
      for (i in 0 until structure.windowNodeCount) walk(structure.getWindowNodeAt(i).rootViewNode, out)
    }
    content?.webUri?.let { out.append("\nEnlace: ").append(it) }
    text = out.toString().take(MAX_CHARS).trim()
    at = System.currentTimeMillis()
  }

  private fun walk(node: AssistStructure.ViewNode, out: StringBuilder) {
    if (out.length > MAX_CHARS) return
    // Los campos de contraseña nunca se leen.
    val password = (node.inputType and 0x80) != 0 || (node.inputType and 0x10) != 0
    if (node.visibility == android.view.View.VISIBLE && !password) {
      val piece = node.text?.toString()?.trim().orEmpty().ifEmpty { node.contentDescription?.toString()?.trim().orEmpty() }
      if (piece.isNotEmpty()) out.append(piece).append('\n')
    }
    for (i in 0 until node.childCount) walk(node.getChildAt(i), out)
  }

  /** El texto de la última pantalla si es reciente; vacío si no hay o ya caducó. */
  fun latest(maxAgeMs: Long): String = if (System.currentTimeMillis() - at <= maxAgeMs) text else ""

  fun clear() {
    text = ""
    at = 0L
  }
}

class PyroHornsScreenModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PyroHornsScreen")
    Function("screenText") { maxAgeMs: Long -> PyroHornsScreen.latest(maxAgeMs) }
    Function("clearScreenText") { PyroHornsScreen.clear() }
    // Pasos dentro de otras apps por accesibilidad (4d). Devuelven false si el servicio no está encendido o no hay coincidencia.
    Function("uiTap") { text: String -> PyroHornsAccessibilityService.instance?.tapByText(text) ?: false }
    Function("uiType") { text: String -> PyroHornsAccessibilityService.instance?.typeText(text) ?: false }
    Function("uiBack") { PyroHornsAccessibilityService.instance?.goBack() ?: false }
    Function("uiTexts") { PyroHornsAccessibilityService.instance?.visibleTexts() ?: "" }
  }
}
