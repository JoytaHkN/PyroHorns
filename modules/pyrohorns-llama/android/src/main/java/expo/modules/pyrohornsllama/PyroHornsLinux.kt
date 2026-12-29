package expo.modules.pyrohornsllama

import android.content.Context
import android.net.ConnectivityManager
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.io.FileInputStream
import java.util.zip.GZIPInputStream
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream

/**
 * v1 etapa 4a: Debian Linux dentro de la app, con proot (GPL-2.0, de Termux; se ejecuta como programa aparte). El sistema vive en
 * la carpeta privada de la app y solo ve su carpeta de trabajo y, con «Todo el almacenamiento» (S3), /sdcard.
 */
object PyroHornsLinux {
  private val DISTROS = setOf("debian")

  private fun base(context: Context) = File(context.filesDir, "linux")

  fun rootfs(context: Context, distro: String): File {
    require(distro in DISTROS) { "Sistema desconocido." }
    return File(base(context), distro)
  }

  fun workspace(context: Context) = File(base(context), "workspace").apply { mkdirs() }

  fun installed(context: Context, distro: String) = File(rootfs(context, distro), "etc/debian_version").exists()

  /** Alpine se eliminó de la app (2026-12-14): si había uno instalado, se borra su sistema (solo el sistema; el espacio de trabajo no se toca). */
  fun removeAlpine(context: Context) {
    for (name in listOf("alpine", "alpine.tmp")) {
      val old = File(base(context), name)
      if (old.exists()) deleteTree(old)
    }
  }

  private fun proot(context: Context) = File(context.applicationInfo.nativeLibraryDir, "libproot.so")

  fun supported(context: Context) = proot(context).canExecute()

  /**
   * Carpeta con **solo** las dos librerías de proot. Sus variables las hereda lo que corre dentro: apuntando a todas las de la
   * app, un sistema de dentro podía cargar la libc++ de PyroHorns en vez de la suya (pasó con Termux).
   */
  @Synchronized
  private fun prootLibs(context: Context): File {
    val dir = File(base(context), "prootlibs").apply { mkdirs() }
    for (name in listOf("libtalloc.so", "libandroid-shmem.so")) {
      val link = File(dir, name)
      val target = File(context.applicationInfo.nativeLibraryDir, name).path
      // Se rehace solo si apunta a otro sitio (la carpeta de la app cambia en cada actualización). Antes se borraba en cada orden:
      // con órdenes a la vez, otra podía arrancar proot justo sin la librería o fallar al crear el enlace («File exists»).
      val now = try { Os.readlink(link.path) } catch (_: Exception) { null }
      if (now == target) continue
      link.delete()
      Os.symlink(target, link.path)
    }
    return dir
  }

  /** Descomprime el sistema ya descargado y comprobado. Primero en una carpeta temporal: un corte no deja uno a medias. */
  fun install(context: Context, distro: String, archive: String) {
    val target = rootfs(context, distro)
    val tmp = File(base(context), "$distro.tmp")
    deleteTree(tmp)
    check(tmp.mkdirs()) { "No se pudo crear la carpeta de Linux." }
    untar(archive, tmp)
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

  /** Ubuntu y Termux se quitaron de la app (pedido del usuario, 2026-12-08): se libera lo que ocupaban. */
  fun removeRetired(context: Context) {
    for (name in listOf("ubuntu", "ubuntu.tmp", "termux", "termux.tmp")) deleteTree(File(base(context), name))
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

  /**
   * Corre un comando dentro de Debian sin terminal y devuelve «código\nsalida». Se corta a los `seconds` segundos y se guarda como
   * mucho el final de la salida (ahí están los errores).
   */
  fun run(context: Context, script: String, shareStorage: Boolean, seconds: Int): String {
    check(installed(context, "debian")) { "Debian no está instalado (menú → Terminal)." }
    val (program, args, env) = command(context, "debian", shareStorage)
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

  /**
   * Las DNS de Debian son las de la red que hay AHORA (wifi o datos móviles), con 1.1.1.1 y 8.8.8.8 de respaldo. Antes eran siempre
   * las públicas, escritas al instalar: algunas redes móviles no dejan salir a DNS ajenas (o solo resuelven bien con las de la
   * operadora, p. ej. DNS64 en redes solo IPv6), y todo lo que usa Debian (git, apt, el Taller) parecía bloqueado con datos.
   * Se rehace cada vez que se abre una sesión; si algo falla se deja el archivo como estaba.
   */
  @Synchronized
  private fun refreshDns(context: Context, distro: String) {
    try {
      val file = File(rootfs(context, distro), "etc/resolv.conf")
      if (file.parentFile?.isDirectory != true) return
      val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      val network = cm.activeNetwork
      val own = (if (network != null) cm.getLinkProperties(network)?.dnsServers else null)
        ?.filter { !it.isLinkLocalAddress && !it.isLoopbackAddress && !it.isAnyLocalAddress }
        ?.mapNotNull { it.hostAddress?.substringBefore('%') }
        ?: emptyList()
      // glibc solo usa tres.
      val servers = (own.take(2) + listOf("1.1.1.1", "8.8.8.8")).distinct().take(3)
      val text = servers.joinToString("") { "nameserver $it\n" }
      if (file.exists() && !java.nio.file.Files.isSymbolicLink(file.toPath()) && file.readText() == text) return
      file.delete()
      file.writeText(text)
    } catch (_: Exception) {
      // Sin permiso o sin red: se queda con lo que había.
    }
  }

  /** Programa, argumentos (el primero es el nombre) y entorno para abrir una shell dentro del sistema. */
  fun command(context: Context, distro: String, shareStorage: Boolean): Triple<String, Array<String>, Array<String>> {
    refreshDns(context, distro)
    val libs = context.applicationInfo.nativeLibraryDir
    val tmp = File(context.cacheDir, "proot").apply { mkdirs() }
    val args = mutableListOf(
      "proot", "--kill-on-exit", "--link2symlink", "-0", "-r", rootfs(context, distro).path,
      "-b", "/dev", "-b", "/proc", "-b", "/sys", "-b", "${workspace(context).path}:/workspace",
    )
    if (shareStorage) args += listOf("-b", "/storage/emulated/0:/sdcard")
    args += listOf("-w", "/workspace", "/bin/bash", "-l")
    val env = arrayOf(
      "PROOT_LOADER=$libs/libproot_loader.so",
      "PROOT_TMP_DIR=${tmp.path}",
      "LD_LIBRARY_PATH=${prootLibs(context).path}",
      "HOME=/root",
      "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
      "TERM=xterm-256color",
      "LANG=C.UTF-8",
    )
    return Triple(proot(context).path, args.toTypedArray(), env)
  }
}
