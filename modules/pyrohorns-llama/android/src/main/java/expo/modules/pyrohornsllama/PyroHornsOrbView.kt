package expo.modules.pyrohornsllama

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Rect
import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.view.Choreographer
import android.view.TextureView
import android.view.View
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin

/** Qué dibujó de verdad cada tamaño del orbe: lo lee la Autoprueba, porque en el móvil llegó a salir cortado. */
object OrbStatus {
  private val lines = java.util.concurrent.ConcurrentHashMap<Int, String>()

  /** P50: los sucesos del orbe van también al Diagnóstico (lo pone el módulo al arrancar). */
  @Volatile var sink: ((String) -> Unit)? = null

  fun report(size: Int, text: String) {
    if (lines.put(size, text) != text) log("estado $text")
  }

  fun log(text: String) {
    runCatching { sink?.invoke("orbe $text") }
  }

  fun text(): String = lines.toSortedMap().values.joinToString("\n")
}

/** Los cuatro colores del orbe (los del tema elegido). Se guardan para que el asistente de fuera use los mismos. */
object OrbColors {
  private const val PREFS = "pyrohorns_orbe"
  // Plasma, el de siempre.
  @Volatile var values = floatArrayOf(1.00f, 0.20f, 0.40f, 1.00f, 0.60f, 0.00f, 1.00f, 0.80f, 0.00f, 1.00f, 0.36f, 0.16f)
    private set

  private fun parse(colors: List<String>) {
    if (colors.size != 4) return
    val out = FloatArray(12)
    for ((i, hex) in colors.withIndex()) {
      val v = android.graphics.Color.parseColor(hex)
      out[i * 3] = android.graphics.Color.red(v) / 255f
      out[i * 3 + 1] = android.graphics.Color.green(v) / 255f
      out[i * 3 + 2] = android.graphics.Color.blue(v) / 255f
    }
    values = out
  }

  fun load(context: Context) {
    val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("colores", null) ?: return
    runCatching { parse(saved.split(",")) }
  }

  fun set(context: Context, colors: List<String>) {
    runCatching {
      parse(colors)
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("colores", colors.joinToString(",")).apply()
    }
  }
}

/** Volumen del micrófono (0..1) mientras se escucha; el orbe lo lee sin pasar por JavaScript. */
object OrbMic {
  @Volatile var level = 0f
}

/**
 * Orbe de cristal con ondas de luz (P40). Se dibuja con OpenGL ES 2.0 en su propio hilo, así no se traba mientras el modelo
 * genera. Estados: idle, listening, thinking, speaking.
 */
class PyroHornsOrbView(context: Context, appContext: AppContext) : ExpoView(context, appContext), TextureView.SurfaceTextureListener {

  private var renderer: OrbRenderer? = null
  private var texture: TextureView? = null
  private var picture: OrbPicture? = null

  /** P64: franja en vez de esfera. Se fija antes de que exista la superficie. */
  var band = false

  var state = "idle"
    set(value) {
      field = value
      renderer?.state = value
    }

  // Diagnóstico (P50): cuántas imágenes llegan de verdad a la pantalla, y dónde está la vista.
  private var shown = 0
  private var reported = 0L

  init {
    OrbColors.load(context)
  }

