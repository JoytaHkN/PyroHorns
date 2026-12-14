package expo.modules.pyrohornsllama

import android.content.Context
import android.net.Uri
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.font.PDType1Font
import com.tom_roush.pdfbox.pdmodel.graphics.image.PDImageXObject
import com.tom_roush.pdfbox.pdmodel.graphics.state.RenderingMode
import org.json.JSONArray
import org.json.JSONObject
import org.opencv.android.OpenCVLoader
import org.opencv.core.Core
import org.opencv.core.CvType
import org.opencv.core.Mat
import org.opencv.core.MatOfInt
import org.opencv.core.MatOfPoint
import org.opencv.core.MatOfPoint2f
import org.opencv.core.Point
import org.opencv.core.Scalar
import org.opencv.core.Size
import org.opencv.imgcodecs.Imgcodecs
import org.opencv.imgproc.Imgproc
import java.io.File
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Escáner de documentos de PyroHorns: algoritmo propio (OpenCV, Apache-2.0), validado primero en `scripts/scanner/escaner.py` con fotos sintéticas
 * y pasado aquí paso a paso. Detecta el papel (bordes, diferencia con la mesa, brillo y color), lo endereza y lo limpia (quita sombras y manchas
 * dividiendo por el «papel sin tinta», realza la tinta). Las esquinas van en píxeles de la imagen ya orientada (como la ve el usuario).
 */
object PyroHornsScanner {
  private var ready = false
  private const val DETECT_SIDE = 640.0

  private fun init() {
    if (ready) return
    check(OpenCVLoader.initLocal()) { "No se pudo cargar OpenCV." }
    ready = true
  }

  private fun load(path: String): Mat {
    init()
    val clean = Uri.decode(path.removePrefix("file://"))
    // OpenCV respeta la orientación EXIF de las fotos: lo que ve el usuario es lo que se procesa.
    val m = Imgcodecs.imread(clean, Imgcodecs.IMREAD_COLOR)
    require(!m.empty()) { "No se pudo abrir la imagen." }
    return m
  }

  // ---- Geometría ----

  private fun order(pts: List<Point>): List<Point> {
    val sum = pts.map { it.x + it.y }
    val diff = pts.map { it.y - it.x }
    return listOf(pts[sum.indexOf(sum.min())], pts[diff.indexOf(diff.min())], pts[sum.indexOf(sum.max())], pts[diff.indexOf(diff.max())])
  }

  private fun area(q: List<Point>): Double {
    var s = 0.0
    for (i in 0 until 4) {
      val a = q[i]
      val b = q[(i + 1) % 4]
      s += a.x * b.y - b.x * a.y
    }
    return abs(s) / 2.0
  }

  /** 1 si los cuatro ángulos son rectos; baja a 0 al deformarse. */
  private fun angleScore(q: List<Point>): Double {
    var score = 1.0
    for (i in 0 until 4) {
      val a = q[(i + 3) % 4]
      val b = q[i]
      val c = q[(i + 1) % 4]
      val v1x = a.x - b.x
      val v1y = a.y - b.y
      val v2x = c.x - b.x
      val v2y = c.y - b.y
      val cos = abs((v1x * v2x + v1y * v2y) / (hypot(v1x, v1y) * hypot(v2x, v2y) + 1e-9))
      score = min(score, 1.0 - min(1.0, cos / 0.8))
    }
    return max(0.0, score)
  }

  /** Qué parte del contorno cae sobre bordes nítidos: el canto de un papel los tiene; el límite de una sombra, no. */
  private fun support(edges: Mat, q: List<Point>): Double {
    var hit = 0
    var total = 0
    for (i in 0 until 4) {
      val a = q[i]
      val b = q[(i + 1) % 4]
      for (n in 0 until 40) {
        val t = 0.05 + 0.9 * n / 39.0
        val x = (a.x + (b.x - a.x) * t).roundToInt().coerceIn(0, edges.cols() - 1)
        val y = (a.y + (b.y - a.y) * t).roundToInt().coerceIn(0, edges.rows() - 1)
        total++
        if (edges.get(y, x)[0] > 0.0) hit++
      }
    }
    return hit.toDouble() / max(1, total)
  }

