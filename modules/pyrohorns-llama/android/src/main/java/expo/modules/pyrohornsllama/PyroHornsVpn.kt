package expo.modules.pyrohornsllama

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.Build
import android.os.IBinder
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Base64
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONArray
import org.json.JSONObject

/**
 * P94 — VPN propia con WireGuard (decidida por el usuario el 2026-12-05).
 * - Independiente: el túnel lo lleva PyroHornsVpnController en su propio proceso («:vpn») y en primer plano; si Android cierra la app
 *   por memoria, la VPN sigue. Mosaico en Ajustes rápidos para encenderla sin abrir PyroHorns.
 * - Alcance: solo PyroHorns, todo el teléfono o todo menos las apps elegidas (IncludedApplications / ExcludedApplications).
 * - El .conf (lleva la clave privada) solo se guarda cifrado con una clave del almacén de Android (Keystore): no entra en la copia de
 *   seguridad ni sale del teléfono (decisión 2-b).
 * - Si se cae: aviso en la notificación (1-b); el bloqueo total es la opción de Android «Bloquear conexiones sin VPN» (1-c), que la
 *   app abre para que el usuario la active.
 */
object PyroHornsVpnStore {
  private const val ALIAS = "pyrohorns_vpn_conf"
  private fun dir(ctx: Context) = File(ctx.noBackupFilesDir, "vpn").apply { mkdirs() }
  private fun confFile(ctx: Context) = File(dir(ctx), "perfil.enc")
  private fun scopeFile(ctx: Context) = File(dir(ctx), "alcance.json")
  fun statusFile(ctx: Context) = File(dir(ctx), "estado.json")

  private fun key(): SecretKey {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    gen.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build()
    )
    return gen.generateKey()
  }

  fun saveConf(ctx: Context, text: String) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
    val data = cipher.doFinal(text.toByteArray(Charsets.UTF_8))
    val out = JSONObject().put("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP)).put("data", Base64.encodeToString(data, Base64.NO_WRAP))
    confFile(ctx).writeText(out.toString())
  }

  fun loadConf(ctx: Context): String? {
    val f = confFile(ctx)
    if (!f.exists()) return null
    return try {
      val j = JSONObject(f.readText())
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(j.getString("iv"), Base64.NO_WRAP)))
      String(cipher.doFinal(Base64.decode(j.getString("data"), Base64.NO_WRAP)), Charsets.UTF_8)
    } catch (e: Exception) {
      null
    }
  }

  fun clear(ctx: Context) {
    confFile(ctx).delete()
  }

  fun hasConf(ctx: Context) = confFile(ctx).exists()

  /** «app» (solo PyroHorns), «all» (todo el teléfono) o «except» (todo menos `apps`). */
  fun saveScope(ctx: Context, scope: String, apps: List<String>) {
    scopeFile(ctx).writeText(JSONObject().put("scope", scope).put("apps", JSONArray(apps)).toString())
  }

  fun loadScope(ctx: Context): Pair<String, List<String>> = try {
    val j = JSONObject(scopeFile(ctx).readText())
    val arr = j.optJSONArray("apps") ?: JSONArray()
    j.optString("scope", "app") to List(arr.length()) { arr.getString(it) }
  } catch (e: Exception) {
    "app" to emptyList()
  }

  /** El .conf con el alcance elegido (se quitan las listas de apps que trajera). */
  fun withScope(ctx: Context, conf: String): String {
    val (scope, apps) = loadScope(ctx)
    val lines = conf.lines().filterNot { it.trim().lowercase().startsWith("includedapplications") || it.trim().lowercase().startsWith("excludedapplications") }
    val extra = when (scope) {
      "app" -> "IncludedApplications = ${ctx.packageName}"
      "except" -> if (apps.isEmpty()) null else "ExcludedApplications = ${apps.joinToString(", ")}"
      else -> null
    } ?: return lines.joinToString("\n")
    val out = ArrayList<String>()
    for (line in lines) {
      out.add(line)
      if (line.trim().equals("[Interface]", ignoreCase = true)) out.add(extra)
    }
    return out.joinToString("\n")
  }

  /** Comprueba que el .conf es WireGuard válido; devuelve el error o null. */
  fun validate(text: String): String? = try {
    Config.parse(text.byteInputStream())
    null
  } catch (e: Exception) {
    e.message ?: "El archivo no es una configuración de WireGuard válida"
  }
}