  // React Native coloca esta vista; el dibujo ocupa siempre todo su hueco. Con la colocación de Android el orbe salía
  // desplazado o cortado cuando el resto de la pantalla cambiaba de tamaño.
  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    val width = right - left
    val height = bottom - top
    if (width <= 0 || height <= 0) return
    // El orbe pequeño se pinta como una imagen normal: con TextureView, el Huawei lo componía a medias (solo una cuña)
    // aunque se dibujaba bien. Los grandes y la franja siguen en TextureView, que copia menos.
    val small = !band && min(width, height) <= SMALL_PX
    if (small) {
      val view = picture ?: OrbPicture(context).also {
        picture = it
        addView(it, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
      }
      view.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
      view.layout(0, 0, width, height)
      startPicture(min(width, height))
    } else {
      val view = texture ?: TextureView(context).also {
        texture = it
        it.isOpaque = false
        it.surfaceTextureListener = this
        addView(it, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
      }
      view.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
      view.layout(0, 0, width, height)
    }
  }

  private fun startPicture(size: Int) {
    renderer?.let {
      it.resize(size)
      return
    }
    OrbStatus.report(size, "creado $size px")
    OrbStatus.log("imagen ${size}x$size estado=$state visible=${windowVisibility == View.VISIBLE}")
    renderer = OrbRenderer(null, size, false) { frame ->
      post {
        picture?.show(frame)
        counted(frame.width, frame.height)
      }
    }.also {
      it.state = state
      it.visible = windowVisibility == View.VISIBLE
      it.start()
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    // Al volver a la pantalla (sin cambiar de tamaño) no hay onLayout que lo arranque.
    val view = picture
    if (view != null && renderer == null && view.width > 0) startPicture(min(view.width, view.height))
  }

  override fun onDetachedFromWindow() {
    if (picture != null) {
      renderer?.quit()
      renderer = null
    }
    super.onDetachedFromWindow()
  }

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
    // Se dibuja al tamaño real de la vista: reducir la superficie (más de 600 px) dejaba los orbes grandes sin verse.
    val size = min(width, height).coerceAtLeast(1)
    OrbStatus.report(size, "creado $size px")
    OrbStatus.log("superficie ${width}x$height estado=$state visible=${windowVisibility == View.VISIBLE}")
    renderer = OrbRenderer(surface, size, band, null).also {
      it.state = state
      it.visible = windowVisibility == View.VISIBLE
      it.start()
    }
  }

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
    renderer?.resize(min(width, height).coerceAtLeast(1))
  }

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
    val current = renderer ?: return true
    OrbStatus.log("superficie destruida ${width}x$height")
    renderer = null
    current.quit()
    // La libera el hilo de dibujo, después de soltar OpenGL.
    return false
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = counted(width, height)

  private fun counted(w: Int, h: Int) {
    shown++
    val now = SystemClock.elapsedRealtime()
    if (now - reported < 5000) return
    if (reported > 0) {
      val at = IntArray(2)
      getLocationOnScreen(at)
      OrbStatus.log("visto ${w}x$h en ${at[0]},${at[1]} imagenes=$shown alfa=$alpha visible=${isShown} estado=$state")
    }
    shown = 0
    reported = now
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    renderer?.visible = visibility == View.VISIBLE
  }

  companion object {
    private const val SMALL_PX = 420
  }
}

/** Pinta el último fotograma del orbe. OpenGL entrega las filas de abajo arriba: se voltea al dibujar. */
private class OrbPicture(context: Context) : View(context) {
  private var frame: Bitmap? = null

  fun show(bitmap: Bitmap) {
    frame = bitmap
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    val bitmap = frame ?: return
    canvas.save()
    canvas.scale(1f, -1f, width / 2f, height / 2f)
    canvas.drawBitmap(bitmap, null, Rect(0, 0, width, height), null)
    canvas.restore()
  }
}

