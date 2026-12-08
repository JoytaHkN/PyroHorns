package expo.modules.pyrohornsllama

import android.content.Context
import android.system.Os
import java.io.File
import java.io.FileInputStream
import java.util.zip.GZIPInputStream
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream

/**
 * v1 etapa 4a: Alpine Linux dentro de la app, con proot (GPL-2.0, de Termux; se ejecuta como programa aparte). El sistema vive en
 * la carpeta privada de la app y solo ve su carpeta de trabajo y, con «Todo el almacenamiento» (S3), /sdcard.
 */
object PyroHornsLinux {
  private fun base(context: Context) = File(context.filesDir, "linux")

  fun rootfs(context: Context) = File(base(context), "alpine")

  fun workspace(context: Context) = File(base(context), "workspace").apply { mkdirs() }

  fun installed(context: Context) = File(rootfs(context), "etc/alpine-release").exists()

  private fun proot(context: Context) = File(context.applicationInfo.nativeLibraryDir, "libproot.so")

  fun supported(context: Context) = proot(context).canExecute()

  /** Descomprime el sistema ya descargado y comprobado. Primero en una carpeta temporal: un corte no deja uno a medias. */
  fun install(context: Context, archive: String) {
    val target = rootfs(context)
    val tmp = File(base(context), "alpine.tmp")
    tmp.deleteRecursively()
    check(tmp.mkdirs()) { "No se pudo crear la carpeta de Linux." }
    val root = tmp.canonicalPath
    TarArchiveInputStream(GZIPInputStream(FileInputStream(archive))).use { tar ->
      while (true) {
        val entry: TarArchiveEntry = tar.nextEntry ?: break
        val name = entry.name.removePrefix("./").trimEnd('/')
        if (name.isEmpty() || name == ".") continue
        val out = File(tmp, name)
        // Nada fuera de la carpeta: ni con «..» ni pasando por un enlace creado antes.
        val parent = out.parentFile!!
        parent.mkdirs()
        check(parent.canonicalPath.startsWith(root)) { "Archivo fuera de la carpeta: $name" }
        when {
          entry.isDirectory -> out.mkdirs()
          entry.isSymbolicLink -> Os.symlink(entry.linkName, out.path)
          entry.isLink -> File(tmp, entry.linkName.removePrefix("./")).copyTo(out, overwrite = true)
          entry.isFile -> out.outputStream().use { tar.copyTo(it) }
        }
        // El dueño siempre puede leer y escribir: si no, Alpine no podría actualizarse sin ser root de verdad.
        if (!entry.isSymbolicLink) Os.chmod(out.path, (entry.mode and 0xFFF) or if (entry.isDirectory) 448 else 384)
      }
    }
    // Android no tiene resolv.conf: sin esto «apk add» no encuentra los servidores.
    File(tmp, "etc/resolv.conf").writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")
    target.deleteRecursively()
    check(tmp.renameTo(target)) { "No se pudo terminar la instalación." }
  }

  /**
   * Corre un comando dentro de Alpine sin terminal y devuelve «código\nsalida». Se corta a los `seconds` segundos y se guarda como
   * mucho el final de la salida (ahí están los errores).
   */
  fun run(context: Context, script: String, shareStorage: Boolean, seconds: Int): String {
    check(installed(context)) { "Linux no está instalado (menú → Terminal Alpine)." }
    val (program, args, env) = command(context, shareStorage)
    // Los mismos argumentos que la terminal, cambiando la shell interactiva por el comando (que va en una variable: sin comillas que romper).
    val argv = listOf(program) + args.drop(1).dropLast(2) + listOf("/bin/sh", "-lc", "exec timeout $seconds sh -c \"\$PYRO_CMD\" 2>&1")
    val builder = ProcessBuilder(argv).directory(workspace(context)).redirectErrorStream(true)
    builder.environment().clear()
    env.forEach { builder.environment()[it.substringBefore('=')] = it.substringAfter('=') }
    builder.environment()["PYRO_CMD"] = script
    val process = builder.start()
    process.outputStream.close()
    val output = StringBuilder()
    val reader = Thread {
      try {
        process.inputStream.reader().use { stream ->
          val buffer = CharArray(4096)
          while (true) {
            val n = stream.read(buffer)
            if (n < 0) break
            synchronized(output) {
              output.append(buffer, 0, n)
              if (output.length > 20000) output.delete(0, output.length - 10000)
            }
          }
        }
      } catch (_: Exception) {
        // el proceso se cortó
      }
    }
    reader.start()
    val finished = process.waitFor(seconds + 15L, java.util.concurrent.TimeUnit.SECONDS)
    if (!finished) process.destroyForcibly()
    reader.join(2000)
    val code = if (finished) process.exitValue() else 124
    return synchronized(output) { "$code\n$output" }
  }

  /** Programa, argumentos (el primero es el nombre) y entorno para abrir una shell dentro de Alpine. */
  fun command(context: Context, shareStorage: Boolean): Triple<String, Array<String>, Array<String>> {
    val libs = context.applicationInfo.nativeLibraryDir
    val tmp = File(context.cacheDir, "proot").apply { mkdirs() }
    val args = mutableListOf(
      "proot", "--kill-on-exit", "--link2symlink", "-0", "-r", rootfs(context).path,
      "-b", "/dev", "-b", "/proc", "-b", "/sys", "-b", "${workspace(context).path}:/workspace",
    )
    if (shareStorage) args += listOf("-b", "/storage/emulated/0:/sdcard")
    args += listOf("-w", "/workspace", "/bin/sh", "-l")
    val env = arrayOf(
      "PROOT_LOADER=$libs/libproot_loader.so",
      "PROOT_TMP_DIR=${tmp.path}",
      "LD_LIBRARY_PATH=$libs",
      "HOME=/root",
      "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
      "TERM=xterm-256color",
      "LANG=C.UTF-8",
    )
    return Triple(proot(context).path, args.toTypedArray(), env)
  }
}
