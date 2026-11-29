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

/** Volumen del micrófono (0..1) mientras se escucha; el orbe lo lee sin pasar por JavaScript. */
object OrbMic {
  @Volatile var level = 0f
}

/**
 * Orbe de cristal con ondas de luz (P40). Se dibuja con OpenGL ES 2.0 en su propio hilo, así no se traba mientras el modelo
 * genera. Estados: idle, listening, thinking, speaking.
 */
class PyroHornsOrbView(context: Context, appContext: AppContext) : ExpoView(context, appContext), TextureView.SurfaceTextureListener {
  override val shouldUseAndroidLayout = true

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

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
    // Más de 600 px no se nota y cuesta batería: la vista escala el dibujo.
    val size = min(min(width, height), 600).coerceAtLeast(1)
    surface.setDefaultBufferSize(size, size)
    renderer = OrbRenderer(surface, size).also {
      it.state = state
      it.visible = windowVisibility == View.VISIBLE
      it.start()
    }
  }

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
    val size = min(min(width, height), 600).coerceAtLeast(1)
    surface.setDefaultBufferSize(size, size)
    renderer?.resize(size)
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

  @Volatile var state = "idle"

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
  private var skip = false

  // Movimiento acumulado: un cambio de estado nunca da saltos ni vueltas de golpe.
  private var level = 0.03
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
    if (!ready || scheduled || !visible) return
    scheduled = true
    Choreographer.getInstance().postFrameCallback(this)
  }

  override fun doFrame(frameTimeNanos: Long) {
    scheduled = false
    if (!ready || !visible) return
    // En reposo basta con 30 imágenes por segundo.
    skip = state == "idle" && !skip
    if (!skip) draw()
    schedule()
  }

  private fun draw() {
    val now = SystemClock.elapsedRealtimeNanos()
    val dt = if (last == 0L) 0.016 else min((now - last) / 1e9, 0.05)
    last = now
    val time = now / 1e9 % 3600.0
    val current = state
    val goal = when (current) {
      "listening" -> 0.12 + OrbMic.level * 0.75
      "thinking" -> 0.14
      "speaking" -> 0.28 + 0.14 * sin(time * 4.1) + 0.07 * sin(time * 6.7)
      else -> 0.03
    }
    fun ease(from: Double, to: Double, rate: Double) = from + (to - from) * min(1.0, dt * rate)
    level = ease(level, goal, if (goal > level) 10.0 else 5.0)
    think = ease(think, if (current == "thinking") 1.0 else 0.0, 2.5)
    speed = ease(speed, if (current == "idle") 0.5 else if (current == "thinking") 0.8 else 1.0, 2.0)
    phase += dt * speed
    spin = if (current == "thinking") spin + dt * think * 0.9 else ease(spin, round(spin / PI) * PI, 3.0)

    GLES20.glViewport(0, 0, size, size)
    GLES20.glClearColor(0f, 0f, 0f, 0f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
    GLES20.glUniform2f(uRes, size.toFloat(), size.toFloat())
    // La fase se mantiene pequeña para no perder precisión; 40π repite todas las ondas.
    GLES20.glUniform1f(uPhase, (phase % (80 * PI)).toFloat())
    GLES20.glUniform1f(uSpin, (spin % (2 * PI)).toFloat())
    GLES20.glUniform1f(uLevel, level.toFloat())
    GLES20.glUniform1f(uThink, think.toFloat())
    GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 3)
    EGL14.eglSwapBuffers(display, window)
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

// Mismo dibujo que la vista previa de APK IA/mockups/orbe. Salida con alfa premultiplicado.
private const val FRAGMENT = """
precision highp float;
uniform vec2 res;
uniform float phase, spin, level, think;
const vec3 c1 = vec3(0.10, 0.52, 1.00), c2 = vec3(1.00, 0.16, 0.55), c3 = vec3(0.16, 1.00, 0.62), c4 = vec3(0.55, 0.28, 1.00);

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
  float fill = (1.0 - smoothstep(h * 0.15, h, d)) * env;
  float e = (d - h * 0.72) / (0.018 + 0.03 * env);
  float edge = exp(-e * e) * env;
  float halo = exp(-d * d / (h * h * 2.6 + 0.004)) * env;
  return color * (fill * 0.50 + edge * 0.60 + halo * 0.18);
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - res) / min(res.x, res.y);
  float R = 0.70 * (1.0 + level * 0.05 + sin(phase * 1.4) * 0.006);
  float r = length(p);
  float a = atan(p.y, p.x);
  float px = 2.0 / min(res.x, res.y);

  float k = fract(a / 6.2831853 + phase * 0.025) * 4.0;
  vec3 around = k < 1.0 ? mix(c1, c2, k) : k < 2.0 ? mix(c2, c3, k - 1.0) : k < 3.0 ? mix(c3, c4, k - 2.0) : mix(c4, c1, k - 3.0);

  float out_ = max(r - R, 0.0);
  float glow = exp(-out_ * 11.0) * (0.30 + level * 0.45) + exp(-out_ * 4.0) * (0.06 + level * 0.12);
  glow *= 1.0 - smoothstep(0.82, 1.0, r);
  vec3 halo = around * glow;

  float inside = 1.0 - smoothstep(R - px, R + px, r);
  vec3 col = vec3(0.0);
  if (r < R + px) {
    vec2 s = p / R;
    float z = sqrt(max(1.0 - dot(s, s), 0.0));
    // lente: el interior se deforma hacia el borde, como cristal
    vec2 q = s * (0.72 + 0.55 * (1.0 - z));

    vec3 base = mix(vec3(0.012, 0.014, 0.035), vec3(0.055, 0.06, 0.12), z * z);
    vec3 light = ribbon(q, c1, 0.0) + ribbon(q, c2, 1.0) + ribbon(q, c3, 2.0) + ribbon(q, c4, 3.0);
    light += vec3(1.0) * exp(-dot(q, q) * (34.0 - level * 10.0)) * (0.08 + level * 0.10);
    vec2 mirrored = q * vec2(1.0, -1.8) - vec2(0.0, 0.95);
    light += (ribbon(mirrored, c2, 1.0) + ribbon(mirrored, c3, 2.0)) * 0.18;
    col = base + light * (0.55 + 0.45 * z);

    float rim = 1.0 - z;
    col += around * pow(rim, 2.6) * (0.75 + level * 0.5);
    col += vec3(0.6, 0.75, 1.0) * pow(rim, 7.0) * 0.7;

    // brillos: ventana arriba a la izquierda, punto y media luna inferior
    vec2 h1 = rot(0.62) * (s - vec2(-0.40, 0.50));
    col += vec3(1.0) * exp(-(h1.x * h1.x / 0.075 + h1.y * h1.y / 0.012)) * 0.50;
    vec2 h2 = s - vec2(-0.52, 0.34);
    col += vec3(1.0) * exp(-dot(h2, h2) / 0.0016) * 0.65;
    float moon = smoothstep(0.80, 0.97, r / R) * (1.0 - smoothstep(-0.9, 0.2, dot(normalize(s + 0.00001), normalize(vec2(-0.35, 1.0)))));
    col += mix(around, vec3(1.0), 0.45) * moon * 0.30;
    col += (hash(gl_FragCoord.xy / res) - 0.5) / 255.0;
    col = 1.0 - exp(-col * 1.45);
  }
  float haloAlpha = clamp(max(halo.r, max(halo.g, halo.b)), 0.0, 1.0) * (1.0 - inside);
  gl_FragColor = vec4(col * inside + halo * (1.0 - inside), inside + haloAlpha);
}
"""
