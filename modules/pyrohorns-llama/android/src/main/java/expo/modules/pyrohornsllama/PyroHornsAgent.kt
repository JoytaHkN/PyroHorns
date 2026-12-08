package expo.modules.pyrohornsllama

import android.content.Context
import java.io.File

/**
 * «Taller»: procesos de Claude Code dentro de Debian, sin terminal. Se le escribe por la entrada (una línea JSON por mensaje) y
 * cada línea que emite se avisa a la app. Siguen vivos aunque se salga de la pantalla.
 */
object PyroHornsAgent {
  private val processes = mutableMapOf<String, Process>()
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  @Synchronized
  fun start(context: Context, id: String, script: String, shareStorage: Boolean) {
    stop(id)
    check(PyroHornsLinux.installed(context, "debian")) { "Falta Debian (menú → Termux → Debian)." }
    val (program, args, env) = PyroHornsLinux.command(context, "debian", shareStorage)
    val argv = listOf(program) + args.drop(1).dropLast(2) + listOf("/bin/bash", "-lc", script)
    val builder = ProcessBuilder(argv).directory(PyroHornsLinux.workspace(context))
    builder.environment().clear()
    env.forEach { builder.environment()[it.substringBefore('=')] = it.substringAfter('=') }
    val process = builder.start()
    processes[id] = process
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
    Thread {
      try {
        process.inputStream.bufferedReader().forEachLine { listener?.invoke(mapOf("id" to id, "line" to it)) }
      } catch (_: Exception) {
        // se cortó
      }
      val code = process.waitFor()
      errorReader.join(1000)
      synchronized(this) {
        // Si ya hay otro proceso con ese nombre, este final no es noticia.
        if (processes[id] !== process) return@Thread
        processes.remove(id)
      }
      listener?.invoke(mapOf("id" to id, "exit" to code, "error" to synchronized(errors) { errors.toString().takeLast(1200) }))
    }.start()
  }

  fun send(id: String, line: String): Boolean {
    val process = synchronized(this) { processes[id] } ?: return false
    return try {
      process.outputStream.write((line + "\n").toByteArray())
      process.outputStream.flush()
      true
    } catch (_: Exception) {
      false
    }
  }

  fun running(id: String) = synchronized(this) { processes[id] != null }

  @Synchronized
  fun stop(id: String) {
    processes.remove(id)?.destroy()
  }
}
