package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import com.termux.terminal.TerminalSession
import com.termux.view.TerminalView
import com.termux.view.TerminalViewClient
import java.lang.ref.WeakReference

/**
 * v1 etapa 4d: la terminal en una ventana sobre otras apps, con la misma sesión. Se arrastra por la barra; «—» la reduce, «⤢»
 * cambia el tamaño y «✕» la cierra (lo que corre sigue). El teclado solo se lo queda mientras se toca la terminal.
 */
object PyroHornsFloating : TerminalViewClient {
  private var window: LinearLayout? = null
  private var terminal: TerminalView? = null
  private var params: WindowManager.LayoutParams? = null
  private var big = false

  /** «ok», o «permiso» tras abrir la pantalla para concederlo. */
  fun show(context: Context, distro: String, shareStorage: Boolean): String {
    val app = context.applicationContext
    if (!Settings.canDrawOverlays(app)) {
      app.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${app.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      return "permiso"
    }
    close(app)
    val manager = app.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val density = app.resources.displayMetrics.density
    fun dp(v: Int) = (v * density).toInt()

    val layout = WindowManager.LayoutParams(
      dp(320), WindowManager.LayoutParams.WRAP_CONTENT,
      if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
      WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      x = dp(16)
      y = dp(90)
      softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN
    }
    val root = object : LinearLayout(app) {
      override fun onTouchEvent(event: MotionEvent): Boolean {
        // Un toque fuera devuelve el teclado a la app de debajo.
        if (event.action == MotionEvent.ACTION_OUTSIDE) focus(manager, false)
        return super.onTouchEvent(event)
      }
    }
    root.orientation = LinearLayout.VERTICAL
    root.background = GradientDrawable().apply { setColor(Color.BLACK); cornerRadius = 14 * density; setStroke(dp(1), Color.parseColor("#F2701D")) }
    root.clipToOutline = true

    fun button(text: String, action: () -> Unit) = TextView(app).apply {
      this.text = text
      setTextColor(Color.WHITE)
      textSize = 14f
      setPadding(dp(14), dp(8), dp(14), dp(8))
      setOnClickListener { action() }
    }

    val view = TerminalView(app, null)
    val body = LinearLayout(app).apply { orientation = LinearLayout.VERTICAL }

    val bar = LinearLayout(app).apply { setBackgroundColor(Color.parseColor("#1B1B1F")) }
    val title = TextView(app).apply {
      text = "☰  $distro"
      setTextColor(Color.parseColor("#F2701D"))
      textSize = 13f
      setPadding(dp(12), dp(9), dp(12), dp(9))
    }
    var startX = 0f
    var startY = 0f
    var fromX = 0
    var fromY = 0
    title.setOnTouchListener { _, event ->
      when (event.action) {
        MotionEvent.ACTION_DOWN -> { startX = event.rawX; startY = event.rawY; fromX = layout.x; fromY = layout.y }
        MotionEvent.ACTION_MOVE -> {
          layout.x = fromX + (event.rawX - startX).toInt()
          layout.y = (fromY + (event.rawY - startY).toInt()).coerceAtLeast(0)
          window?.let { manager.updateViewLayout(it, layout) }
        }
      }
      true
    }
    bar.addView(title, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    bar.addView(button("—") { body.visibility = if (body.visibility == View.VISIBLE) View.GONE else View.VISIBLE; focus(manager, false) })
    bar.addView(button("⤢") {
      big = !big
      layout.width = dp(if (big) 360 else 320)
      view.layoutParams = view.layoutParams.apply { height = dp(if (big) 420 else 260) }
      window?.let { manager.updateViewLayout(it, layout) }
    })
    bar.addView(button("✕") { close(app) })

    view.setTerminalViewClient(this)
    view.setTextSize((11 * app.resources.displayMetrics.scaledDensity).toInt())
    view.setTypeface(Typeface.MONOSPACE)
    view.isFocusable = true
    view.isFocusableInTouchMode = true

    val keys = LinearLayout(app)
    val escape = "\u001b"
    for ((label, send) in listOf("ESC" to escape, "TAB" to "\t", "CTRL" to "", "↑" to "$escape[A", "↓" to "$escape[B", "←" to "$escape[D", "→" to "$escape[C")) {
      keys.addView(button(label) { if (label == "CTRL") PyroHornsShell.ctrl = !PyroHornsShell.ctrl else PyroHornsShell.session?.write(send) })
    }

    body.addView(view, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(if (big) 420 else 260)))
    body.addView(HorizontalScrollView(app).apply { addView(keys) })
    root.addView(bar)
    root.addView(body)

    manager.addView(root, layout)
    window = root
    terminal = view
    params = layout
    PyroHornsShell.floating = WeakReference(view)
    view.attachSession(PyroHornsShell.open(app, distro, shareStorage))
    return "ok"
  }

  private fun focus(manager: WindowManager, on: Boolean) {
    val root = window ?: return
    val layout = params ?: return
    val flag = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
    val next = if (on) layout.flags and flag.inv() else layout.flags or flag
    if (next == layout.flags) return
    layout.flags = next
    manager.updateViewLayout(root, layout)
  }

  fun close(context: Context) {
    val root = window ?: return
    (context.applicationContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(root)
    window = null
    terminal = null
    params = null
    PyroHornsShell.floating.clear()
  }

  override fun onSingleTapUp(e: MotionEvent?) {
    val view = terminal ?: return
    focus(view.context.getSystemService(Context.WINDOW_SERVICE) as WindowManager, true)
    view.requestFocus()
    view.postDelayed({ (view.context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(view, 0) }, 120)
  }

  override fun onScale(scale: Float) = 1.0f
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
  override fun logError(tag: String?, message: String?) { Log.e("PyroHornsTerminal", message ?: "") }
  override fun logWarn(tag: String?, message: String?) {}
  override fun logInfo(tag: String?, message: String?) {}
  override fun logDebug(tag: String?, message: String?) {}
  override fun logVerbose(tag: String?, message: String?) {}
  override fun logStackTraceWithMessage(tag: String?, message: String?, e: Exception?) { Log.e("PyroHornsTerminal", message, e) }
  override fun logStackTrace(tag: String?, e: Exception?) { Log.e("PyroHornsTerminal", "error", e) }
}
