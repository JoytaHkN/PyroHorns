package expo.modules.pyrohornsllama

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Typeface
import android.util.Log
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.inputmethod.InputMethodManager
import com.termux.terminal.TerminalSession
import com.termux.terminal.TerminalSessionClient
import com.termux.view.TerminalView
import com.termux.view.TerminalViewClient
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel
import org.json.JSONArray

private const val TAG = "PyroHornsTerminal"

/** La sesión vive aunque se salga de la pantalla: lo que está corriendo sigue. */
object PyroHornsShell : TerminalSessionClient {
  /** Una sesión por sistema. */
  private val sessions = mutableMapOf<String, TerminalSession>()
  /** La que se está viendo: ahí van las teclas. */
  var current = "debian"
  val session: TerminalSession? get() = sessions[current]
  var view = WeakReference<TerminalView>(null)
  /** La de la ventana flotante, si está abierta. */
  var floating = WeakReference<TerminalView>(null)
  @Volatile var ctrl = false
  /** ALT pegajoso, como CTRL: vale para la siguiente tecla del teclado. */
  @Volatile var alt = false
  /** Lo que se escribirá en una sesión cuando se abra (clave «sistema» o «sistema#proyecto»). */
  private val queued = mutableMapOf<String, String>()

  /** Las direcciones web que se ven en la terminal, con las líneas partidas ya unidas (las últimas 8). */
  fun links(): String {
    val text = session?.emulator?.screen?.transcriptText ?: return "[]"
    val found = Regex("https?://[^\\s\"'<>)\\]]+").findAll(text).map { it.value.trimEnd('.', ',', ';') }.toList().takeLast(8)
    return JSONArray(found).toString()
  }

  fun queue(key: String, text: String) {
    // Con la sesión ya abierta se escribe en ella: antes la orden se descartaba sin avisar.
    val running = sessions[key]?.takeIf { it.isRunning }
    if (running != null) running.write(text) else queued[key] = text
  }

  fun open(context: Context, distro: String, shareStorage: Boolean): TerminalSession {
    current = distro
    appContext = context.applicationContext
    sessions[distro]?.let {
      if (it.isRunning) {
        keepAlive(true)
        return it
      }
    }
    val (program, args, env) = PyroHornsLinux.command(context.applicationContext, distro.substringBefore('#'), shareStorage)
    return TerminalSession(program, PyroHornsLinux.workspace(context).path, args, env, 2000, this).also {
      sessions[distro] = it
      keepAlive(true)
    }
  }

  fun close(distro: String) {
    sessions.remove(distro)?.finishIfRunning()
    keepAlive(false)
  }

  /** P108: «Cerrar» y el cierre automático terminan todas las sesiones. */
  fun closeAll() {
    val all = sessions.values.toList()
    sessions.clear()
    all.forEach { runCatching { it.finishIfRunning() } }
    keepAlive(false)
  }

  /** Para avisar al registro de trabajo sin pedir el contexto en cada llamada. */
  @Volatile private var appContext: Context? = null
  /** Última renovación del tope de la terminal (elapsedRealtime). */
  private var renewedAt = 0L

  /**
   * P108: con una sesión abierta la app no se cierra sola y sigue con el teléfono bloqueado («Terminal abierta» en el aviso).
   * Tope de 24 h que se renueva al abrirla y, cada 10 min como mucho, cuando la terminal escribe algo: una sesión olvidada y
   * quieta suelta la CPU al día. `force` renueva ya (al abrirla) o recalcula al cerrar una.
   */
  private fun keepAlive(force: Boolean) {
    val context = appContext ?: return
    val anyRunning = sessions.values.any { it.isRunning }
    if (!anyRunning) {
      renewedAt = 0L
      PyroHornsKeep.release(context, KEEP_KEY)
      return
    }
    val now = android.os.SystemClock.elapsedRealtime()
    if (!force && renewedAt != 0L && now - renewedAt < RENEW_MS) return
    renewedAt = now
    PyroHornsKeep.hold(context, KEEP_KEY, "Terminal abierta", "", true, 0L)
  }

