package expo.modules.pyrohornsllama

import android.content.Context
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * Estado y configuración de las CLI en Debian (`opencode`, `agy`, `claude`, `codex`) sin abrir terminal.
 */
object PyroHornsAgy {
  private const val SETTINGS_REL = "root/.gemini/antigravity-cli/settings.json"
  private const val TOKEN_REL = "root/.gemini/antigravity-cli/antigravity-oauth-token"

  fun cliInstalled(context: Context, id: String): Boolean {
    if (!PyroHornsLinux.installed(context, "debian")) return false
    val rootfs = PyroHornsLinux.rootfs(context, "debian")
    val safe = id.filter { it.isLetterOrDigit() || it == '-' || it == '_' }
    if (safe.isEmpty()) return false
    return File(rootfs, "usr/local/bin/$safe").isFile || File(rootfs, "usr/bin/$safe").isFile
  }

  fun hasToken(context: Context): Boolean {
    if (!PyroHornsLinux.installed(context, "debian")) return false
    return File(PyroHornsLinux.rootfs(context, "debian"), TOKEN_REL).isFile
  }

  fun logout(context: Context) {
    if (!PyroHornsLinux.installed(context, "debian")) return
    val rootfs = PyroHornsLinux.rootfs(context, "debian")
    runCatching { File(rootfs, TOKEN_REL).delete() }
    prepare(context, null)
  }

  /**
   * Mantiene válido `~/.gemini/antigravity-cli/settings.json` dentro de Debian para que `agy`:
   * - no use pantalla alternativa al iniciar sesión (`altScreenMode: "never"`),
   * - no bloquee herramientas con confirmaciones sin canal en `--print` (`toolPermission: "always-proceed"`),
   * - confíe en `/workspace` y en la carpeta del proyecto abierto.
   */
  @Synchronized
  fun prepare(context: Context, workspace: String?) {
    if (!PyroHornsLinux.installed(context, "debian")) return
    val rootfs = PyroHornsLinux.rootfs(context, "debian")
    val file = File(rootfs, SETTINGS_REL)
    val obj = runCatching {
      if (file.isFile) JSONObject(file.readText()) else JSONObject()
    }.getOrElse { JSONObject() }

    obj.put("altScreenMode", "never")
    obj.put("notifications", false)
    obj.put("enableTelemetry", false)
    obj.put("toolPermission", "always-proceed")

    val trusted = LinkedHashSet<String>()
    trusted.add("/workspace")
    val existing = obj.optJSONArray("trustedWorkspaces")
    if (existing != null) {
      for (i in 0 until existing.length()) {
        val v = existing.optString(i).trim()
        if (v.isNotEmpty()) trusted.add(v)
      }
    }
    workspace?.trim()?.takeIf { it.isNotEmpty() }?.let { trusted.add(it) }
    obj.put("trustedWorkspaces", JSONArray(trusted.toList()))

    file.parentFile?.mkdirs()
    val tmp = File(file.parentFile, "${file.name}.tmp-${System.nanoTime()}")
    try {
      tmp.writeText(obj.toString(2) + "\n")
      if (!tmp.renameTo(file)) file.writeText(obj.toString(2) + "\n")
    } finally {
      if (tmp.exists()) tmp.delete()
    }
  }
}