private class OrbRenderer(
  /** Null: se dibuja fuera de pantalla y cada fotograma se entrega a `onFrame`. */
  private val surface: SurfaceTexture?,
  private var size: Int,
  private val band: Boolean,
  private val onFrame: ((Bitmap) -> Unit)?,
) : Choreographer.FrameCallback {
  // Dos imágenes que se turnan: mientras la pantalla pinta una, se llena la otra.
  private val bitmaps = arrayOfNulls<Bitmap>(2)
  private var turn = 0
  private var pixels: ByteBuffer? = null
  private var uColors = IntArray(4)
  private val thread = HandlerThread("pyrohorns-orb")
  private lateinit var handler: Handler

  // «paused»: la vista está tapada o fuera de pantalla; no se dibuja, para no restarle fuerza al modelo.
  @Volatile var state = "idle"
    set(value) {
      val resumed = field == "paused" && value != "paused"
      field = value
      if (resumed && this::handler.isInitialized) handler.post { schedule() }
    }

  @Volatile var visible = true
    set(value) {
      val resumed = value && !field
      field = value
      if (resumed && this::handler.isInitialized) handler.post { schedule() }
    }

  private var display = EGL14.EGL_NO_DISPLAY
  private var context = EGL14.EGL_NO_CONTEXT
  private var window = EGL14.EGL_NO_SURFACE
  private var uRes = 0
  private var uPhase = 0
  private var uSpin = 0
  private var uLevel = 0
  private var uThink = 0
  private var ready = false
  private var scheduled = false
  private var last = 0L
  private var frames = 0
  private var checked = 0
  private var tick = 0
  // Reconstrucciones tras un fallo de dibujo o una imagen en blanco; con demasiadas se deja de intentar.
  private var repairs = 0

  // Movimiento acumulado: un cambio de estado nunca da saltos ni vueltas de golpe.
  private var level = 0.04
  private var think = 0.0
  private var speed = 0.5
  private var phase = 0.0
  private var spin = 0.0

  fun start() {
    thread.start()
    handler = Handler(thread.looper)
    handler.post {
      try {
        setup()
        ready = true
        schedule()
      } catch (e: Exception) {
        Log.e("PyroHornsOrb", "No se pudo preparar el orbe", e)
        OrbStatus.report(size, "error $size px: ${e.message?.take(160)}")
      }
    }
  }

  fun resize(value: Int) {
    handler.post {
      if (size == value) return@post
      size = value
      // La superficie fuera de pantalla tiene tamaño fijo: se rehace.
      if (surface == null && ready) {
        release()
        try {
          setup()
          frames = 0
          checked = 0
        } catch (e: Exception) {
          ready = false
          OrbStatus.report(size, "error $size px: ${e.message?.take(160)}")
        }
      }
    }
  }

  fun quit() {
    handler.post {
      ready = false
      Choreographer.getInstance().removeFrameCallback(this)
      release()
      surface?.release()
      thread.quitSafely()
    }
  }

  private fun schedule() {
    if (!ready || scheduled) return
    scheduled = true
    Choreographer.getInstance().postFrameCallback(this)
  }

  override fun doFrame(frameTimeNanos: Long) {
    scheduled = false
    if (!ready) return
    // El aviso de cada fotograma se pide siempre: así no se queda parado si Android cambia la visibilidad en otro orden.
    // Lo que se ahorra es el dibujo. La primera imagen se dibuja aunque esté tapado, para que nunca quede un hueco.
    if (!visible || (state == "paused" && frames > 0)) return schedule()
    // En reposo bastan 15 imágenes por segundo; en los orbes grandes (cuestan mucho más), 30.
    tick++
    val every = if (state == "idle") 4 else if (band || size > 600) 2 else 1
    if (tick % every == 0) draw()
    schedule()
  }

  private fun draw() {
    val now = SystemClock.elapsedRealtimeNanos()
    val dt = if (last == 0L) 0.016 else min((now - last) / 1e9, 0.05)
    last = now
    val time = now / 1e9 % 3600.0
    val current = state
    val goal = when (current) {
      "listening" -> 0.15 + OrbMic.level * 0.75
      "thinking" -> 0.15
      "speaking" -> 0.30 + 0.14 * sin(time * 4.1) + 0.07 * sin(time * 6.7)
      else -> 0.04
    }
    fun ease(from: Double, to: Double, rate: Double) = from + (to - from) * min(1.0, dt * rate)
    level = ease(level, goal, if (goal > level) 10.0 else 5.0)
    think = ease(think, if (current == "thinking") 1.0 else 0.0, 2.5)
    speed = ease(speed, if (current == "idle") 0.5 else if (current == "thinking") 0.8 else 1.0, 2.0)
    phase += dt * speed
    spin = if (current == "thinking") spin + dt * think * 0.9 else ease(spin, round(spin / (2 * PI)) * 2 * PI, 3.0)

    // Se dibuja con el tamaño que de verdad tiene la superficie: Android puede cambiarlo al colocar la vista y, si no
    // coincide, el orbe sale cortado o no se ve.
    val query = IntArray(1)
    EGL14.eglQuerySurface(display, window, EGL14.EGL_WIDTH, query, 0)
    val width = query[0]
    EGL14.eglQuerySurface(display, window, EGL14.EGL_HEIGHT, query, 0)
    val height = query[0]
    if (width <= 0 || height <= 0) return
    GLES20.glViewport(0, 0, width, height)
    GLES20.glClearColor(0f, 0f, 0f, 0f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
    GLES20.glUniform2f(uRes, width.toFloat(), height.toFloat())
    // La fase se mantiene pequeña para no perder precisión; 40π repite todas las ondas.
    GLES20.glUniform1f(uPhase, (phase % (80 * PI)).toFloat())
    GLES20.glUniform1f(uSpin, (spin % (2 * PI)).toFloat())
    GLES20.glUniform1f(uLevel, level.toFloat())
    GLES20.glUniform1f(uThink, think.toFloat())
    val tones = OrbColors.values
    for (i in 0 until 4) GLES20.glUniform3f(uColors[i], tones[i * 3], tones[i * 3 + 1], tones[i * 3 + 2])
    GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 3)
    // Una vez estable (y si cambia el tamaño): ¿hay dibujo en la mitad de arriba y en la de abajo?
    if (++frames >= 5 && checked != width * 10000 + height) {
      checked = width * 10000 + height
      val top = alphaAt(width / 2, height * 7 / 10)
      val bottom = alphaAt(width / 2, height * 3 / 10)
      val ok = top > 0 && bottom > 0
      OrbStatus.report(min(width, height), "${if (ok) "bien" else "mal"} ${width}x$height px · arriba $top · abajo $bottom")
      // Una imagen en blanco era el orbe «desaparecido»: se rehace el contexto y se vuelve a comprobar.
      if (!ok) return repair("en blanco ${width}x$height")
    }
    val deliver = onFrame
    if (deliver != null) {
      val buffer = pixels?.takeIf { it.capacity() == width * height * 4 }
        ?: ByteBuffer.allocateDirect(width * height * 4).order(ByteOrder.nativeOrder()).also { pixels = it }
      buffer.position(0)
      GLES20.glReadPixels(0, 0, width, height, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buffer)
      turn = 1 - turn
      val bitmap = bitmaps[turn]?.takeIf { it.width == width && it.height == height }
        ?: Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also { bitmaps[turn] = it }
      buffer.position(0)
      bitmap.copyPixelsFromBuffer(buffer)
      deliver(bitmap)
      return
    }
    if (!EGL14.eglSwapBuffers(display, window)) repair("no se pudo mostrar (EGL 0x${Integer.toHexString(EGL14.eglGetError())})")
  }

  /** Rehace OpenGL sobre la misma superficie; Android puede invalidarla al volver de otra app o al cambiar de pantalla. */
  private fun repair(reason: String) {
    repairs++
    OrbStatus.log("$reason · reintento $repairs")
    if (repairs > 3) {
      ready = false
      OrbStatus.report(size, "error $size px: $reason")
      return
    }
    release()
    try {
      setup()
      frames = 0
      checked = 0
    } catch (e: Exception) {
      ready = false
      OrbStatus.report(size, "error $size px: ${e.message?.take(160)}")
    }
  }

  private fun alphaAt(x: Int, y: Int): Int {
    val pixel = ByteBuffer.allocateDirect(4).order(ByteOrder.nativeOrder())
    GLES20.glReadPixels(x, y, 1, 1, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixel)
    return pixel.get(3).toInt() and 0xff
  }

  private fun setup() {
    display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    val version = IntArray(2)
    check(EGL14.eglInitialize(display, version, 0, version, 1)) { "eglInitialize" }
    val attributes = intArrayOf(
      EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
      EGL14.EGL_SURFACE_TYPE, if (surface == null) EGL14.EGL_PBUFFER_BIT else EGL14.EGL_WINDOW_BIT,
      EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_NONE,
    )
    val configs = arrayOfNulls<EGLConfig>(1)
    val count = IntArray(1)
    check(EGL14.eglChooseConfig(display, attributes, 0, configs, 0, 1, count, 0) && count[0] > 0) { "eglChooseConfig" }
    context = EGL14.eglCreateContext(display, configs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
    window = if (surface == null) {
      EGL14.eglCreatePbufferSurface(display, configs[0], intArrayOf(EGL14.EGL_WIDTH, size, EGL14.EGL_HEIGHT, size, EGL14.EGL_NONE), 0)
    } else {
      EGL14.eglCreateWindowSurface(display, configs[0], surface, intArrayOf(EGL14.EGL_NONE), 0)
    }
    check(EGL14.eglMakeCurrent(display, window, window, context)) { "eglMakeCurrent" }

    val program = GLES20.glCreateProgram()
    GLES20.glAttachShader(program, compile(GLES20.GL_VERTEX_SHADER, "attribute vec2 v; void main(){gl_Position=vec4(v,0.0,1.0);}"))
    GLES20.glAttachShader(program, compile(GLES20.GL_FRAGMENT_SHADER, if (band) BAND else FRAGMENT))
    GLES20.glLinkProgram(program)
    val linked = IntArray(1)
    GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, linked, 0)
    check(linked[0] != 0) { GLES20.glGetProgramInfoLog(program) }
    GLES20.glUseProgram(program)
    // Un solo triángulo que cubre toda la vista.
    val triangle = ByteBuffer.allocateDirect(24).order(ByteOrder.nativeOrder()).asFloatBuffer()
    triangle.put(floatArrayOf(-1f, -1f, 3f, -1f, -1f, 3f)).position(0)
    val vertex = GLES20.glGetAttribLocation(program, "v")
    GLES20.glEnableVertexAttribArray(vertex)
    GLES20.glVertexAttribPointer(vertex, 2, GLES20.GL_FLOAT, false, 0, triangle)
    uRes = GLES20.glGetUniformLocation(program, "res")
    uPhase = GLES20.glGetUniformLocation(program, "phase")
    uSpin = GLES20.glGetUniformLocation(program, "spin")
    uLevel = GLES20.glGetUniformLocation(program, "level")
    uThink = GLES20.glGetUniformLocation(program, "think")
    uColors = IntArray(4) { GLES20.glGetUniformLocation(program, "c${it + 1}") }
  }

  private fun compile(type: Int, source: String): Int {
    val shader = GLES20.glCreateShader(type)
    GLES20.glShaderSource(shader, source)
    GLES20.glCompileShader(shader)
    val compiled = IntArray(1)
    GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, compiled, 0)
    check(compiled[0] != 0) { GLES20.glGetShaderInfoLog(shader) }
    return shader
  }

  private fun release() {
    if (display == EGL14.EGL_NO_DISPLAY) return
    EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
    if (window != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, window)
    if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context)
    // Sin eglTerminate: el EGLDisplay es el mismo que usa el resto de la app.
    display = EGL14.EGL_NO_DISPLAY
  }
}

