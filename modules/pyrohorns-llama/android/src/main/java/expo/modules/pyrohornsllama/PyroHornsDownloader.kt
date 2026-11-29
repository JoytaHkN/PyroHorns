package expo.modules.pyrohornsllama

import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/**
 * Descarga de modelos grandes (P44): va a «destino.part» y solo al completarse toma su nombre, así un corte no deja un
 * modelo incompleto que parezca válido. Si queda a medias, la siguiente vez continúa donde iba.
 */
object PyroHornsDownloader {
  private val cancelled: MutableSet<String> = ConcurrentHashMap.newKeySet()

  fun cancel(dest: String) {
    cancelled.add(dest)
  }

  /** false si se canceló (lo descargado se conserva). `progress` recibe bytes guardados y totales. */
  fun download(url: String, dest: String, progress: (Long, Long) -> Unit): Boolean {
    cancelled.remove(dest)
    val part = File("$dest.part")
    part.parentFile?.mkdirs()
    var have = if (part.exists()) part.length() else 0L
    val connection = open(url, have)
    try {
      val code = connection.responseCode
      // 416: ya estaba entero.
      if (code != 416) {
        check(code == 200 || code == 206) { "El servidor respondió $code." }
        if (code == 200) have = 0
        val total = have + connection.contentLengthLong.coerceAtLeast(0)
        connection.inputStream.use { input ->
          FileOutputStream(part, have > 0).use { output ->
            val buffer = ByteArray(1 shl 17)
            var told = 0L
            while (true) {
              if (cancelled.remove(dest)) return false
              val read = input.read(buffer)
              if (read < 0) break
              output.write(buffer, 0, read)
              have += read
              val now = System.currentTimeMillis()
              if (now - told > 700) {
                told = now
                progress(have, total)
              }
            }
          }
        }
        check(total <= 0 || have >= total) { "La descarga se cortó. Tócala otra vez para continuar." }
      }
    } finally {
      connection.disconnect()
    }
    val target = File(dest)
    if (target.exists()) target.delete()
    check(part.renameTo(target)) { "No se pudo guardar el archivo." }
    return true
  }

  // Las redirecciones se siguen a mano para que la petición de continuar (Range) llegue al servidor de los archivos.
  private fun open(url: String, from: Long): HttpURLConnection {
    var address = URL(url)
    repeat(6) {
      check(address.protocol == "https") { "Solo se descarga por HTTPS." }
      val connection = address.openConnection() as HttpURLConnection
      connection.instanceFollowRedirects = false
      connection.connectTimeout = 30_000
      connection.readTimeout = 60_000
      connection.setRequestProperty("User-Agent", "PyroHorns")
      connection.setRequestProperty("Accept-Encoding", "identity")
      if (from > 0) connection.setRequestProperty("Range", "bytes=$from-")
      if (connection.responseCode !in 300..399) return connection
      val next = connection.getHeaderField("Location") ?: return connection
      connection.disconnect()
      address = URL(address, next)
    }
    error("Demasiadas redirecciones.")
  }
}