  private fun candidates(mask: Mat, areaMin: Double, areaMax: Double): List<List<Point>> {
    val out = ArrayList<List<Point>>()
    val contours = ArrayList<MatOfPoint>()
    Imgproc.findContours(mask.clone(), contours, Mat(), Imgproc.RETR_LIST, Imgproc.CHAIN_APPROX_SIMPLE)
    for (c in contours.sortedByDescending { Imgproc.contourArea(it) }.take(8)) {
      val ar = Imgproc.contourArea(c)
      if (ar < areaMin || ar > areaMax) continue
      val idx = MatOfInt()
      Imgproc.convexHull(c, idx)
      val pts = c.toArray()
      val hull = MatOfPoint2f(*idx.toArray().map { pts[it] }.toTypedArray())
      val peri = Imgproc.arcLength(hull, true)
      var found: List<Point>? = null
      for (eps in doubleArrayOf(0.02, 0.03, 0.045)) {
        val approx = MatOfPoint2f()
        Imgproc.approxPolyDP(hull, approx, eps * peri, true)
        if (approx.rows() == 4 && Imgproc.isContourConvex(MatOfPoint(*approx.toArray()))) {
          found = approx.toList()
          break
        }
      }
      if (found == null) {
        // Sin cuadrilátero limpio (esquina doblada, mano encima): el rectángulo mínimo que lo contiene.
        val box = Imgproc.minAreaRect(hull)
        val p = arrayOfNulls<Point>(4)
        box.points(p)
        found = p.filterNotNull()
      }
      out.add(found)
    }
    return out
  }

  private fun percentile(m: Mat, p: Double, step: Int = 3): Double {
    val n = m.rows() * m.cols()
    val all = FloatArray(n)
    m.get(0, 0, all)
    val sample = FloatArray((n + step - 1) / step) { all[it * step] }
    sample.sort()
    return sample[((sample.size - 1) * p / 100.0).toInt().coerceIn(0, sample.size - 1)].toDouble()
  }

  // ---- Detección ----

