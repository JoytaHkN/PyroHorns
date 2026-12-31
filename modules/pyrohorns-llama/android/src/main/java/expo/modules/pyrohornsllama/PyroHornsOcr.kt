package expo.modules.pyrohornsllama

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.googlecode.tesseract.android.TessBaseAPI
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.File
import org.json.JSONObject

/**
 * PDF escaneados (fotos de páginas): el texto de cada página, o su foto reconocida con Tesseract (Apache-2.0). El PDF se copia una
 * vez a la caché para poder abrirlo por páginas sin cargarlo entero en memoria; se borra al terminar.
 */
object PyroHornsOcr {
  /** Más que esto no se copia (un libro escaneado pesa cientos de MB). */
  private const val MAX_COPY = 600L * 1024 * 1024
  private const val MAX_TEXT = 3_000_000
  /** Puntos por pulgada al dibujar la página: con menos, el reconocimiento falla; con más, tarda sin ganar. */
  private const val DPI = 200f
  private const val MAX_SIDE = 2600

  private var source: String? = null
  private var file: File? = null
  private var descriptor: ParcelFileDescriptor? = null
  private var renderer: PdfRenderer? = null
  private var tess: TessBaseAPI? = null
  private var tessKey: String? = null

  @Synchronized
  private fun open(context: Context, uri: String): File {
    if (source == uri && file?.exists() == true) return file!!
    close()
    val target = File(context.cacheDir, "ocr-actual.pdf")
    val stream = context.contentResolver.openInputStream(Uri.parse(uri)) ?: error("No se pudo abrir el documento.")
    stream.use { input ->
      target.outputStream().use { out ->
        val buffer = ByteArray(256 * 1024)
        var total = 0L
        while (true) {
          val n = input.read(buffer)
          if (n < 0) break
          total += n
          require(total <= MAX_COPY) { "El PDF pasa de 600 MB." }
          out.write(buffer, 0, n)
        }
      }
    }
    file = target
    source = uri
    return target
  }

  /** El texto de cada página, en orden; vacío si la página es una foto. */
  @Synchronized
  fun pageTexts(context: Context, uri: String): List<String> {
    val pdf = open(context, uri)
    PDFBoxResourceLoader.init(context.applicationContext)
    PDDocument.load(pdf, MemoryUsageSetting.setupTempFileOnly()).use { doc ->
      val stripper = PDFTextStripper()
      val out = ArrayList<String>(doc.numberOfPages)
      var total = 0
      for (page in 1..doc.numberOfPages) {
        stripper.startPage = page
        stripper.endPage = page
        val text = if (total < MAX_TEXT) stripper.getText(doc) else ""
        total += text.length
        out.add(text)
      }
      return out
    }
  }

  /** Reconoce la página `index` (desde 0). Devuelve {"text": …, "confidence": 0-100}. */
  @Synchronized
  fun recognize(context: Context, uri: String, index: Int, dataDir: String, language: String): String {
    val pdf = open(context, uri)
    val pdfRenderer = renderer ?: PdfRenderer(ParcelFileDescriptor.open(pdf, ParcelFileDescriptor.MODE_READ_ONLY).also { descriptor = it }).also { renderer = it }
    require(index in 0 until pdfRenderer.pageCount) { "La página no existe." }
    val bitmap = pdfRenderer.openPage(index).use { page ->
      var scale = DPI / 72f
      val longest = maxOf(page.width, page.height) * scale
      if (longest > MAX_SIDE) scale *= MAX_SIDE / longest
      val bmp = Bitmap.createBitmap(maxOf(1, (page.width * scale).toInt()), maxOf(1, (page.height * scale).toInt()), Bitmap.Config.ARGB_8888)
      // El PDF dibuja sobre transparente: sin fondo blanco, el reconocimiento ve negro sobre negro.
      bmp.eraseColor(Color.WHITE)
      page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
      bmp
    }
    try {
      return read(bitmap, dataDir, language)
    } finally {
      bitmap.recycle()
    }
  }

  /** P061: dibuja la página `index` (desde 0) en el PNG `out`, con su lado mayor en `maxSide` píxeles, para verla en la app. */
  @Synchronized
  fun renderPage(context: Context, uri: String, index: Int, out: String, maxSide: Int): String {
    val pdf = open(context, uri)
    val pdfRenderer = renderer ?: PdfRenderer(ParcelFileDescriptor.open(pdf, ParcelFileDescriptor.MODE_READ_ONLY).also { descriptor = it }).also { renderer = it }
    require(index in 0 until pdfRenderer.pageCount) { "La página no existe." }
    val side = maxSide.coerceIn(400, MAX_SIDE)
    val bitmap = pdfRenderer.openPage(index).use { page ->
      val scale = side.toFloat() / maxOf(1, maxOf(page.width, page.height))
      val bmp = Bitmap.createBitmap(maxOf(1, (page.width * scale).toInt()), maxOf(1, (page.height * scale).toInt()), Bitmap.Config.ARGB_8888)
      bmp.eraseColor(Color.WHITE)
      page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      bmp
    }
    try {
      val target = File(out)
      target.parentFile?.mkdirs()
      target.outputStream().use { stream -> check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)) { "No se pudo guardar la página." } }
      return target.absolutePath
    } finally {
      bitmap.recycle()
    }
  }

  /** El texto de una foto (apuntes, capturas, diapositivas). */
  @Synchronized
  fun recognizeImage(context: Context, uri: String, dataDir: String, language: String): String {
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it, null, size) }
    var sample = 1
    while (maxOf(size.outWidth, size.outHeight) / sample > MAX_SIDE) sample *= 2
    val options = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val bitmap = context.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it, null, options) } ?: error("No se pudo abrir la imagen.")
    try {
      return read(bitmap, dataDir, language)
    } finally {
      bitmap.recycle()
    }
  }

  private fun read(bitmap: Bitmap, dataDir: String, language: String): String {
      val key = "$dataDir|$language"
      val api = if (tessKey == key && tess != null) tess!! else {
        tess?.recycle()
        TessBaseAPI().also {
          check(it.init(dataDir, language)) { "No se pudo cargar el idioma del reconocimiento." }
          it.setPageSegMode(TessBaseAPI.PageSegMode.PSM_AUTO)
          tess = it
          tessKey = key
        }
      }
      api.setImage(bitmap)
      val text = api.utF8Text ?: ""
      val confidence = api.meanConfidence()
      api.clear()
      return JSONObject().put("text", text).put("confidence", confidence).toString()
  }

  /** Libera el PDF copiado, el dibujante de páginas y el reconocedor. */
  @Synchronized
  fun close() {
    try {
      renderer?.close()
    } catch (_: Exception) {
    }
    try {
      descriptor?.close()
    } catch (_: Exception) {
    }
    tess?.recycle()
    renderer = null
    descriptor = null
    tess = null
    tessKey = null
    file?.delete()
    file = null
    source = null
  }
}
