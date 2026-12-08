package expo.modules.pyrohornsllama

import android.content.Context
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.io.FileInputStream
import java.util.zip.GZIPInputStream
import java.util.zip.ZipInputStream
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream

/**
 * v1 etapa 4a: Alpine Linux dentro de la app, con proot (GPL-2.0, de Termux; se ejecuta como programa aparte). El sistema vive en
 * la carpeta privada de la app y solo ve su carpeta de trabajo y, con «Todo el almacenamiento» (S3), /sdcard.
 */
object PyroHornsLinux {
  private val DISTROS = setOf("alpine", "debian", "termux")

  /** Donde cree vivir Termux: sus programas traen esa ruta escrita. */
  private const val TERMUX_FILES = "/data/data/com.termux/files"

  private fun base(context: Context) = File(context.filesDir, "linux")

  fun rootfs(context: Context, distro: String): File {
    require(distro in DISTROS) { "Sistema desconocido." }
    return File(base(context), distro)
  }

  fun workspace(context: Context) = File(base(context), "workspace").apply { mkdirs() }

  fun installed(context: Context, distro: String) = File(
    rootfs(context, distro),
    when (distro) {
      "alpine" -> "etc/alpine-release"
      "termux" -> "usr/bin/bash"
      else -> "etc/debian_version"
    },
  ).exists()

  private fun proot(context: Context) = File(context.applicationInfo.nativeLibraryDir, "libproot.so")

  fun supported(context: Context) = proot(context).canExecute()

  /**
   * Carpeta con **solo** las dos librerías de proot. Sus variables las hereda lo que corre dentro: apuntando a todas las de la
   * app, Termux cargaba la libc++ de PyroHorns (más antigua) en vez de la suya y «apt» no arrancaba.
   */
  private fun prootLibs(context: Context): File {
    val dir = File(base(context), "prootlibs").apply { mkdirs() }
    for (name in listOf("libtalloc.so", "libandroid-shmem.so")) {
      val link = File(dir, name)
      // Se rehace: la carpeta de la app cambia en cada actualización.
      link.delete()
      Os.symlink(File(context.applicationInfo.nativeLibraryDir, name).path, link.path)
    }
    return dir
  }

  /** Descomprime el sistema ya descargado y comprobado. Primero en una carpeta temporal: un corte no deja uno a medias. */
  fun install(context: Context, distro: String, archive: String) {
    val target = rootfs(context, distro)
    val tmp = File(base(context), "$distro.tmp")
    deleteTree(tmp)
    check(tmp.mkdirs()) { "No se pudo crear la carpeta de Linux." }
    if (distro == "termux") unzipTermux(archive, tmp) else untar(archive, tmp)
    deleteTree(target)
    check(tmp.renameTo(target)) { "No se pudo terminar la instalación." }
  }

  /**
   * Borra una carpeta de Linux **sin seguir enlaces**: `deleteRecursively` entra en las carpetas enlazadas, y un enlace hacia
   * /sdcard habría borrado archivos tuyos.
   */
  private fun deleteTree(file: File) {
    val mode = try {
      Os.lstat(file.path).st_mode
    } catch (_: Exception) {
      return
    }
    if (OsConstants.S_ISDIR(mode)) {
      try {
        Os.chmod(file.path, 448)
      } catch (_: Exception) {
      }
      file.listFiles()?.forEach { deleteTree(it) }
    }
    file.delete()
  }

  /** Ubuntu se quitó de la app (pedido del usuario, 2026-12-08): se libera lo que ocupaba. */
  fun removeRetired(context: Context) {
    for (name in listOf("ubuntu", "ubuntu.tmp")) deleteTree(File(base(context), name))
  }

  /** Nada fuera de la carpeta: ni con «..» ni pasando por un enlace creado antes. */
  private fun inside(root: File, name: String): File {
    val out = File(root, name)
    val parent = out.parentFile!!
    parent.mkdirs()
    check(parent.canonicalPath.startsWith(root.canonicalPath)) { "Archivo fuera de la carpeta: $name" }
    return out
  }

