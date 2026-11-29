package expo.modules.pyrohornsllama

import android.content.Context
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

  fun report(size: Int, text: String) {
    lines[size] = text
  }

  fun text(): String = lines.toSortedMap().values.joinToString("\n")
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
  private val texture = TextureView(context)

  var state = "idle"
    set(value) {
      field = value
      renderer?.state = value
    }

  init {
    texture.isOpaque = false
    texture.surfaceTextureListener = this
    addView(texture, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  // React Native coloca esta vista; la textura ocupa siempre todo su hueco. Con la colocación de Android el orbe salía
  // desplazado o cortado cuando el resto de la pantalla cambiaba de tamaño.
  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    val width = right - left
    val height = bottom - top
    texture.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
    texture.layout(0, 0, width, height)
  }

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
    // Se dibuja al tamaño real de la vista: reducir la superficie (más de 600 px) dejaba los orbes grandes sin verse.
    val size = min(width, height).coerceAtLeast(1)
    OrbStatus.report(size, "creado $size px")
    renderer = OrbRenderer(surface, size).also {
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
    renderer = null
    current.quit()
    // La libera el hilo de dibujo, después de soltar OpenGL.
    return false
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {}

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    renderer?.visible = visibility == View.VISIBLE
  }
}

private class OrbRenderer(private val surface: SurfaceTexture, private var size: Int) : Choreographer.FrameCallback {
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
    handler.post { size = value }
  }

  fun quit() {
    handler.post {
      ready = false
      Choreographer.getInstance().removeFrameCallback(this)
      release()
      surface.release()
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
    val every = if (state == "idle") 4 else if (size > 600) 2 else 1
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
    GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 3)
    // Una vez estable (y si cambia el tamaño): ¿hay dibujo en la mitad de arriba y en la de abajo?
    if (++frames >= 5 && checked != width * 10000 + height) {
      checked = width * 10000 + height
      val top = alphaAt(width / 2, height * 7 / 10)
      val bottom = alphaAt(width / 2, height * 3 / 10)
      val ok = top > 0 && bottom > 0
      OrbStatus.report(min(width, height), "${if (ok) "bien" else "mal"} ${width}x$height px · arriba $top · abajo $bottom")
    }
    EGL14.eglSwapBuffers(display, window)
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
      EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_NONE,
    )
    val configs = arrayOfNulls<EGLConfig>(1)
    val count = IntArray(1)
    check(EGL14.eglChooseConfig(display, attributes, 0, configs, 0, 1, count, 0) && count[0] > 0) { "eglChooseConfig" }
    context = EGL14.eglCreateContext(display, configs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
    window = EGL14.eglCreateWindowSurface(display, configs[0], surface, intArrayOf(EGL14.EGL_NONE), 0)
    check(EGL14.eglMakeCurrent(display, window, window, context)) { "eglMakeCurrent" }

    val program = GLES20.glCreateProgram()
    GLES20.glAttachShader(program, compile(GLES20.GL_VERTEX_SHADER, "attribute vec2 v; void main(){gl_Position=vec4(v,0.0,1.0);}"))
    GLES20.glAttachShader(program, compile(GLES20.GL_FRAGMENT_SHADER, FRAGMENT))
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

// El mismo dibujo que APK IA/mockups/orbe/nuevo-look.html (P42). Salida con alfa premultiplicado.
private const val FRAGMENT = """
precision highp float;
uniform vec2 res;
uniform float phase, spin, level, think;
// Paleta «Fuego», la de la app (src/theme/tokens.ts).
const vec3 c1 = vec3(1.00, 0.20, 0.40), c2 = vec3(1.00, 0.60, 0.00), c3 = vec3(1.00, 0.80, 0.00);
float g(float x, float w) { return exp(-(x / w) * (x / w)); }
// Una sola familia de color, sin arcoíris: la paleta elegida.
vec3 tint(float t) {
  float k = clamp(t, 0.0, 1.0) * 2.0;
  return k < 1.0 ? mix(c1, c2, k) : mix(c2, c3, k - 1.0);
}
mat2 rot(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - res) / min(res.x, res.y);
  float e = 2.0 / min(res.x, res.y);
  float R = 0.74 * (1.0 + level * 0.025);
  float r = length(p), rr = r / R;
  vec2 s = p / R;
  float z = sqrt(max(1.0 - rr * rr, 0.0));
  float inside = 1.0 - smoothstep(R - e, R + e, r);
  float ang = atan(p.y, p.x);
  vec3 around = tint(abs(fract(ang / 6.2831853 + phase * 0.0198944) * 2.0 - 1.0));
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (r < R + e) {
    vec2 q = rot(spin) * (s * (0.78 + 0.42 * (1.0 - z)));
    // cristal oscuro
    col = mix(c1 * 0.008, mix(c1, c2, 0.4) * 0.07, rr * rr);
    float reach = 1.0 - smoothstep(0.55, 1.12, abs(q.x));
    float hue = clamp(q.x * 0.80 + 0.50, 0.0, 1.0) + 0.04 * sin(phase * 0.35);
    // franja de luz: un arco con cuatro filamentos
    vec3 light = vec3(0.0);
    for (int n = 0; n < 4; n++) {
      float i = float(n);
      float amp = (0.035 + level * 0.30) * (1.0 - 0.16 * i);
      float y = 0.10 - 0.30 * q.x * q.x + sin(q.x * (2.6 + 0.5 * i) - phase * (1.6 + 0.15 * i) + i * 1.3) * amp * g(q.x, 0.75)
              - (i - 1.5) * (0.045 + level * 0.03) * reach;
      float w = (0.030 + level * 0.045) * reach + 0.004;
      float d = q.y - y;
      light += tint(hue + (i - 1.5) * 0.10) * (g(d, w) * 0.62 + g(d, w * 3.4) * 0.20) * reach;
    }
    float ym = 0.10 - 0.30 * q.x * q.x;
    vec3 base = tint(hue);
    light += g(q.y - ym, 0.022 + level * 0.02) * g(q.x, 0.38) * (0.35 + level * 0.45);
    light += base * g(q.y - ym + 0.16, 0.22) * g(q.x, 0.62) * (0.16 + level * 0.18);
    col += light * (0.45 + 0.55 * z);
    // reflejo de la franja en la cara de abajo
    col += base * g(s.y - (-0.66 + 0.20 * s.x * s.x), 0.045) * g(s.x, 0.46) * (0.30 + level * 0.35);
    // lentes oscuras dentro del cristal
    vec2 b1 = (s - vec2(0.20, -0.52)) / vec2(0.22, 0.09), b2 = (s - vec2(-0.28, -0.58)) / vec2(0.08, 0.045);
    col *= 1.0 - (1.0 - smoothstep(0.55, 1.15, length(b1))) * 0.55;
    col *= 1.0 - (1.0 - smoothstep(0.55, 1.15, length(b2))) * 0.35;
    col += vec3(0.8, 0.85, 1.0) * g(length(b1) - 0.98, 0.16) * 0.07 * (1.0 - smoothstep(-0.8, 0.1, b1.y));
    // canto: línea fina con dispersión (cada color a un radio) y un segundo aro
    float sn = sin(ang - 0.5);
    float side = 0.35 + 0.65 * sn * sn;
    vec3 rim = vec3(g(rr - 0.972, 0.013), g(rr - 0.980, 0.013), g(rr - 0.988, 0.013));
    col += rim * 0.85 * side + g(rr - 0.90, 0.018) * 0.14 * side;
    col += pow(1.0 - z, 3.2) * (0.30 * around + 0.16) * (0.8 + level * 0.5);
    // brillos: ventana arriba, punto nítido y rebote abajo
    vec2 h = rot(0.55) * (s - vec2(-0.36, 0.56));
    float up = s.y / (rr + 0.00001);
    col += exp(-(h.x * h.x / 0.09 + h.y * h.y / 0.006)) * 0.55;
    col += g(rr - 0.86, 0.035) * smoothstep(0.35, 0.95, up) * 0.30;
    vec2 d1 = s - vec2(-0.50, 0.40);
    col += exp(-dot(d1, d1) / 0.0009) * 0.9;
    col += g(rr - 0.88, 0.05) * smoothstep(0.55, 1.0, -up) * 0.35 * (0.5 + 0.5 * base);
    // el brillo se comprime por igual en los tres canales: así el naranja no se vuelve amarillo
    float peak = max(col.r, max(col.g, col.b));
    col *= (1.0 - exp(-peak * 1.55)) / max(peak, 0.0001);
    // opaco en el centro, translúcido hacia el borde, y el canto vuelve a ser sólido
    alpha = clamp(mix(0.97, 0.72, smoothstep(0.35, 0.93, rr)) + max(col.r, max(col.g, col.b)) * 0.45 + rim.g, 0.0, 1.0);
  }
  float shadow = g(length(vec2(p.x * 0.9, p.y + 0.10)) - R, 0.14) * 0.45 * (1.0 - smoothstep(-0.9, 0.3, p.y));
  float glow = exp(-max(r - R, 0.0) * 14.0) * (0.10 + level * 0.35) * (1.0 - smoothstep(0.84, 1.0, r));
  float outer = (1.0 - inside) * clamp(shadow + glow, 0.0, 1.0);
  // La sombra se apaga antes del borde de la vista: si no, se veía un cuadrado en el tema claro.
  float edge = 1.0 - smoothstep(0.80, 0.99, r);
  gl_FragColor = vec4(col * alpha * inside + (1.0 - inside) * around * glow * edge, alpha * inside + outer * edge);
}
"""
