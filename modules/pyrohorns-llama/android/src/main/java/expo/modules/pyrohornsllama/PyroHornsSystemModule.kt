package expo.modules.pyrohornsllama

import android.content.Context
import android.os.Process
import android.os.SystemClock
import android.system.Os
import android.system.OsConstants
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Consumo de CPU para Diagnóstico: el tiempo de CPU acumulado del proceso de la app, de cada uno de sus hilos y de los procesos
 * aparte que son de la app (Linux de la terminal, VPN). Son contadores: la app resta dos muestras para saber cuánto se gastó entre
 * ellas, aunque haya estado en segundo plano. Solo lee /proc (sin permisos). Va en su propio módulo porque la definición de
 * PyroHornsLlamaModule ya llegó al tope de tamaño de un método de Java.
 */
class PyroHornsSystemModule : Module() {
  private val tickHz: Long by lazy { runCatching { Os.sysconf(OsConstants._SC_CLK_TCK) }.getOrDefault(100L).coerceAtLeast(1L) }

  /** Nombre y CPU (ms) de un /proc/…/stat: la propia y la de sus hijos ya terminados. */
  private class Stat(val name: String, val own: Long, val children: Long)

  private fun stat(path: String): Stat? {
    val text = runCatching { File(path).readText() }.getOrNull() ?: return null
    // El nombre va entre paréntesis y puede tener espacios o paréntesis: se corta en el último «)».
    val open = text.indexOf('(')
    val close = text.lastIndexOf(')')
    if (open < 0 || close < open || close + 2 > text.length) return null
    val fields = text.substring(close + 2).trim().split(' ')
    // fields[0] es el estado (campo 3); utime, stime, cutime y cstime son los campos 14 a 17.
    fun at(field: Int): Long = fields.getOrNull(field - 3)?.toLongOrNull() ?: 0L
    return Stat(text.substring(open + 1, close), (at(14) + at(15)) * 1000L / tickHz, (at(16) + at(17)) * 1000L / tickHz)
  }

  private fun ctx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun mine(pid: Int): Boolean = runCatching { Os.stat("/proc/$pid").st_uid == Process.myUid() }.getOrDefault(false)

  override fun definition() = ModuleDefinition {
    Name("PyroHornsSystem")

    // P108: el cierre automático mira qué pantallas están a la vista desde que arranca la app.
    OnCreate { appContext.reactContext?.let { PyroHornsIdle.install(it, appContext.currentActivity) } }

    // P108: cada trabajo del aviso, con su tope (0 = el de por defecto). Las claves de JavaScript van con «js:».
    Function("workHold") { key: String, label: String, route: String, awake: Boolean, maxMs: Double ->
      PyroHornsKeep.hold(ctx(), "js:$key", label, route, awake, maxMs.toLong())
    }
    Function("workRelease") { key: String -> PyroHornsKeep.release(ctx(), "js:$key") }
    // Al arrancar JavaScript: lo que hubiera dejado una ejecución anterior ya no corre.
    Function("workReset") { PyroHornsKeep.releasePrefix(ctx(), "js:") }
    Function("setAutoClose") { minutes: Int -> PyroHornsIdle.setMinutes(ctx(), minutes) }
    Function("lastAutoClose") { PyroHornsIdle.takeLast(ctx()) }

    // JSON: {at, cores, app, others, threads: [[tid, nombre, ms]], procs: [[pid, nombre, ms]]}. «others» suma los procesos aparte
    // vivos (con sus hijos ya terminados) y los que la app ya recogió al terminar.
    val cpuSampleFn = AsyncFunction("cpuSample") Coroutine { ->
      withContext(Dispatchers.IO) {
        val self = Process.myPid()
        val app = stat("/proc/self/stat")
        val threads = JSONArray()
        File("/proc/self/task").listFiles()?.forEach { task ->
          val s = stat("${task.path}/stat") ?: return@forEach
          if (s.own > 0) threads.put(JSONArray().put(task.name.toIntOrNull() ?: 0).put(s.name).put(s.own))
        }
        var others = app?.children ?: 0L
        val procs = JSONArray()
        File("/proc").listFiles()?.forEach { dir ->
          val pid = dir.name.toIntOrNull() ?: return@forEach
          if (pid == self || !mine(pid)) return@forEach
          val s = stat("${dir.path}/stat") ?: return@forEach
          others += s.own + s.children
          procs.put(JSONArray().put(pid).put(s.name).put(s.own + s.children))
        }
        JSONObject()
          .put("at", SystemClock.elapsedRealtime())
          .put("cores", Runtime.getRuntime().availableProcessors())
          .put("app", app?.own ?: -1L)
          .put("others", others)
          .put("threads", threads)
          .put("procs", procs)
          .toString()
      }
    }
    cpuSampleFn.runOnQueue(PyroHornsThreads.work)
  }
}
