package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Acceso «PyroHorns Voz»: una mini-app con otro paquete (el menú del botón de huella de Huawei no distingue dos iconos del
 * mismo paquete). La compila la CI y viaja como recurso dentro de esta app; aquí se instala con la confirmación de Android
 * (no existe instalación silenciosa sin root). Estados: unavailable (esta compilación no la trae), missing, outdated, installed.
 */
object PyroHornsVoiceAccess {
  const val PACKAGE = "io.github.joytahkn.pyrohorns.voz"
  private const val ASSET = "voz/pyrohorns-voz.apk"

  /** Copia el recurso a la caché (donde el proveedor de archivos de la app puede compartirlo). Null si esta compilación no lo trae. */
  private fun bundled(context: Context): File? {
    val folder = File(context.cacheDir, "compartir").apply { mkdirs() }
    val target = File(folder, "pyrohorns-voz.apk")
    return try {
      context.assets.open(ASSET).use { input -> target.outputStream().use { input.copyTo(it) } }
      target
    } catch (_: Exception) {
      null
    }
  }

  @Suppress("DEPRECATION")
  private fun versionOf(info: android.content.pm.PackageInfo): Long =
    if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()

  fun status(context: Context): String {
    val file = bundled(context) ?: return "unavailable"
    val offered = context.packageManager.getPackageArchiveInfo(file.path, 0)?.let { versionOf(it) } ?: return "unavailable"
    val have = try {
      versionOf(context.packageManager.getPackageInfo(PACKAGE, 0))
    } catch (_: Exception) {
      return "missing"
    }
    return if (have < offered) "outdated" else "installed"
  }

  /** Versión de la mini-app que trae esta compilación (0 si no la trae). */
  fun offered(context: Context): Long {
    val file = bundled(context) ?: return 0
    return context.packageManager.getPackageArchiveInfo(file.path, 0)?.let { versionOf(it) } ?: 0
  }

  fun canInstall(context: Context): Boolean = Build.VERSION.SDK_INT < 26 || context.packageManager.canRequestPackageInstalls()

  fun openPermission(context: Context) {
    val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(intent)
  }

  /** Abre el instalador de Android con la mini-app. Devuelve «permission» si antes hace falta el permiso, «launched» o «unavailable». */
  fun install(context: Context): String {
    val file = bundled(context) ?: return "unavailable"
    if (!canInstall(context)) {
      openPermission(context)
      return "permission"
    }
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.FileSystemFileProvider", file)
    val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(intent)
    return "launched"
  }
}

class PyroHornsVoiceAccessModule : Module() {
  private fun ctx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PyroHornsVoiceAccess")
    Function("voiceAccessStatus") { PyroHornsVoiceAccess.status(ctx()) }
    Function("voiceAccessOffered") { PyroHornsVoiceAccess.offered(ctx()).toInt() }
    Function("installVoiceAccess") { PyroHornsVoiceAccess.install(ctx()) }
  }
}
