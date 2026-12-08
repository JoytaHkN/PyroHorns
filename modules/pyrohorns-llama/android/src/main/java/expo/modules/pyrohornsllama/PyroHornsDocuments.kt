package expo.modules.pyrohornsllama

import android.content.Context
import android.net.Uri
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.util.zip.ZipInputStream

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
        "docx", "epub" -> {
          val parts = sortedMapOf<String, String>()
          var total = 0
          ZipInputStream(input).use { zip ->
            while (true) {
              val entry = zip.nextEntry ?: break
              val name = entry.name
              val wanted = if (kind == "docx") name == "word/document.xml" else name.endsWith(".xhtml") || name.endsWith(".html") || name.endsWith(".htm")
              if (!wanted) continue
              val bytes = readLimited(zip, MAX_FILE - total)
              total += bytes.size
              parts[name] = String(bytes, Charsets.UTF_8)
            }
          }
          parts.values.joinToString("\n").take(MAX_TEXT * 3)
        }
        else -> String(readLimited(input, MAX_TEXT * 3), Charsets.UTF_8)
      }
    }
  }
}