  private const val KEEP_KEY = "terminal"
  private const val RENEW_MS = 10 * 60 * 1000L

  /** Deja el texto escrito sin pulsar Intro. Varias líneas van a un archivo, para que no se ejecuten una a una al pegarlas. */
  fun paste(context: Context, text: String) {
    val clean = text.trimEnd()
    val line = if (clean.contains('\n')) {
      java.io.File(PyroHornsLinux.workspace(context), "pegado.sh").writeText(clean + "\n")
      "sh /workspace/pegado.sh"
    } else {
      clean
    }
    // Va a la pestaña de Debian que se estaba viendo.
    val target = if (current.startsWith("debian")) current else "debian"
    val running = sessions[target]?.takeIf { it.isRunning }
    if (running != null) running.write(line) else queued[target] = line
  }

  /** La terminal ya tiene tamaño: se escribe lo que esperaba. */
  fun flush() {
    queued.remove(current)?.let { session?.write(it) }
  }

  private fun redraw() {
    view.get()?.onScreenUpdated()
    floating.get()?.onScreenUpdated()
  }

  override fun onTextChanged(changedSession: TerminalSession) {
    redraw()
    keepAlive(false)
  }

  override fun onTitleChanged(changedSession: TerminalSession) {}
  override fun onSessionFinished(finishedSession: TerminalSession) {
    redraw()
    keepAlive(false)
  }

  override fun onCopyTextToClipboard(session: TerminalSession, text: String) {
    val v = view.get() ?: return
    (v.context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("terminal", text))
  }

  override fun onPasteTextFromClipboard(session: TerminalSession) {
    val v = view.get() ?: return
    val clip = (v.context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).primaryClip
    clip?.getItemAt(0)?.coerceToText(v.context)?.let { session.write(it.toString()) }
  }

  override fun onBell(session: TerminalSession) {}
  override fun onColorsChanged(session: TerminalSession) {}
  override fun onTerminalCursorStateChange(state: Boolean) {}
  override fun getTerminalCursorStyle(): Int? = null
  override fun logError(tag: String?, message: String?) { Log.e(TAG, message ?: "") }
  override fun logWarn(tag: String?, message: String?) { Log.w(TAG, message ?: "") }
  override fun logInfo(tag: String?, message: String?) {}
  override fun logDebug(tag: String?, message: String?) {}
  override fun logVerbose(tag: String?, message: String?) {}
  override fun logStackTraceWithMessage(tag: String?, message: String?, e: Exception?) { Log.e(TAG, message, e) }
  override fun logStackTrace(tag: String?, e: Exception?) { Log.e(TAG, "error", e) }
}

class PyroHornsTerminalView(context: Context, appContext: AppContext) : ExpoView(context, appContext), TerminalViewClient {
  override val shouldUseAndroidLayout = true
  private val terminal = TerminalView(context, null)
  private var fontSize = (13 * context.resources.displayMetrics.scaledDensity).toInt()
  var shareStorage: Boolean? = null
  var distro: String? = null