  /** Esquinas del papel en píxeles de la imagen, si se encontró y con qué confianza (0..1). */
  fun detect(path: String, minArea: Double): String {
    val img = load(path)
    val w = img.cols()
    val h = img.rows()
    var k = DETECT_SIDE / max(w, h)
    val small = Mat()
    if (k < 1.0) Imgproc.resize(img, small, Size(Math.round(w * k).toDouble(), Math.round(h * k).toDouble()), 0.0, 0.0, Imgproc.INTER_AREA) else img.copyTo(small)
    k = small.cols().toDouble() / w
    val sw = small.cols()
    val sh = small.rows()
    val areaAll = (sw * sh).toDouble()
    val gray = Mat()
    Imgproc.cvtColor(small, gray, Imgproc.COLOR_BGR2GRAY)
    val blur = Mat()
    Imgproc.GaussianBlur(gray, blur, Size(5.0, 5.0), 0.0)

    val masks = ArrayList<Mat>()
    // 1) bordes: umbrales sacados de la fuerza de los bordes de esta foto
    val gx = Mat()
    val gy = Mat()
    Imgproc.Sobel(blur, gx, CvType.CV_32F, 1, 0, 3)
    Imgproc.Sobel(blur, gy, CvType.CV_32F, 0, 1, 3)
    val mag = Mat()
    Core.magnitude(gx, gy, mag)
    val hi = max(30.0, percentile(mag, 93.0))
    val edges = Mat()
    Imgproc.Canny(blur, edges, 0.4 * hi / 4, hi / 4)
    val sharp = Mat()
    Imgproc.Canny(blur, sharp, 0.5 * hi / 4, hi / 4)
    Imgproc.dilate(sharp, sharp, Mat.ones(5, 5, CvType.CV_8U))
    Imgproc.morphologyEx(edges, edges, Imgproc.MORPH_CLOSE, Imgproc.getStructuringElement(Imgproc.MORPH_RECT, Size(5.0, 5.0)), Point(-1.0, -1.0), 2)
    masks.add(edges)

    // 1b) lo que no se parece a lo que hay en el borde de la foto (la mesa): el papel suele estar al centro
    val lab = Mat()
    Imgproc.cvtColor(small, lab, Imgproc.COLOR_BGR2Lab)
    val lab32 = Mat()
    lab.convertTo(lab32, CvType.CV_32FC3)
    val band = max(3, (0.04 * min(sh, sw)).toInt())
    val ring = ArrayList<FloatArray>()
    fun take(r0: Int, r1: Int, c0: Int, c1: Int) {
      val px = FloatArray(3)
      for (y in r0 until r1) for (x in c0 until c1) {
        lab32.get(y, x, px)
        ring.add(px.copyOf())
      }
    }
    take(0, band, 0, sw)
    take(sh - band, sh, 0, sw)
    take(band, sh - band, 0, band)
    take(band, sh - band, sw - band, sw)
    val table = DoubleArray(3) { c -> ring.map { it[c] }.sorted()[ring.size / 2].toDouble() }
    val diff = Mat()
    Core.subtract(lab32, Scalar(table[0], table[1], table[2]), diff)
    val sq = Mat()
    Core.multiply(diff, diff, sq)
    val chans = ArrayList<Mat>()
    Core.split(sq, chans)
    val dist = Mat()
    Core.add(chans[0], chans[1], dist)
    Core.add(dist, chans[2], dist)
    Core.sqrt(dist, dist)
    val scale = 255.0 / max(30.0, percentile(dist, 99.0))
    val dist8 = Mat()
    dist.convertTo(dist8, CvType.CV_8U, scale)
    Imgproc.GaussianBlur(dist8, dist8, Size(7.0, 7.0), 0.0)
    val far = Mat()
    Imgproc.threshold(dist8, far, 0.0, 255.0, Imgproc.THRESH_BINARY + Imgproc.THRESH_OTSU)
    Imgproc.morphologyEx(far, far, Imgproc.MORPH_CLOSE, Imgproc.getStructuringElement(Imgproc.MORPH_RECT, Size(9.0, 9.0)), Point(-1.0, -1.0), 2)
    masks.add(far)

    // 2) el papel es más claro que lo que lo rodea
    val otsu = Mat()
    Imgproc.threshold(blur, otsu, 0.0, 255.0, Imgproc.THRESH_BINARY + Imgproc.THRESH_OTSU)
    Imgproc.morphologyEx(otsu, otsu, Imgproc.MORPH_CLOSE, Imgproc.getStructuringElement(Imgproc.MORPH_RECT, Size(9.0, 9.0)), Point(-1.0, -1.0), 2)
    masks.add(otsu)

    // 3) poca saturación y mucho brillo (papel blanco sobre mesa de color)
    val hsv = Mat()
    Imgproc.cvtColor(small, hsv, Imgproc.COLOR_BGR2HSV)
    val pale = Mat()
    Core.inRange(hsv, Scalar(0.0, 0.0, 120.0), Scalar(180.0, 70.0, 255.0), pale)
    Imgproc.morphologyEx(pale, pale, Imgproc.MORPH_OPEN, Mat.ones(5, 5, CvType.CV_8U))
    masks.add(pale)

    // Primero solo los contornos con bordes nítidos (un papel); si no hay ninguno, se acepta lo mejor que haya.
    var best: List<Point>? = null
    var bestScore = 0.0
    for (need in doubleArrayOf(0.4, 0.0)) {
      for (m in masks) {
        for (raw in candidates(m, minArea * areaAll, 0.92 * areaAll)) {
          val q = order(raw)
          val a = area(q) / areaAll
          val rect = angleScore(q)
          val sup = support(sharp, q)
          val margin = 3
          val touching = q.count { it.x < margin || it.y < margin || it.x > sw - 1 - margin || it.y > sh - 1 - margin }
          if (touching >= 3 || sup < need) continue
          val score = a * (0.35 + 0.65 * rect) * (1.0 - 0.15 * touching) * (0.25 + 0.75 * sup)
          if (score > bestScore) {
            best = q
            bestScore = score
          }
        }
      }
      if (best != null) break
    }

    val corners: List<Point>
    val found: Boolean
    if (best == null || bestScore < minArea * 0.8) {
      val inset = 0.04
      corners = listOf(Point(inset * w, inset * h), Point((1 - inset) * w, inset * h), Point((1 - inset) * w, (1 - inset) * h), Point(inset * w, (1 - inset) * h))
      found = false
    } else {
      corners = best.map { Point(it.x / k, it.y / k) }
      found = true
    }
    val arr = JSONArray()
    for (p in corners) arr.put(p.x).put(p.y)
    return JSONObject().put("w", w).put("h", h).put("corners", arr).put("found", found).put("confidence", if (found) min(1.0, bestScore * 1.6) else 0.0).toString()
  }

