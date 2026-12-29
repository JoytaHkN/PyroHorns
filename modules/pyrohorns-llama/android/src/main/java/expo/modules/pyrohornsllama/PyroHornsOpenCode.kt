package expo.modules.pyrohornsllama

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.TimeUnit

/**
 * Servidor local oficial de OpenCode dentro de Debian PRoot, enlazado solo a 127.0.0.1 y protegido con
 * contraseña aleatoria en memoria (no se escribe en disco ni registros). Permite usar los modelos gratuitos
 * propios de OpenCode sin pedir API key al usuario.
 */
object PyroHornsOpenCode {
  private const val USERNAME = "opencode"
  private const val STARTUP_TIMEOUT_MS = 120_000L
  private const val MAX_LOG_BYTES = 512 * 1024L

  @Volatile private var process: Process? = null
  @Volatile private var port: Int = 0
  @Volatile private var password: String = ""
  /** Configuración extra de OpenCode (JSON), p. ej. un proveedor propio con proxy gratuito. Solo en memoria; se aplica al arrancar el servidor. */
  @Volatile private var configContent: String = ""

  /** Cambia la configuración; si el servidor ya corre con otra, se detiene para que arranque con la nueva. */
  @Synchronized
  fun setConfig(json: String) {
    if (json == configContent) return
    configContent = json
    if (process?.isAlive == true) stop()
  }

  /** Spec 002: carpeta de datos de la cuenta con que corre el servidor («» = la de siempre, la cuenta de la app). */
  @Volatile private var homesKey: String = ""

  /** `dataHome`: la carpeta de datos (con su sesión) de la cuenta de la terminal; null para la de la app. Los ajustes son comunes. */
  @Synchronized
  fun start(context: Context, shareStorage: Boolean, dataHome: String? = null): Map<String, Any> {
    val wanted = dataHome ?: ""
    check(PyroHornsLinux.installed(context, "debian")) { "Debian no está instalado (menú → Terminal)." }
    val rootfs = PyroHornsLinux.rootfs(context, "debian")
    val binary = File(rootfs, "usr/local/bin/opencode")
    check(binary.isFile) { "Falta OpenCode en Debian: prepáralo primero." }

    val existing = process
    if (existing != null && existing.isAlive && port > 0 && password.isNotEmpty() && homesKey == wanted && probe(port, password)) {
      return mapOf("port" to port, "username" to USERNAME, "password" to password)
    }
    stop()

    File(rootfs, "root/.config/opencode").mkdirs()
    File(rootfs, "root/.local/share/opencode").mkdirs()
    if (dataHome != null) File(rootfs, "${dataHome.removePrefix("/")}/opencode").mkdirs()
    homesKey = wanted

    val chosenPort = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { it.localPort }
    val secretBytes = ByteArray(24).also { SecureRandom().nextBytes(it) }
    val secret = secretBytes.joinToString("") { "%02x".format(it) }

    val logFile = File(context.cacheDir, "opencode-local.log")
    if (logFile.exists() && logFile.length() > MAX_LOG_BYTES) logFile.delete()

    val (_, args, env) = PyroHornsLinux.command(context, "debian", shareStorage)
    val argv = listOf(PyroHornsLinux.command(context, "debian", shareStorage).first) +
      args.drop(1).dropLast(2) +
      listOf("/usr/local/bin/opencode", "serve", "--hostname", "127.0.0.1", "--port", chosenPort.toString())

    val builder = ProcessBuilder(argv)
      .directory(PyroHornsLinux.workspace(context))
      .redirectErrorStream(true)
      .redirectOutput(ProcessBuilder.Redirect.to(logFile))

    builder.environment().clear()
    env.forEach { builder.environment()[it.substringBefore('=')] = it.substringAfter('=') }
    builder.environment().apply {
      put("HOME", "/root")
      if (dataHome != null) put("XDG_DATA_HOME", dataHome)
      put("USER", "root")
      put("LOGNAME", "root")
      put("XDG_CONFIG_HOME", "/root/.config")
      put("XDG_CACHE_HOME", "/root/.cache")
      put("XDG_DATA_HOME", "/root/.local/share")
      put("XDG_STATE_HOME", "/root/.local/state")
      put("OPENCODE_CONFIG_DIR", "/root/.config/opencode")
      put("OPENCODE_DISABLE_AUTOUPDATE", "true")
      put("OPENCODE_DISABLE_LSP_DOWNLOAD", "true")
      put("OPENCODE_SERVER_USERNAME", USERNAME)
      put("OPENCODE_SERVER_PASSWORD", secret)
      put("SSL_CERT_FILE", "/etc/ssl/certs/ca-certificates.crt")
      put("SSL_CERT_DIR", "/etc/ssl/certs")
      put("USE_BUILTIN_RIPGREP", "0")
      if (configContent.isNotBlank()) put("OPENCODE_CONFIG_CONTENT", configContent)
    }

    val started = builder.start()
    started.outputStream.close()
    process = started
    port = chosenPort
    password = secret

    val deadline = System.currentTimeMillis() + STARTUP_TIMEOUT_MS
    while (System.currentTimeMillis() < deadline) {
      if (!started.isAlive) {
        val code = runCatching { started.exitValue() }.getOrDefault(-1)
        val tail = runCatching { logFile.readText().lines().takeLast(8).joinToString("\n") }.getOrDefault("")
        stop()
        error("OpenCode se cerró al arrancar (código $code). $tail".trim())
      }
      if (probe(chosenPort, secret)) {
        return mapOf("port" to chosenPort, "username" to USERNAME, "password" to secret)
      }
      Thread.sleep(250)
    }
    stop()
    error("OpenCode tardó demasiado en responder en el puerto local.")
  }

  // Sin cerrojo: la pantalla lo pregunta mientras `start` arranca, y esperar ahí la congelaba.
  fun status(): Map<String, Any> {
    val current = process
    return if (current != null && current.isAlive && port > 0 && password.isNotEmpty() && probe(port, password)) {
      mapOf("running" to true, "port" to port, "username" to USERNAME, "password" to password)
    } else {
      mapOf("running" to false)
    }
  }

  @Synchronized
  fun stop() {
    val current = process
    process = null
    port = 0
    password = ""
    if (current == null) return
    current.destroy()
    runCatching {
      if (!current.waitFor(800, TimeUnit.MILLISECONDS)) current.destroyForcibly()
    }.onFailure {
      runCatching { current.destroyForcibly() }
    }
  }

  private fun probe(targetPort: Int, secret: String): Boolean {
    val auth = "Basic " + Base64.getEncoder().encodeToString("$USERNAME:$secret".toByteArray(Charsets.UTF_8))
    for (path in listOf("api/info", "global/health")) {
      var conn: HttpURLConnection? = null
      try {
        conn = (URL("http://127.0.0.1:$targetPort/$path").openConnection() as HttpURLConnection).apply {
          requestMethod = "GET"
          connectTimeout = 1000
          readTimeout = 1500
          setRequestProperty("Accept", "application/json")
          setRequestProperty("Authorization", auth)
        }
        if (conn.responseCode in 200..299) return true
      } catch (_: Exception) {
      } finally {
        conn?.disconnect()
      }
    }
    return false
  }
}
