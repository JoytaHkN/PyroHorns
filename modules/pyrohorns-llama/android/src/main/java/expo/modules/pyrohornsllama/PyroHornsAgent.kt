package expo.modules.pyrohornsllama

import android.content.Context
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock

/**
 * «Taller» e integraciones CLI dentro de Debian, sin terminal. Se le escribe por la entrada y cada línea que
 * emite por stdout se avisa a la app (stderr se conserva aparte para diagnóstico y errores al cerrar).
 */
object PyroHornsAgent {
  private val processes = mutableMapOf<String, Process>()
  /** Serializa la ventana de arranque de `agy`: dos procesos simultáneos dentro de PRoot se quedan colgados. */
  private val agyLock = ReentrantLock()
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  fun start(context: Context, id: String, script: String, shareStorage: Boolean) {
    stop(id)
    check(PyroHornsLinux.installed(context, "debian")) { "Falta Debian (menú → Terminal Debian)." }
    val isAgy = id.startsWith("agy:")
    val isAgyProbe = id.startsWith("agy:probe:")
    if (isAgy && !agyLock.tryLock(60, TimeUnit.SECONDS)) {
      error("Antigravity está ocupado con otra operación; intenta de nuevo en un momento.")
    }
    try {
      val (program, args, env) = PyroHornsLinux.command(context, "debian", shareStorage)
      val argv = listOf(program) + args.drop(1).dropLast(2) + listOf("/bin/bash", "-lc", script)
      val builder = ProcessBuilder(argv).directory(PyroHornsLinux.workspace(context))
      builder.environment().clear()
      env.forEach { builder.environment()[it.substringBefore('=')] = it.substringAfter('=') }
      val process = builder.start()
      synchronized(this) { processes[id] = process }
      val errors = StringBuilder()
      val errorReader = Thread {
        try {
          process.errorStream.bufferedReader().forEachLine {
            synchronized(errors) {
              errors.appendLine(it)
              if (errors.length > 4000) errors.delete(0, errors.length - 2000)
            }
          }
        } catch (_: Exception) {
        }
      }
      errorReader.start()
      val doneLatch = CountDownLatch(1)
      Thread {
        // La pantalla de entrada de Antigravity es una TUI que repinta sin saltos de línea: se manda tal cual llega.
        // Las demás órdenes (JSON por línea) necesitan líneas completas.
        val raw = id.startsWith("agy:login:")
        try {
          if (raw) {
            process.inputStream.reader().use { reader ->
              val buffer = CharArray(2048)
              while (true) {
                val read = reader.read(buffer)
                if (read < 0) break
                if (read > 0) listener?.invoke(mapOf("id" to id, "line" to String(buffer, 0, read)))
              }
            }
          } else {
            process.inputStream.bufferedReader().forEachLine { listener?.invoke(mapOf("id" to id, "line" to it)) }
          }
        } catch (_: Exception) {
          // se cortó
        }
        val code = runCatching { process.waitFor() }.getOrDefault(-1)
        errorReader.join(1000)
        doneLatch.countDown()
        val active = synchronized(this) {
          // Si ya hay otro proceso con ese nombre (o se detuvo a propósito), este final no es noticia.
          if (processes[id] !== process) false else {
            processes.remove(id)
            true
          }
        }
        if (active) {
          listener?.invoke(mapOf("id" to id, "exit" to code, "error" to synchronized(errors) { errors.toString().takeLast(1200) }))
        }
      }.start()
      if (isAgyProbe) {
        if (!doneLatch.await(90, TimeUnit.SECONDS) && process.isAlive) {
          process.destroyForcibly()
        }
      } else if (isAgy) {
        Thread.sleep(2500)
      }
    } finally {
      if (isAgy) agyLock.unlock()
    }
  }

  fun send(id: String, line: String): Boolean = sendRaw(id, line + "\n")

  fun sendRaw(id: String, text: String): Boolean {
    val process = synchronized(this) { processes[id] } ?: return false
    return try {
      process.outputStream.write(text.toByteArray(Charsets.UTF_8))
      process.outputStream.flush()
      true
    } catch (_: Exception) {
      false
    }
  }

  fun running(id: String) = synchronized(this) { processes[id] != null }

  /** P108: «Cerrar» y el cierre automático paran todos los procesos de Debian que lanzó la app. */
  fun stopAll() {
    val ids = synchronized(this) { processes.keys.toList() }
    ids.forEach { stop(it) }
  }

  fun stop(id: String) {
    val process = synchronized(this) { processes.remove(id) } ?: return
    process.destroy()
    Thread {
      try {
        if (!process.waitFor(1200, TimeUnit.MILLISECONDS)) process.destroyForcibly()
      } catch (_: Exception) {
        runCatching { process.destroyForcibly() }
      }
    }.start()
  }
}