  // ---- Enderezar y limpiar ----

  private fun background(channel: Mat): Mat {
    val h = channel.rows()
    val w = channel.cols()
    val k = 1.0 / max(1, (max(h, w) / 480.0).roundToInt())
    val small = Mat()
    Imgproc.resize(channel, small, Size(0.0, 0.0), k, k, Imgproc.INTER_AREA)
    val size = max(5, (min(small.rows(), small.cols()) / 14.0).roundToInt()) or 1
    val bg = Mat()
    Imgproc.dilate(small, bg, Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, Size(size.toDouble(), size.toDouble())))
    Imgproc.medianBlur(bg, bg, size)
    Imgproc.GaussianBlur(bg, bg, Size(0.0, 0.0), size / 2.0)
    val big = Mat()
    Imgproc.resize(bg, big, Size(w.toDouble(), h.toDouble()), 0.0, 0.0, Imgproc.INTER_LINEAR)
    return big
  }

  /** Quita sombras y manchas del fondo dividiendo por el papel estimado (por canal, para conservar el color). */
  private fun flatten(img: Mat): Mat {
    val chans = ArrayList<Mat>()
    Core.split(img, chans)
    val out = ArrayList<Mat>()
    for (c in chans) {
      val bg = background(c)
      Core.max(bg, Scalar(1.0), bg)
      val r = Mat()
      Core.divide(c, bg, r, 255.0, CvType.CV_8U)
      out.add(r)
    }
    val merged = Mat()
    Core.merge(out, merged)
    return merged
  }

  /** Blanco bien blanco y tinta bien oscura: se estira entre dos percentiles. */
  private fun stretch(img: Mat, lo: Double, hi: Double): Mat {
    val gray = Mat()
    if (img.channels() == 1) img.copyTo(gray) else Imgproc.cvtColor(img, gray, Imgproc.COLOR_BGR2GRAY)
    val small = Mat()
    val k = min(1.0, 400.0 / max(gray.rows(), gray.cols()))
    Imgproc.resize(gray, small, Size(0.0, 0.0), k, k, Imgproc.INTER_AREA)
    val f = Mat()
    small.convertTo(f, CvType.CV_32F)
    val a = percentile(f, lo, 1)
    val b = max(percentile(f, hi, 1), a + 40)
    val out = Mat()
    img.convertTo(out, CvType.CV_8U, 255.0 / (b - a), -a * 255.0 / (b - a))
    return out
  }

  private fun sharpen(img: Mat, amount: Double): Mat {
    val blur = Mat()
    Imgproc.GaussianBlur(img, blur, Size(0.0, 0.0), 1.2)
    val out = Mat()
    Core.addWeighted(img, 1 + amount, blur, -amount, 0.0, out)
    return out
  }

  private fun saturate(img: Mat, factor: Double): Mat {
    val hsv = Mat()
    Imgproc.cvtColor(img, hsv, Imgproc.COLOR_BGR2HSV)
    val ch = ArrayList<Mat>()
    Core.split(hsv, ch)
    ch[1].convertTo(ch[1], -1, factor, 0.0)
    Core.merge(ch, hsv)
    val out = Mat()
    Imgproc.cvtColor(hsv, out, Imgproc.COLOR_HSV2BGR)
    return out
  }

  /** Filtros: original, magic (color limpio), vivid (color intenso), gray, bw (blanco y negro), recibo (alto contraste). */
  private fun enhance(img: Mat, mode: String): Mat {
    if (mode == "original") return img
    val flat = flatten(img)
    return when (mode) {
      "magic" -> saturate(sharpen(stretch(flat, 0.5, 97.0), 0.5), 1.15)
      "vivid" -> saturate(sharpen(stretch(flat, 1.0, 96.0), 0.4), 1.4)
      "gray" -> {
        val g = Mat()
        Imgproc.cvtColor(flat, g, Imgproc.COLOR_BGR2GRAY)
        sharpen(stretch(g, 0.5, 97.0), 0.5)
      }
      "bw", "recibo" -> {
        val g = Mat()
        Imgproc.cvtColor(flat, g, Imgproc.COLOR_BGR2GRAY)
        Imgproc.GaussianBlur(g, g, Size(0.0, 0.0), 0.8)
        val block = max(15, (min(g.rows(), g.cols()) / 24.0).toInt()) or 1
        val bw = Mat()
        Imgproc.adaptiveThreshold(g, bw, 255.0, Imgproc.ADAPTIVE_THRESH_GAUSSIAN_C, Imgproc.THRESH_BINARY, block, if (mode == "bw") 12.0 else 8.0)
        if (mode == "bw") Imgproc.morphologyEx(bw, bw, Imgproc.MORPH_OPEN, Mat.ones(2, 2, CvType.CV_8U))
        bw
      }
      else -> img
    }
  }

  /**
   * Endereza el papel con sus cuatro esquinas, recorta el borde, aplica el filtro y gira (`rotate`: 0, 90, 180 o 270). Escribe un JPEG.
   * `maxSide`: lado largo máximo del resultado (vistas previas rápidas con 900; el definitivo con 2400).
   */
  fun process(path: String, cornersJson: String, mode: String, rotate: Int, out: String, maxSide: Int): String {
    val img = load(path)
    val c = JSONArray(cornersJson)
    val q = order((0 until 4).map { Point(c.getDouble(it * 2), c.getDouble(it * 2 + 1)) })
    val width = max(hypot(q[1].x - q[0].x, q[1].y - q[0].y), hypot(q[2].x - q[3].x, q[2].y - q[3].y))
    val height = max(hypot(q[3].x - q[0].x, q[3].y - q[0].y), hypot(q[2].x - q[1].x, q[2].y - q[1].y))
    val k = min(1.0, maxSide / max(width, height))
    val tw = max(32, (width * k).roundToInt())
    val th = max(32, (height * k).roundToInt())
    val src = MatOfPoint2f(*q.toTypedArray())
    val dst = MatOfPoint2f(Point(0.0, 0.0), Point(tw - 1.0, 0.0), Point(tw - 1.0, th - 1.0), Point(0.0, th - 1.0))
    val m = Imgproc.getPerspectiveTransform(src, dst)
    var page = Mat()
    Imgproc.warpPerspective(img, page, m, Size(tw.toDouble(), th.toDouble()), Imgproc.INTER_CUBIC, Core.BORDER_REPLICATE)
    // Se recorta el borde: ahí la mesa se cuela y ensucia el filtro.
    val trim = max(2, (0.006 * min(tw, th)).roundToInt())
    page = Mat(page, org.opencv.core.Rect(trim, trim, tw - 2 * trim, th - 2 * trim)).clone()
    var result = enhance(page, mode)
    when (((rotate % 360) + 360) % 360) {
      90 -> Core.rotate(result, result, Core.ROTATE_90_CLOCKWISE)
      180 -> Core.rotate(result, result, Core.ROTATE_180)
      270 -> Core.rotate(result, result, Core.ROTATE_90_COUNTERCLOCKWISE)
    }
    File(out).parentFile?.mkdirs()
    check(Imgcodecs.imwrite(out, result, MatOfInt(Imgcodecs.IMWRITE_JPEG_QUALITY, 92))) { "No se pudo guardar la imagen." }
    return JSONObject().put("path", out).put("w", result.cols()).put("h", result.rows()).toString()
  }

  /**
   * Identificaciones (carnet, licencia): el frente y el reverso en una sola hoja blanca tamaño A4 (2480×3508, 300 ppp), uno sobre otro y
   * centrados, como los deja CamScanner. Si falta el reverso, queda solo el frente.
   */
  fun compose(front: String, back: String, out: String): String {
    init()
    val sheet = Mat(3508, 2480, CvType.CV_8UC3, Scalar(255.0, 255.0, 255.0))
    val images = listOf(front, back).filter { it.isNotBlank() }.map { load(it) }
    val slot = 3508 / 2
    images.forEachIndexed { i, card ->
      val k = min(2480 * 0.78 / card.cols(), slot * 0.78 / card.rows())
      val w = (card.cols() * k).roundToInt()
      val h = (card.rows() * k).roundToInt()
      val resized = Mat()
      Imgproc.resize(card, resized, Size(w.toDouble(), h.toDouble()), 0.0, 0.0, Imgproc.INTER_AREA)
      val x = (2480 - w) / 2
      val y = (if (images.size == 1) (3508 - h) / 3 else slot * i + (slot - h) / 2)
      resized.copyTo(sheet.submat(y, y + h, x, x + w))
      // Un borde fino para que la tarjeta no se pierda en el blanco.
      Imgproc.rectangle(sheet, Point(x.toDouble(), y.toDouble()), Point((x + w).toDouble(), (y + h).toDouble()), Scalar(200.0, 200.0, 200.0), 3)
    }
    File(out).parentFile?.mkdirs()
    check(Imgcodecs.imwrite(out, sheet, MatOfInt(Imgcodecs.IMWRITE_JPEG_QUALITY, 92))) { "No se pudo guardar la hoja." }
    return JSONObject().put("path", out).put("w", 2480).put("h", 3508).toString()
  }

  // ---- PDF ----

  private val ACCENTS = mapOf('ñ' to 'n', 'Ñ' to 'N', 'á' to 'a', 'é' to 'e', 'í' to 'i', 'ó' to 'o', 'ú' to 'u', 'Á' to 'A', 'É' to 'E', 'Í' to 'I', 'Ó' to 'O', 'Ú' to 'U', 'ü' to 'u')

  /** Letras que la fuente básica del PDF sabe escribir (WinAnsi); el texto escondido sirve para buscar, así que se simplifica lo demás. */
  private fun searchable(line: String): String = buildString {
    for (ch in line) append(if (ch.code in 32..126) ch else if (ch in "áéíóúñÁÉÍÓÚÑüÜ¿¡") ch else ACCENTS[ch] ?: ' ')
  }

  /**
   * Un PDF con una página por imagen. Si se da el texto reconocido de cada página, va escondido encima de la imagen (modo de dibujo 3): el PDF
   * se ve igual y se puede buscar y copiar. La página toma la forma de la imagen (ancho 595 pt, como un A4).
   */
  fun pdf(context: Context, pathsJson: String, textsJson: String, out: String): String {
    PDFBoxResourceLoader.init(context.applicationContext)
    val paths = JSONArray(pathsJson)
    val texts = JSONArray(textsJson)
    val doc = PDDocument()
    try {
      for (i in 0 until paths.length()) {
        val file = Uri.decode(paths.getString(i).removePrefix("file://"))
        val image = PDImageXObject.createFromFile(file, doc)
        val width = 595f
        val height = (width * image.height / image.width).coerceIn(200f, 1700f)
        val page = PDPage(PDRectangle(width, height))
        doc.addPage(page)
        PDPageContentStream(doc, page).use { cs ->
          cs.drawImage(image, 0f, 0f, width, height)
          val text = texts.optString(i, "").trim()
          if (text.isNotEmpty()) {
            val lines = text.split('\n').map { searchable(it).trim() }.filter { it.isNotEmpty() }
            val fontSize = 9f
            val step = (height - 20f) / max(1, lines.size)
            cs.beginText()
            cs.setRenderingMode(RenderingMode.NEUTRAL)
            cs.setFont(PDType1Font.HELVETICA, fontSize)
            var y = height - 14f
            var prevX = 0f
            for (line in lines) {
              cs.newLineAtOffset(10f - prevX, if (y == height - 14f) y else -step)
              prevX = 10f
              cs.showText(line.take(180))
              y -= step
            }
            cs.endText()
          }
        }
      }
      File(out).parentFile?.mkdirs()
      doc.save(out)
    } finally {
      doc.close()
    }
    return JSONObject().put("path", out).put("bytes", File(out).length()).put("pages", paths.length()).toString()
  }
}
