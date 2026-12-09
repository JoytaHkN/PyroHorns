package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * Auditoría de privacidad en el propio teléfono (la idea de NOIR, MIT, que necesita un computador con adb): qué permisos tiene cada
 * app con icono, y qué dice por dentro un archivo APK sin instalarlo. Solo lee; no cambia nada ni sale nada del teléfono.
 */
object PyroHornsAppAudit {
  /** Las apps con icono de inicio, con los permisos que tienen concedidos ahora. */
  fun apps(context: Context): String {
    val pm = context.packageManager
    val launcher = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
    val seen = HashSet<String>()
    val out = JSONArray()
    for (item in launcher) {
      val pkg = item.activityInfo.packageName
      if (pkg == context.packageName || !seen.add(pkg)) continue
      val info = runCatching { pm.getPackageInfo(pkg, PackageManager.GET_PERMISSIONS) }.getOrNull() ?: continue
      val granted = JSONArray()
      val names = info.requestedPermissions
      val flags = info.requestedPermissionsFlags
      if (names != null && flags != null) {
        for (i in names.indices) if (flags[i] and PackageInfo.REQUESTED_PERMISSION_GRANTED != 0) granted.put(names[i])
      }
      val app = info.applicationInfo
      out.put(
        JSONObject()
          .put("package", pkg)
          .put("label", item.loadLabel(pm).toString())
          .put("system", app != null && (app.flags and ApplicationInfo.FLAG_SYSTEM) != 0)
          .put("targetSdk", app?.targetSdkVersion ?: 0)
          .put("requested", names?.size ?: 0)
          .put("granted", granted),
      )
    }
    return out.toString()
  }

  /** El contenido de un APK (una copia en la caché): permisos, componentes y opciones del manifiesto. */
  fun apk(context: Context, path: String): String {
    val pm = context.packageManager
    val flags = PackageManager.GET_PERMISSIONS or PackageManager.GET_ACTIVITIES or PackageManager.GET_SERVICES or PackageManager.GET_RECEIVERS or PackageManager.GET_PROVIDERS
    val info = pm.getPackageArchiveInfo(path, flags) ?: error("No se pudo leer el APK: ¿está dañado o no es un APK?")
    val app = info.applicationInfo ?: error("El APK no trae información de la aplicación.")
    app.sourceDir = path
    app.publicSourceDir = path
    val components = JSONArray()
    fun add(kind: String, list: Array<out android.content.pm.ComponentInfo>?) {
      list?.forEach {
        val permission = when (it) {
          is android.content.pm.ActivityInfo -> it.permission
          is android.content.pm.ServiceInfo -> it.permission
          is android.content.pm.ProviderInfo -> it.readPermission ?: it.writePermission
          else -> null
        }
        components.put(JSONObject().put("kind", kind).put("name", it.name).put("exported", it.exported).put("permission", permission ?: ""))
      }
    }
    add("activity", info.activities)
    add("service", info.services)
    add("receiver", info.receivers)
    add("provider", info.providers)
    val permissions = JSONArray()
    info.requestedPermissions?.forEach { permissions.put(it) }
    return JSONObject()
      .put("package", info.packageName)
      .put("label", app.loadLabel(pm).toString())
      .put("version", info.versionName ?: "")
      .put("targetSdk", app.targetSdkVersion)
      .put("minSdk", app.minSdkVersion)
      .put("debuggable", (app.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0)
      .put("allowBackup", (app.flags and ApplicationInfo.FLAG_ALLOW_BACKUP) != 0)
      .put("cleartext", (app.flags and ApplicationInfo.FLAG_USES_CLEARTEXT_TRAFFIC) != 0)
      .put("permissions", permissions)
      .put("components", components)
      .toString()
  }
}