  init {
    terminal.setTerminalViewClient(this)
    terminal.setTextSize(fontSize)
    terminal.setTypeface(Typeface.MONOSPACE)
    terminal.isFocusable = true
    terminal.isFocusableInTouchMode = true
    terminal.keepScreenOn = true
    addView(terminal, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    // Con el teclado abierto la terminal cambia de alto: se vuelve a medir y se avisa a la sesión de cuántas filas caben, para que las
    // últimas líneas (la barra de estado de Claude Code, por ejemplo) queden dentro de lo que se ve.
    addOnLayoutChangeListener { _, l, t, r, b, _, _, _, _ ->
      val w = r - l
      val h = b - t
      if (w > 0 && h > 0) {
        terminal.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
        terminal.layout(0, 0, w, h)
        terminal.post { terminal.updateSize() }
      }
    }
  }

  /** Tamaño de la letra en sp: más chica caben más filas y columnas. */
  fun applyTextSize(sp: Int) {
    fontSize = (sp.coerceIn(6, 28) * context.resources.displayMetrics.scaledDensity).toInt()
    terminal.setTextSize(fontSize)
  }

  /** Se abre cuando ya se sabe qué puede ver (llega como propiedad). */
  fun start() {
    val share = shareStorage ?: return
    val system = distro ?: return
    if (!PyroHornsLinux.installed(context, system.substringBefore('#'))) return
    PyroHornsShell.view = WeakReference(terminal)
    terminal.attachSession(PyroHornsShell.open(context, system, share))
    terminal.onScreenUpdated()
  }

  private fun showKeyboard() {
    terminal.requestFocus()
    (context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(terminal, 0)
  }

  override fun onScale(scale: Float): Float {
    if (scale < 0.9f || scale > 1.1f) {
      fontSize = (fontSize + if (scale > 1f) 2 else -2).coerceIn(14, 72)
      terminal.setTextSize(fontSize)
      return 1.0f
    }
    return scale
  }

  override fun onSingleTapUp(e: MotionEvent?) = showKeyboard()
  override fun shouldBackButtonBeMappedToEscape() = false
  override fun shouldEnforceCharBasedInput() = true
  override fun shouldUseCtrlSpaceWorkaround() = false
  override fun isTerminalViewSelected() = true
  override fun copyModeChanged(copyMode: Boolean) {}
  override fun onKeyDown(keyCode: Int, e: KeyEvent?, session: TerminalSession?) = false
  override fun onKeyUp(keyCode: Int, e: KeyEvent?) = false
  override fun onLongPress(event: MotionEvent?) = false
  override fun readControlKey(): Boolean = PyroHornsShell.ctrl.also { PyroHornsShell.ctrl = false }
  override fun readAltKey(): Boolean = PyroHornsShell.alt.also { PyroHornsShell.alt = false }
  override fun readShiftKey() = false
  override fun readFnKey() = false
  override fun onCodePoint(codePoint: Int, ctrlDown: Boolean, session: TerminalSession?) = false
  override fun onEmulatorSet() = PyroHornsShell.flush()
  override fun logError(tag: String?, message: String?) { Log.e(TAG, message ?: "") }
  override fun logWarn(tag: String?, message: String?) { Log.w(TAG, message ?: "") }
  override fun logInfo(tag: String?, message: String?) {}
  override fun logDebug(tag: String?, message: String?) {}
  override fun logVerbose(tag: String?, message: String?) {}
  override fun logStackTraceWithMessage(tag: String?, message: String?, e: Exception?) { Log.e(TAG, message, e) }
  override fun logStackTrace(tag: String?, e: Exception?) { Log.e(TAG, "error", e) }
}

class PyroHornsTerminalModule : Module() {
  private fun ctx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /**
   * Lo que corre dentro de Linux y puede tardar minutos (un comando, instalar, arrancar un agente) va en un hilo propio. Expo atiende
   * todas las funciones asíncronas de la app en uno solo: ahí, un comando largo (la actualización de Finanzas con Claude Code, hasta
   * 15 min) hacía esperar a todo lo demás, también a recoger lo que comparte otra app (un enlace de Instagram tardaba lo que tardara el
   * comando). Arrancar agentes, OpenCode e instalar siguen una tras otra, como antes; `linuxRun` va en su propio pool
   * (`PyroHornsThreads.linuxRun`): cada orden es un proceso aparte y la de Finanzas no debe hacer esperar a las demás.
   */
  private val linuxThread = Executors.newSingleThreadExecutor { Thread(it, "PyroHorns.linux").apply { isDaemon = true } }.asCoroutineDispatcher()
  private val linuxQueue = CoroutineScope(SupervisorJob() + linuxThread)

  override fun definition() = ModuleDefinition {
    Name("PyroHornsTerminal")
    Events("onAgent")
    OnCreate {
      PyroHornsAgent.listener = { event -> sendEvent("onAgent", event) }
      appContext.reactContext?.let { context -> Thread { PyroHornsLinux.removeRetired(context) }.start() }
    }
    OnDestroy {
      linuxQueue.cancel()
      linuxThread.close()
    }
    AsyncFunction("agentStart") { id: String, script: String, share: Boolean -> PyroHornsAgent.start(ctx(), id, script, share) }.runOnQueue(linuxQueue)
    Function("agentSend") { id: String, line: String -> PyroHornsAgent.send(id, line) }
    Function("agentSendRaw") { id: String, text: String -> PyroHornsAgent.sendRaw(id, text) }
    Function("agentRunning") { id: String -> PyroHornsAgent.running(id) }
    Function("agentStop") { id: String -> PyroHornsAgent.stop(id) }
    Function("cliInstalled") { id: String -> PyroHornsAgy.cliInstalled(ctx(), id) }
    Function("agyPrepare") { workspace: String? -> PyroHornsAgy.prepare(ctx(), workspace) }
    Function("agyHasToken") { PyroHornsAgy.hasToken(ctx()) }
    Function("agyLogout") { PyroHornsAgy.logout(ctx()) }
    AsyncFunction("openCodeStart") { share: Boolean, dataHome: String? -> PyroHornsOpenCode.start(ctx(), share, dataHome) }.runOnQueue(linuxQueue)
    Function("openCodeStatus") { PyroHornsOpenCode.status() }
    Function("openCodeStop") { PyroHornsOpenCode.stop() }
    Function("openCodeConfig") { json: String -> PyroHornsOpenCode.setConfig(json) }

    Function("linuxState") { distro: String ->
      PyroHornsLinux.removeAlpine(ctx())
      mapOf("supported" to PyroHornsLinux.supported(ctx()), "installed" to PyroHornsLinux.installed(ctx(), distro), "workspace" to PyroHornsLinux.workspace(ctx()).path)
    }
    AsyncFunction("linuxRun") { script: String, shareStorage: Boolean, seconds: Int -> PyroHornsLinux.run(ctx(), script, shareStorage, seconds) }.runOnQueue(PyroHornsThreads.linuxRun)
    Function("terminalPaste") { text: String -> PyroHornsShell.paste(ctx(), text) }
    Function("terminalQueue") { key: String, text: String -> PyroHornsShell.queue(key, text) }
    AsyncFunction("linuxInstall") { distro: String, archive: String -> PyroHornsLinux.install(ctx(), distro, archive) }.runOnQueue(linuxQueue)
    Function("terminalWrite") { text: String -> PyroHornsShell.session?.write(text) }
    Function("terminalLinks") { PyroHornsShell.links() }
    Function("terminalAlt") { PyroHornsShell.alt = !PyroHornsShell.alt; PyroHornsShell.alt }
    Function("terminalCtrl") { PyroHornsShell.ctrl = !PyroHornsShell.ctrl; PyroHornsShell.ctrl }
    Function("terminalClose") { distro: String -> PyroHornsShell.close(distro) }
    AsyncFunction("terminalFloat") { distro: String, share: Boolean -> PyroHornsFloating.show(ctx(), distro, share) }.runOnQueue(Queues.MAIN)
    AsyncFunction("terminalUnfloat") { PyroHornsFloating.close(ctx()) }.runOnQueue(Queues.MAIN)

    View(PyroHornsTerminalView::class) {
      Prop("distro") { view: PyroHornsTerminalView, distro: String -> view.distro = distro }
      Prop("shareStorage") { view: PyroHornsTerminalView, share: Boolean -> view.shareStorage = share }
      Prop("textSize") { view: PyroHornsTerminalView, sp: Int -> view.applyTextSize(sp) }
      OnViewDidUpdateProps { view: PyroHornsTerminalView -> view.start() }
    }
  }
}