// P50 (elegido el 2026-11-30, opción C): el dibujo de APK IA/mockups/orbe/index.html con la paleta Fuego y cristal oscuro
// cálido, como en mockups/orbe/comparar.html. Lente fuerte, canto de color, cintas con volumen, brillos que llegan al
// blanco y halo exterior que se apaga antes del borde de la vista. Salida con alfa premultiplicado.
private const val FRAGMENT = """
precision highp float;
uniform vec2 res;
uniform float phase, spin, level, think;
uniform vec3 c1, c2, c3, c4;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
mat2 rot(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }

// Una cinta de luz. Movimiento contenido: todas comparten ritmo y van desfasadas un cuarto de onda;
// al pensar se abren en abanico y giran juntas, a velocidad constante.
vec3 ribbon(vec2 q, vec3 color, float i) {
  q = rot(spin + think * i * 0.7854) * q;
  float env = exp(-q.x * q.x * 3.8);
  float amp = (0.08 + level * 0.52) * (0.86 + 0.14 * sin(phase * 0.6 + i * 1.5708)) * (1.0 - 0.7 * think);
  float y = sin(q.x * 3.4 - phase * 2.0 + i * 1.5708) * amp * env;
  float h = env * (0.035 + level * 0.07 + think * 0.07) + abs(y) * 0.32;
  float mid = y * 0.72;
  float d = abs(q.y - mid);
  float fill = smoothstep(h, h * 0.15, d) * env;
  float edge = exp(-pow((d - h * 0.72) / (0.018 + 0.03 * env), 2.0)) * env;
  float halo = exp(-d * d / (h * h * 2.6 + 0.004)) * env;
  return color * (fill * 0.50 + edge * 0.60 + halo * 0.18);
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - res) / min(res.x, res.y);
  float R = 0.70 * (1.0 + level * 0.05 + sin(phase * 1.4) * 0.006);
  float r = length(p);
  float a = atan(p.y, p.x);
  float px = 2.0 / min(res.x, res.y);

  // color que gira por el borde
  float k = a / 6.2831853 + phase * 0.025;
  k = fract(k) * 4.0;
  vec3 around = k < 1.0 ? mix(c1, c2, k) : k < 2.0 ? mix(c2, c3, k - 1.0) : k < 3.0 ? mix(c3, c4, k - 2.0) : mix(c4, c1, k - 3.0);

  // halo exterior
  float out_ = max(r - R, 0.0);
  float glow = exp(-out_ * 11.0) * (0.30 + level * 0.45) + exp(-out_ * 4.0) * (0.06 + level * 0.12);
  glow *= smoothstep(1.0, 0.82, r);
  vec3 halo = around * glow;

  float inside = smoothstep(R + px, R - px, r);
  vec3 col = vec3(0.0);
  if (r < R + px) {
    vec2 s = p / R;
    float z = sqrt(max(1.0 - dot(s, s), 0.0));
    vec3 n = vec3(s, z);
    // lente: el interior se deforma hacia el borde, como cristal
    vec2 q = s * (0.72 + 0.55 * (1.0 - z));

    vec3 base = mix(vec3(0.030, 0.012, 0.010), vec3(0.120, 0.050, 0.035), pow(z, 2.0));
    vec3 light = ribbon(q, c1, 0.0) + ribbon(q, c2, 1.0) + ribbon(q, c3, 2.0) + ribbon(q, c4, 3.0);
    light += vec3(1.0) * exp(-dot(q, q) * (34.0 - level * 10.0)) * (0.08 + level * 0.10);
    // reflejo desenfocado de las cintas en la cara interna de abajo
    light += (ribbon(q * vec2(1.0, -1.8) - vec2(0.0, 0.95), c2, 1.0) + ribbon(q * vec2(1.0, -1.8) - vec2(0.0, 0.95), c3, 2.0)) * 0.18;
    col = base + light * (0.55 + 0.45 * z);

    // borde de cristal con un poco de dispersión
    float fres = pow(1.0 - z, 2.6);
    col += around * fres * (0.75 + level * 0.5);
    col += vec3(1.0, 0.85, 0.7) * pow(1.0 - z, 7.0) * 0.7;

    // brillos: ventana arriba a la izquierda, punto y media luna inferior
    vec2 h1 = rot(0.62) * (s - vec2(-0.40, 0.50));
    col += vec3(1.0) * exp(-(h1.x * h1.x / 0.075 + h1.y * h1.y / 0.012)) * 0.50;
    vec2 h2 = s - vec2(-0.52, 0.34);
    col += vec3(1.0) * exp(-dot(h2, h2) / 0.0016) * 0.65;
    float moon = smoothstep(0.80, 0.97, r / R) * smoothstep(0.2, -0.9, dot(normalize(s + 1e-5), normalize(vec2(-0.35, 1.0))));
    col += mix(around, vec3(1.0), 0.45) * moon * 0.30;
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0 + n.z * 0.0;
    col = 1.0 - exp(-col * 1.45);
  }
  float haloA = clamp(max(halo.r, max(halo.g, halo.b)), 0.0, 1.0) * (1.0 - inside);
  gl_FragColor = vec4(col * inside + halo * (1.0 - inside), inside + haloA);
}
"""

