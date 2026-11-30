package expo.modules.pyrohornsllama

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import org.json.JSONTokener

/**
 * P53-C (experimental): abre una búsqueda de Google en un navegador que no se muestra y devuelve el texto visible cuando
 * deja de cambiar. Usa el navegador de Android tal cual: no se disfraza ni resuelve comprobaciones. JSON {url, text}.
 */
object PyroHornsPageReader {
  private const val QUESTION_JS = "(function(){return JSON.stringify({url:location.href,text:document.body?document.body.innerText:''})})()"

  @SuppressLint("SetJavaScriptEnabled")
  fun read(context: Context, url: String, timeoutMs: Long, done: (String?, Throwable?) -> Unit) {
    check(url.startsWith("https://www.google.com/search?")) { "Solo se abre la búsqueda de Google." }
    val main = Handler(Looper.getMainLooper())
    main.post {
      try {
        val web = WebView(context)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.blockNetworkImage = true
        web.webViewClient = WebViewClient()
        // Tamaño de móvil: sin mostrarse, la página necesita medidas para componer su texto.
        web.measure(
          View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(2200, View.MeasureSpec.EXACTLY),
        )
        web.layout(0, 0, 1080, 2200)
        val started = SystemClock.elapsedRealtime()
        var last = ""
        var same = 0
        val poll = object : Runnable {
          override fun run() {
            val again: Runnable = this
            web.evaluateJavascript(QUESTION_JS) { raw ->
              val page = runCatching { JSONObject(JSONTokener(raw).nextValue() as String) }.getOrNull()
              val text = page?.optString("text") ?: ""
              // La respuesta se escribe poco a poco: lista cuando lleva ≈ 3 s sin cambiar.
              same = if (text == last && text.length > 200) same + 1 else 0
              last = text
              if (same >= 4 || SystemClock.elapsedRealtime() - started >= timeoutMs) {
                web.destroy()
                done((page ?: JSONObject().put("url", url).put("text", "")).toString(), null)
              } else {
                main.postDelayed(again, 700)
              }
            }
          }
        }
        web.loadUrl(url)
        main.postDelayed(poll, 1500)
      } catch (e: Exception) {
        done(null, e)
      }
    }
  }
}