class PyroHornsVpnController : Service() {
  private var backend: GoBackend? = null
  private val tunnel = object : Tunnel {
    override fun getName() = "pyrohorns"
    override fun onStateChange(newState: Tunnel.State) {
      writeStatus(if (newState == Tunnel.State.UP) "up" else "down", null)
      if (newState == Tunnel.State.DOWN && wanted) notifyDrop("La VPN se desconectó")
    }
  }
  @Volatile private var wanted = false
  @Volatile private var monitor: Thread? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_DOWN -> {
        stopTunnel()
        return START_NOT_STICKY
      }
      else -> startTunnel()
    }
    return START_STICKY
  }

  private fun startTunnel() {
    val n = notification("VPN de PyroHorns", "Conectando…")
    if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(NOTE_ID, n)
    wanted = true
    writeStatus("connecting", null)
    Thread {
      try {
        val conf = PyroHornsVpnStore.loadConf(this) ?: throw IllegalStateException("No hay perfil de VPN guardado")
        val config = Config.parse(PyroHornsVpnStore.withScope(this, conf).byteInputStream())
        val b = backend ?: GoBackend(this).also { backend = it }
        b.setState(tunnel, Tunnel.State.UP, config)
        writeStatus("up", null)
        update("Conectada · ${scopeText()}")
        watch()
      } catch (e: Exception) {
        wanted = false
        writeStatus("error", e.message ?: e.javaClass.simpleName)
        update("No se pudo conectar: ${e.message ?: "error"}")
      }
    }.start()
  }

  private fun stopTunnel() {
    wanted = false
    monitor?.interrupt()
    try {
      backend?.setState(tunnel, Tunnel.State.DOWN, null)
    } catch (e: Exception) {
      // ya estaba abajo
    }
    writeStatus("down", null)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  /** Cada 10 s: bytes y último saludo con el servidor. Más de 3 min sin saludo con la VPN encendida: aviso (decisión 1-b). */
  private fun watch() {
    monitor = Thread {
      var warned = false
      while (wanted && !Thread.currentThread().isInterrupted) {
        try {
          val stats = backend?.getStatistics(tunnel)
          val last = stats?.peers()?.mapNotNull { stats.peer(it)?.latestHandshakeEpochMillis() }?.maxOrNull() ?: 0L
          val ago = if (last > 0) (System.currentTimeMillis() - last) / 1000 else -1
          writeStatus("up", null, stats?.totalRx() ?: 0, stats?.totalTx() ?: 0, ago)
          if (ago > 180 && !warned) {
            notifyDrop("Sin respuesta del servidor VPN hace ${ago / 60} min")
            warned = true
          } else if (ago in 0..180) warned = false
          Thread.sleep(10_000)
        } catch (e: InterruptedException) {
          return@Thread
        } catch (e: Exception) {
          Thread.sleep(10_000)
        }
      }
    }.also { it.start() }
  }

  private fun scopeText(): String = when (PyroHornsVpnStore.loadScope(this).first) {
    "all" -> "todo el teléfono"
    "except" -> "todo menos las apps elegidas"
    else -> "solo PyroHorns"
  }

  private fun writeStatus(state: String, error: String?, rx: Long = 0, tx: Long = 0, handshakeAgoS: Long = -1) {
    val j = JSONObject().put("state", state).put("rx", rx).put("tx", tx).put("handshakeAgoS", handshakeAgoS)
      .put("scope", PyroHornsVpnStore.loadScope(this).first).put("at", System.currentTimeMillis())
    if (error != null) j.put("error", error)
    runCatching { PyroHornsVpnStore.statusFile(this).writeText(j.toString()) }
    runCatching { TileService.requestListeningState(this, ComponentName(this, PyroHornsVpnTile::class.java)) }
  }

  private fun channel() {
    if (Build.VERSION.SDK_INT >= 26) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL, "VPN de PyroHorns", NotificationManager.IMPORTANCE_LOW)
      )
    }
  }

  private fun notification(title: String, text: String): Notification {
    channel()
    val open = packageManager.getLaunchIntentForPackage(packageName)
    val pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val stop = PendingIntent.getService(
      this, 1, Intent(this, PyroHornsVpnController::class.java).setAction(ACTION_DOWN), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
    return b.setContentTitle(title).setContentText(text).setSmallIcon(android.R.drawable.ic_lock_lock)
      .setContentIntent(pi).setOngoing(true)
      .addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel), "Desconectar", stop).build())
      .build()
  }

  private fun update(text: String) {
    getSystemService(NotificationManager::class.java).notify(NOTE_ID, notification("VPN de PyroHorns", text))
  }

  private fun notifyDrop(text: String) = update("⚠ $text. Para bloquear el tráfico sin VPN, actívalo en Ajustes → VPN de Android.")

  override fun onDestroy() {
    wanted = false
    monitor?.interrupt()
    super.onDestroy()
  }

  companion object {
    const val ACTION_UP = "expo.modules.pyrohornsllama.VPN_UP"
    const val ACTION_DOWN = "expo.modules.pyrohornsllama.VPN_DOWN"
    private const val CHANNEL = "pyrohorns_vpn"
    private const val NOTE_ID = 4711

    fun start(ctx: Context) {
      val i = Intent(ctx, PyroHornsVpnController::class.java).setAction(ACTION_UP)
      if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
    }

    fun stop(ctx: Context) {
      ctx.startService(Intent(ctx, PyroHornsVpnController::class.java).setAction(ACTION_DOWN))
    }

    fun status(ctx: Context): String = runCatching { PyroHornsVpnStore.statusFile(ctx).readText() }.getOrDefault("{\"state\":\"down\"}")
  }
}

/** Mosaico de Ajustes rápidos: enciende o apaga la VPN sin abrir PyroHorns. */
class PyroHornsVpnTile : TileService() {
  private fun up() = runCatching { JSONObject(PyroHornsVpnController.status(this)).optString("state") }.getOrDefault("down").let { it == "up" || it == "connecting" }

  override fun onStartListening() {
    qsTile?.apply {
      state = if (!PyroHornsVpnStore.hasConf(this@PyroHornsVpnTile)) Tile.STATE_UNAVAILABLE else if (up()) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
      label = "VPN PyroHorns"
      updateTile()
    }
  }

  override fun onClick() {
    if (!PyroHornsVpnStore.hasConf(this)) return
    if (up()) PyroHornsVpnController.stop(this)
    else if (android.net.VpnService.prepare(this) == null) PyroHornsVpnController.start(this)
    qsTile?.apply { state = if (up()) Tile.STATE_INACTIVE else Tile.STATE_ACTIVE; updateTile() }
  }
}