// P64: franja de lado a lado en la parte superior para el orbe de fuera. Es «A · Cintas fuego» de
// APK IA/mockups/orbe/barra.html, elegida por el usuario el 2026-12-01 a 85 de alto.
private const val BAND = """
precision highp float;
uniform vec2 res;
uniform float phase, level, think;
uniform vec3 c1, c2, c3, c4;
vec3 around(float k) {
  k = fract(k) * 4.0;
  return k < 1.0 ? mix(c1, c2, k) : k < 2.0 ? mix(c2, c3, k - 1.0) : k < 3.0 ? mix(c3, c4, k - 2.0) : mix(c4, c1, k - 3.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / res;
  float x = uv.x * 2.0 - 1.0;
  float env = pow(max(1.0 - x * x, 0.0), 0.9);
  // fondo: el mismo degradado de fuego, de color abajo a oscuro arriba
  float base = 0.30 - 0.06 * env - sin(uv.x * 5.0 - phase) * 0.02;
  vec3 tint = around(uv.x * 0.7 + phase * 0.04);
  float depth = clamp((uv.y - base) / (1.0 - base), 0.0, 1.0);
  vec3 col = mix(tint, vec3(0.10, 0.03, 0.02), smoothstep(0.0, 0.75, depth));
  float a = smoothstep(base - 0.16, base + 0.22, uv.y) * 0.86;
  col *= a;
  for (int k = 0; k < 4; k++) {
    float i = float(k);
    float amp = (0.04 + level * 0.28) * (0.8 + 0.2 * sin(phase * 0.6 + i * 1.57)) * (1.0 - 0.75 * think);
    float y = 0.44 + sin(x * (4.2 + i * 0.7) - phase * 2.2 + i * 1.57) * amp * env;
    float d = abs(uv.y - y);
    float h = 0.016 + level * 0.030 * env + think * 0.012;
    float rim = exp(-d * d / (h * h * 0.30)) * (0.25 + 0.75 * env);
    float halo = exp(-d * d / (h * h * 6.0)) * env;
    vec3 line = around(uv.x * 0.7 + i * 0.22 + phase * 0.04);
    // se mezcla en vez de sumar: sumadas, las cuatro cintas se volvían todas amarillas
    float cover = clamp(rim * 0.85 + halo * 0.30, 0.0, 1.0);
    vec3 paint = mix(line, vec3(1.0, 0.92, 0.75), rim * 0.30);
    col = mix(col, paint, cover); a = max(a, cover);
  }
  float sweep = exp(-pow((uv.x - (0.5 + 0.55 * sin(phase * 1.3))) * 5.0, 2.0)) * exp(-pow((uv.y - 0.44) * 6.0, 2.0));
  col += c3 * sweep * think * 0.9;
  col *= 1.0 - 0.55 * smoothstep(0.64, 0.84, uv.y);
  float fade = smoothstep(0.0, 0.12, uv.y);
  gl_FragColor = vec4(min(col, vec3(1.0)) * fade, clamp(a, 0.0, 1.0) * fade);
}
"""
