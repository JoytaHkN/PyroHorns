package expo.modules.pyrohornsllama

import android.content.Context
import android.net.Uri
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.util.zip.ZipInputStream
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * v1 etapa 3: el contenido de un documento elegido por el usuario. De PDF sale el texto; de DOCX y EPUB (que son zip) salen sus
 * XML/HTML, y la app los limpia. Los límites evitan que un archivo enorme se coma la memoria.
 */
object PyroHornsDocuments {
  private const val MAX_FILE = 30 * 1024 * 1024
  private const val MAX_TEXT = 1_500_000

  private fun readLimited(input: InputStream, limit: Int): ByteArray {
    val out = ByteArrayOutputStream()
    val buffer = ByteArray(64 * 1024)
    while (true) {
      val n = input.read(buffer)
      if (n < 0) break
      require(out.size() + n <= limit) { "El documento es demasiado grande." }
      out.write(buffer, 0, n)
    }
    return out.toByteArray()
  }

  fun read(context: Context, uri: String, kind: String): String {
    val stream = context.contentResolver.openInputStream(Uri.parse(uri)) ?: error("No se pudo abrir el documento.")
    stream.use { input ->
      return when (kind) {
        "pdf" -> {
          PDFBoxResourceLoader.init(context.applicationContext)
          PDDocument.load(readLimited(input, MAX_FILE)).use { PDFTextStripper().getText(it).take(MAX_TEXT) }
        }
        "docx", "epub", "pptx" -> {
          val parts = sortedMapOf<String, String>()
          var total = 0
          ZipInputStream(input).use { zip ->
            while (true) {
              val entry = zip.nextEntry ?: break
              val name = entry.name
              val slide = if (kind == "pptx") Regex("^ppt/(slides|notesSlides)/(?:slide|notesSlide)(\\d+)\\.xml$").find(name) else null
              val wanted = when (kind) {
                "docx" -> name == "word/document.xml"
                "pptx" -> slide != null
                else -> name.endsWith(".xhtml") || name.endsWith(".html") || name.endsWith(".htm")
              }
              if (!wanted) continue
              val bytes = readLimited(zip, MAX_FILE - total)
              total += bytes.size
              // Las diapositivas en su orden (la 10 después de la 9) y cada nota tras su diapositiva.
              val key = if (slide != null) slide.groupValues[2].padStart(5, '0') + (if (slide.groupValues[1] == "slides") "a" else "b") else name
              parts[key] = String(bytes, Charsets.UTF_8)
            }
          }
          parts.values.joinToString("\n").take(MAX_TEXT * 3)
        }
        else -> String(readLimited(input, MAX_TEXT * 3), Charsets.UTF_8)
      }
    }
  }

  /** Descomprime un .zip en la caché (sin carpetas, con topes de tamaño y cantidad) y devuelve JSON [{name, uri}]. */
  fun unzip(context: Context, uri: String): String {
    val folder = File(context.cacheDir, "material-zip-${System.currentTimeMillis()}").apply { mkdirs() }
    val stream = context.contentResolver.openInputStream(Uri.parse(uri)) ?: error("No se pudo abrir el archivo.")
    val out = JSONArray()
    var total = 0L
    ZipInputStream(stream).use { zip ->
      val buffer = ByteArray(256 * 1024)
      while (out.length() < 300) {
        val entry = zip.nextEntry ?: break
        // Solo el nombre del archivo: una ruta dentro del zip no puede escribir fuera de la carpeta.
        val name = entry.name.substringAfterLast('/')
        if (entry.isDirectory || name.isEmpty() || name.startsWith(".")) continue
        val target = File(folder, "${out.length()}-$name")
        target.outputStream().use { file ->
          while (true) {
            val n = zip.read(buffer)
            if (n < 0) break
            total += n
            require(total <= 600L * 1024 * 1024) { "El .zip pasa de 600 MB descomprimido." }
            file.write(buffer, 0, n)
          }
        }
        out.put(JSONObject().put("name", name).put("uri", Uri.fromFile(target).toString()))
      }
    }
    return out.toString()
  }
}
