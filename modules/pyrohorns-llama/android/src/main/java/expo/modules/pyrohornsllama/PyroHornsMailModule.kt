package expo.modules.pyrohornsllama

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * «Pagos del mes» (P102): abrir un correo entero del buzón y un adjunto con la app que corresponda. Va en su propio módulo porque la
 * definición de PyroHornsLlamaModule ya llegó al tope de tamaño de un método de Java («Method too large»).
 */
class PyroHornsMailModule : Module() {
  private fun appCtx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PyroHornsMail")
    val bankMailFetchFn = AsyncFunction("bankMailFetch") Coroutine { host: String, user: String, password: String, messageId: String, uid: Double ->
      withContext(Dispatchers.IO) { PyroHornsBank.fetch(host, user, password, messageId, uid.toLong()) }
    }
    bankMailFetchFn.runOnQueue(PyroHornsThreads.work)
    // Solo archivos de la caché de la app (los adjuntos que se acaban de bajar).
    val viewFileFn = AsyncFunction("viewFile") { path: String, mime: String ->
      val context = appCtx()
      val source = java.io.File(path)
      check(source.isFile) { "El archivo ya no está." }
      check(source.canonicalPath.startsWith(context.cacheDir.canonicalPath)) { "Solo se abren archivos de la app." }
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.FileSystemFileProvider", source)
      val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(view)
      } catch (e: ActivityNotFoundException) {
        throw IllegalStateException("No hay ninguna app para abrir este archivo.", e)
      }
    }
    viewFileFn.runOnQueue(PyroHornsThreads.files)
  }
}