  private fun untar(archive: String, tmp: File) {
    TarArchiveInputStream(GZIPInputStream(FileInputStream(archive))).use { tar ->
      while (true) {
        val entry: TarArchiveEntry = tar.nextEntry ?: break
        val name = entry.name.removePrefix("./").trimEnd('/')
        if (name.isEmpty() || name == ".") continue
        val out = inside(tmp, name)
        when {
          entry.isDirectory -> out.mkdirs()
          entry.isSymbolicLink -> Os.symlink(entry.linkName, out.path)
          entry.isLink -> File(tmp, entry.linkName.removePrefix("./")).copyTo(out, overwrite = true)
          entry.isFile -> out.outputStream().use { tar.copyTo(it) }
          else -> continue
        }
        // El dueño siempre puede leer y escribir: si no, no podría actualizarse sin ser root de verdad.
        if (!entry.isSymbolicLink) Os.chmod(out.path, (entry.mode and 0xFFF) or if (entry.isDirectory) 448 else 384)
      }
    }
    // Android no tiene resolv.conf: sin esto no encuentra los servidores. En algunos es un enlace a un sitio que no existe.
    File(tmp, "etc/resolv.conf").run {
      delete()
      writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")
    }
    // apt intenta bajar con un usuario aparte, que dentro de proot no existe de verdad.
    File(tmp, "etc/apt/apt.conf.d").takeIf { it.isDirectory }?.let { File(it, "99pyrohorns").writeText("APT::Sandbox::User \"root\";\n") }
  }

  /** El paquete de Termux es un zip sin permisos, con los enlaces apuntados aparte («destino←enlace»). */
  private fun unzipTermux(archive: String, tmp: File) {
    val usr = File(tmp, "usr").apply { mkdirs() }
    File(tmp, "home/workspace").mkdirs()
    val links = mutableListOf<Pair<String, String>>()
    ZipInputStream(FileInputStream(archive)).use { zip ->
      while (true) {
        val entry = zip.nextEntry ?: break
        if (entry.name == "SYMLINKS.txt") {
          zip.bufferedReader().readText().lineSequence().filter { it.contains('←') }.forEach { links += it.substringBefore('←') to it.substringAfter('←') }
          continue
        }
        val name = entry.name.trimEnd('/')
        val out = inside(usr, name)
        if (entry.isDirectory) {
          out.mkdirs()
          continue
        }
        out.outputStream().use { zip.copyTo(it) }
        val program = name.startsWith("bin/") || name.startsWith("libexec") || name.startsWith("lib/apt/") || name.contains("/bin/") || name.endsWith(".sh")
        Os.chmod(out.path, if (program) 448 else 384)
      }
    }
    links.forEach { (to, from) -> Os.symlink(to, inside(usr, from.removePrefix("./")).path) }
    File(usr, "tmp").mkdirs()
  }

  /**
   * Corre un comando dentro de Alpine sin terminal y devuelve «código\nsalida». Se corta a los `seconds` segundos y se guarda como
   * mucho el final de la salida (ahí están los errores).
   */
  fun run(context: Context, script: String, shareStorage: Boolean, seconds: Int): String {
    check(installed(context, "alpine")) { "Linux no está instalado (menú → Terminal Alpine)." }
    val (program, args, env) = command(context, "alpine", shareStorage)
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

  /** Programa, argumentos (el primero es el nombre) y entorno para abrir una shell dentro del sistema. */
  fun command(context: Context, distro: String, shareStorage: Boolean): Triple<String, Array<String>, Array<String>> {
    val libs = context.applicationInfo.nativeLibraryDir
    val tmp = File(context.cacheDir, "proot").apply { mkdirs() }
    val termux = distro == "termux"
    val args = mutableListOf("proot", "--kill-on-exit", "--link2symlink")
    // Termux va con el usuario de la app (su «pkg» se niega a correr como root); los demás creen ser root.
    if (termux) {
      args += listOf("-b", "${rootfs(context, distro).path}:$TERMUX_FILES")
    } else {
      args += listOf("-0", "-r", rootfs(context, distro).path, "-b", "/dev", "-b", "/proc", "-b", "/sys")
    }
    val work = if (termux) "$TERMUX_FILES/home/workspace" else "/workspace"
    args += listOf("-b", "${workspace(context).path}:$work")
    if (shareStorage) args += listOf("-b", "/storage/emulated/0:/sdcard")
    val shell = when (distro) {
      "alpine" -> "/bin/sh"
      "termux" -> "$TERMUX_FILES/usr/bin/bash"
      else -> "/bin/bash"
    }
    args += listOf("-w", if (termux) "$TERMUX_FILES/home" else "/workspace", shell, "-l")
    val env = mutableListOf(
      "PROOT_LOADER=$libs/libproot_loader.so",
      "PROOT_TMP_DIR=${tmp.path}",
      "LD_LIBRARY_PATH=${prootLibs(context).path}",
      "TERM=xterm-256color",
      "LANG=C.UTF-8",
    )
    if (termux) {
      env += listOf(
        "PREFIX=$TERMUX_FILES/usr", "HOME=$TERMUX_FILES/home", "PATH=$TERMUX_FILES/usr/bin", "TMPDIR=$TERMUX_FILES/usr/tmp",
        "ANDROID_ROOT=/system", "ANDROID_DATA=/data",
      )
    } else {
      env += listOf("HOME=/root", "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin")
    }
    return Triple(proot(context).path, args.toTypedArray(), env.toTypedArray())
  }
}
