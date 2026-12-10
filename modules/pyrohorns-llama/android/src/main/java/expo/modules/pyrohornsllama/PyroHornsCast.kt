package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.security.SecureRandom
import java.security.cert.X509Certificate
import javax.net.ssl.SSLContext
import javax.net.ssl.X509TrustManager

/**
 * Transmitir a la tele de la misma wifi, sin servicios de Google: DLNA (la mayoría de los televisores) y Chromecast (protocolo
 * propio de Cast). El archivo lo sirve este teléfono mientras dura la transmisión, con una dirección al azar.
 */
object PyroHornsCast {
  private var server: ServerSocket? = null
  private var cast: CastSession? = null
  private var current: JSONObject? = null

  /** A: la pantalla del sistema para duplicar todo el teléfono en la tele. */
  fun mirrorSettings(context: Context): Boolean {
    for (action in listOf(Settings.ACTION_CAST_SETTINGS, "android.settings.WIFI_DISPLAY_SETTINGS", Settings.ACTION_WIRELESS_SETTINGS)) {
      try {
        context.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
      } catch (_: Exception) {
      }
    }
    return false
  }

  /** Busca televisores: JSON [{type:"dlna"|"cast", name, host, port, control}]. */
  fun discover(context: Context): String {
    val found = java.util.Collections.synchronizedMap(LinkedHashMap<String, JSONObject>())
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    val lock = wifi.createMulticastLock("pyrohorns-cast").apply { setReferenceCounted(false) }
    lock.acquire()
    val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    val services = java.util.concurrent.ConcurrentLinkedQueue<NsdServiceInfo>()
    val listener = object : NsdManager.DiscoveryListener {
      override fun onStartDiscoveryFailed(type: String, code: Int) {}
      override fun onStopDiscoveryFailed(type: String, code: Int) {}
      override fun onDiscoveryStarted(type: String) {}
      override fun onDiscoveryStopped(type: String) {}
      override fun onServiceFound(info: NsdServiceInfo) {
        services.add(info)
      }
      override fun onServiceLost(info: NsdServiceInfo) {}
    }
    try {
      nsd.discoverServices("_googlecast._tcp", NsdManager.PROTOCOL_DNS_SD, listener)
    } catch (_: Exception) {
    }
    try {
      searchDlna(found)
      // Android resuelve de a uno.
      for (info in services.toList().take(8)) resolve(nsd, info)?.let { found[it.getString("host") + ":cast"] = it }
    } finally {
      try {
        nsd.stopServiceDiscovery(listener)
      } catch (_: Exception) {
      }
      lock.release()
    }
    return JSONArray(found.values.toList()).toString()
  }

  @Suppress("DEPRECATION")
  private fun resolve(nsd: NsdManager, info: NsdServiceInfo): JSONObject? {
    val done = java.util.concurrent.CountDownLatch(1)
    var out: JSONObject? = null
    nsd.resolveService(info, object : NsdManager.ResolveListener {
      override fun onResolveFailed(i: NsdServiceInfo, code: Int) = done.countDown()
      override fun onServiceResolved(i: NsdServiceInfo) {
        val host = i.host?.hostAddress
        if (host != null) {
          val friendly = i.attributes["fn"]?.let { String(it) } ?: i.serviceName
          out = JSONObject().put("type", "cast").put("name", friendly).put("host", host).put("port", i.port).put("control", "")
        }
        done.countDown()
      }
    })
    done.await(3, java.util.concurrent.TimeUnit.SECONDS)
    return out
  }

  private fun searchDlna(found: MutableMap<String, JSONObject>) {
    val locations = LinkedHashSet<String>()
    DatagramSocket().use { socket ->
      socket.soTimeout = 700
      val query = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\n" +
        "ST: urn:schemas-upnp-org:service:AVTransport:1\r\n\r\n").toByteArray()
      val group = InetAddress.getByName("239.255.255.250")
      repeat(2) { socket.send(DatagramPacket(query, query.size, group, 1900)) }
      val buffer = ByteArray(2048)
      val until = System.currentTimeMillis() + 3500
      while (System.currentTimeMillis() < until) {
        try {
          val packet = DatagramPacket(buffer, buffer.size)
          socket.receive(packet)
          val text = String(packet.data, 0, packet.length)
          Regex("(?im)^location:\\s*(\\S+)").find(text)?.let { locations.add(it.groupValues[1]) }
        } catch (_: java.net.SocketTimeoutException) {
        }
      }
    }
    for (location in locations.take(8)) {
      try {
        val url = URL(location)
        val xml = request(url.host, if (url.port > 0) url.port else 80, "GET", url.file.ifEmpty { "/" }, emptyMap(), "")
        val name = Regex("<friendlyName>([^<]*)</friendlyName>").find(xml)?.groupValues?.get(1) ?: url.host
        val service = Regex("<service>([\\s\\S]*?)</service>").findAll(xml).map { it.groupValues[1] }.firstOrNull { "AVTransport" in it } ?: continue
        val control = Regex("<controlURL>([^<]*)</controlURL>").find(service)?.groupValues?.get(1) ?: continue
        val path = if (control.startsWith("http")) URL(control).file else if (control.startsWith("/")) control else "/$control"
        found["${url.host}:dlna"] = JSONObject().put("type", "dlna").put("name", name).put("host", url.host).put("port", if (url.port > 0) url.port else 80).put("control", path)
      } catch (_: Exception) {
      }
    }
  }

  /** HTTP a mano: los televisores hablan sin cifrar y así no se abre esa puerta para toda la app. */
  private fun request(host: String, port: Int, method: String, path: String, headers: Map<String, String>, body: String): String {
    Socket().use { socket ->
      socket.connect(java.net.InetSocketAddress(host, port), 4000)
      socket.soTimeout = 6000
      val bytes = body.toByteArray()
      val head = StringBuilder("$method $path HTTP/1.1\r\nHost: $host:$port\r\nConnection: close\r\nContent-Length: ${bytes.size}\r\n")
      headers.forEach { (k, v) -> head.append("$k: $v\r\n") }
      socket.getOutputStream().apply {
        write(head.append("\r\n").toString().toByteArray())
        write(bytes)
        flush()
      }
      // Algunos televisores no cierran la conexión: al agotarse la espera vale lo que ya llegó.
      val received = java.io.ByteArrayOutputStream()
      val buffer = ByteArray(8192)
      try {
        while (received.size() < 1_000_000) {
          val n = socket.getInputStream().read(buffer)
          if (n < 0) break
          received.write(buffer, 0, n)
        }
      } catch (_: java.net.SocketTimeoutException) {
      }
      val reply = received.toString("UTF-8")
      check(reply.startsWith("HTTP/1.1 200") || reply.startsWith("HTTP/1.0 200")) { "El televisor respondió: ${reply.lineSequence().firstOrNull() ?: "nada"}" }
      return reply.substringAfter("\r\n\r\n")
    }
  }

  private fun soap(device: JSONObject, action: String, arguments: String) {
    val body = "<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" " +
      "s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:$action xmlns:u=\"urn:schemas-upnp-org:service:AVTransport:1\">" +
      "<InstanceID>0</InstanceID>$arguments</u:$action></s:Body></s:Envelope>"
    request(
      device.getString("host"), device.getInt("port"), "POST", device.getString("control"),
      mapOf("Content-Type" to "text/xml; charset=\"utf-8\"", "SOAPAction" to "\"urn:schemas-upnp-org:service:AVTransport:1#$action\""), body
    )
  }

  private fun escape(text: String) = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

  private fun localAddress(): String {
    val all = NetworkInterface.getNetworkInterfaces()?.toList() ?: emptyList()
    // La wifi primero: una VPN encendida no sirve para que la tele nos alcance.
    val sorted = all.sortedBy { if (it.name.startsWith("wlan")) 0 else 1 }
    for (net in sorted) {
      if (!net.isUp || net.isLoopback || net.name.startsWith("tun")) continue
      net.inetAddresses.toList().filterIsInstance<Inet4Address>().firstOrNull { it.isSiteLocalAddress }?.let { return it.hostAddress!! }
    }
    error("No encuentro la red wifi: conéctate a la misma que la tele.")
  }

  /** Reproduce un archivo del teléfono en el televisor elegido. */
  @Synchronized
  fun play(context: Context, device: String, uri: String, mime: String, title: String) {
    stop(context)
    val tv = JSONObject(device)
    // Una copia propia: la dirección del selector puede dejar de valer mientras la tele sigue pidiendo trozos.
    val file = File(context.cacheDir, "transmitir.bin")
    val source: InputStream = context.contentResolver.openInputStream(Uri.parse(uri)) ?: error("No se pudo abrir el archivo.")
    source.use { input -> file.outputStream().use { input.copyTo(it, 256 * 1024) } }
    val token = SecureRandom().let { r -> (1..16).map { "abcdefghijklmnopqrstuvwxyz0123456789"[r.nextInt(36)] }.joinToString("") }
    val extension = when {
      mime == "video/mp4" -> "mp4"; mime.startsWith("video/") -> "mkv"; mime == "audio/mpeg" -> "mp3"; mime.startsWith("audio/") -> "m4a"
      mime == "image/png" -> "png"; else -> "jpg"
    }
    val path = "/$token.$extension"
    val socket = ServerSocket(0)
    server = socket
    serve(socket, file, path, mime)
    val url = "http://${localAddress()}:${socket.localPort}$path"
    if (tv.getString("type") == "dlna") {
      val kind = if (mime.startsWith("video/")) "videoItem" else if (mime.startsWith("audio/")) "audioItem.musicTrack" else "imageItem.photo"
      val meta = "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" " +
        "xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\"><item id=\"0\" parentID=\"-1\" restricted=\"1\"><dc:title>${escape(title)}</dc:title>" +
        "<upnp:class>object.item.$kind</upnp:class><res protocolInfo=\"http-get:*:$mime:*\">$url</res></item></DIDL-Lite>"
      soap(tv, "SetAVTransportURI", "<CurrentURI>$url</CurrentURI><CurrentURIMetaData>${escape(meta)}</CurrentURIMetaData>")
      soap(tv, "Play", "<Speed>1</Speed>")
    } else {
      cast = CastSession(tv.getString("host"), tv.getInt("port")).also { it.load(url, mime, title) }
    }
    current = tv
    PyroHornsWorkService.start(context, "Transmitiendo a ${tv.optString("name")}")
  }

  @Synchronized
  fun stop(context: Context) {
    val tv = current
    current = null
    try {
      if (tv?.optString("type") == "dlna") soap(tv, "Stop", "")
    } catch (_: Exception) {
    }
    cast?.close()
    cast = null
    server?.close()
    server = null
    File(context.cacheDir, "transmitir.bin").delete()
    if (tv != null) PyroHornsWorkService.stop(context)
  }

  /** Servidor mínimo de un solo archivo, con trozos (Range) para poder adelantar. */
  private fun serve(socket: ServerSocket, file: File, path: String, mime: String) {
    Thread {
      while (!socket.isClosed) {
        val client = try {
          socket.accept()
        } catch (_: Exception) {
          break
        }
        Thread { answer(client, file, path, mime) }.start()
      }
    }.start()
  }

  private fun answer(client: Socket, file: File, path: String, mime: String) {
    client.use {
      try {
        client.soTimeout = 15000
        val reader = client.getInputStream().bufferedReader()
        val first = reader.readLine() ?: return
        var range: Pair<Long, Long?>? = null
        while (true) {
          val line = reader.readLine() ?: break
          if (line.isEmpty()) break
          Regex("(?i)^range:\\s*bytes=(\\d+)-(\\d*)").find(line)?.let { m -> range = m.groupValues[1].toLong() to m.groupValues[2].toLongOrNull() }
        }
        val (method, asked) = first.split(" ").let { (it.getOrElse(0) { "" }) to it.getOrElse(1) { "" } }
        val out: OutputStream = client.getOutputStream()
        if (asked != path || !file.isFile) {
          out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n".toByteArray())
          return
        }
        val size = file.length()
        val from = (range?.first ?: 0L).coerceIn(0, maxOf(0, size - 1))
        val to = (range?.second ?: (size - 1)).coerceIn(from, size - 1)
        val head = StringBuilder(if (range != null) "HTTP/1.1 206 Partial Content\r\n" else "HTTP/1.1 200 OK\r\n")
        head.append("Content-Type: $mime\r\nAccept-Ranges: bytes\r\nContent-Length: ${to - from + 1}\r\nConnection: close\r\n")
        head.append("Access-Control-Allow-Origin: *\r\ntransferMode.dlna.org: Streaming\r\n")
        if (range != null) head.append("Content-Range: bytes $from-$to/$size\r\n")
        out.write(head.append("\r\n").toString().toByteArray())
        if (method == "HEAD") return
        RandomAccessFile(file, "r").use { data ->
          data.seek(from)
          val buffer = ByteArray(128 * 1024)
          var left = to - from + 1
          while (left > 0) {
            val n = data.read(buffer, 0, minOf(buffer.size.toLong(), left).toInt())
            if (n < 0) break
            out.write(buffer, 0, n)
            left -= n
          }
        }
        out.flush()
      } catch (_: Exception) {
        // La tele cortó (al adelantar lo hace a menudo).
      }
    }
  }
}

/**
 * El protocolo Cast: mensajes protobuf con 4 bytes de largo delante, sobre TLS. El Chromecast usa un certificado propio del
 * aparato, que no se puede comprobar con las raíces del teléfono: la conexión va cifrada y solo dentro de la wifi.
 */
private class CastSession(host: String, port: Int) {
  private val socket: Socket
  private val input: DataInputStream
  private val output: DataOutputStream
  private var open = true
  private var request = 1

  init {
    val trust = object : X509TrustManager {
      override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {}
      override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {}
      override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
    }
    val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), SecureRandom()) }
    socket = context.socketFactory.createSocket()
    socket.connect(java.net.InetSocketAddress(host, port), 4000)
    socket.soTimeout = 10000
    input = DataInputStream(BufferedInputStream(socket.getInputStream()))
    output = DataOutputStream(socket.getOutputStream())
  }

  private fun varint(out: java.io.ByteArrayOutputStream, value: Int) {
    var v = value
    while (v >= 0x80) {
      out.write((v and 0x7f) or 0x80)
      v = v ushr 7
    }
    out.write(v)
  }

  @Synchronized
  private fun send(destination: String, namespace: String, payload: JSONObject) {
    val message = java.io.ByteArrayOutputStream()
    fun field(number: Int, text: String) {
      val bytes = text.toByteArray()
      varint(message, number shl 3 or 2)
      varint(message, bytes.size)
      message.write(bytes)
    }
    varint(message, 1 shl 3)
    varint(message, 0)
    field(2, "sender-0")
    field(3, destination)
    field(4, namespace)
    varint(message, 5 shl 3)
    varint(message, 0)
    field(6, payload.toString())
    val body = message.toByteArray()
    output.writeInt(body.size)
    output.write(body)
    output.flush()
  }

  /** Lee un mensaje y devuelve (espacio de nombres, JSON). */
  private fun receive(): Pair<String, JSONObject> {
    val size = input.readInt()
    check(size in 1..1_000_000) { "Respuesta rara del Chromecast." }
    val data = ByteArray(size)
    input.readFully(data)
    var at = 0
    var namespace = ""
    var payload = "{}"
    fun read(): Int {
      var shift = 0
      var out = 0
      while (true) {
        val b = data[at++].toInt()
        out = out or ((b and 0x7f) shl shift)
        if (b and 0x80 == 0) return out
        shift += 7
      }
    }
    while (at < size) {
      val tag = read()
      if (tag and 7 == 0) {
        read()
        continue
      }
      val length = read()
      val text = String(data, at, length)
      at += length
      if (tag ushr 3 == 4) namespace = text
      if (tag ushr 3 == 6) payload = text
    }
    return namespace to (runCatching { JSONObject(payload) }.getOrDefault(JSONObject()))
  }

  private fun waitFor(predicate: (JSONObject) -> Boolean): JSONObject {
    val until = System.currentTimeMillis() + 15000
    while (System.currentTimeMillis() < until) {
      val (namespace, message) = receive()
      if (namespace == HEARTBEAT) send("receiver-0", HEARTBEAT, JSONObject().put("type", "PONG"))
      if (message.optString("type") == "LOAD_FAILED") error("El Chromecast no pudo reproducir ese archivo.")
      if (predicate(message)) return message
    }
    error("El Chromecast no respondió a tiempo.")
  }

  private fun transportId(message: JSONObject): String? {
    val apps = message.optJSONObject("status")?.optJSONArray("applications") ?: return null
    for (i in 0 until apps.length()) {
      val app = apps.getJSONObject(i)
      if (app.optString("appId") == PLAYER) return app.optString("transportId").ifEmpty { null }
    }
    return null
  }

  fun load(url: String, mime: String, title: String) {
    send("receiver-0", CONNECTION, JSONObject().put("type", "CONNECT"))
    send("receiver-0", RECEIVER, JSONObject().put("type", "LAUNCH").put("appId", PLAYER).put("requestId", request++))
    val transport = transportId(waitFor { transportId(it) != null })!!
    send(transport, CONNECTION, JSONObject().put("type", "CONNECT"))
    val media = JSONObject().put("contentId", url).put("contentType", mime).put("streamType", "BUFFERED")
      .put("metadata", JSONObject().put("metadataType", 0).put("title", title))
    send(transport, MEDIA, JSONObject().put("type", "LOAD").put("requestId", request++).put("autoplay", true).put("media", media))
    waitFor { it.optString("type") == "MEDIA_STATUS" }
    // El aparato corta si no recibe señales de vida.
    socket.soTimeout = 0
    Thread {
      while (open) {
        try {
          send("receiver-0", HEARTBEAT, JSONObject().put("type", "PING"))
          Thread.sleep(4000)
        } catch (_: Exception) {
          break
        }
      }
    }.start()
    Thread {
      while (open) {
        try {
          val (namespace, _) = receive()
          if (namespace == HEARTBEAT) send("receiver-0", HEARTBEAT, JSONObject().put("type", "PONG"))
        } catch (_: Exception) {
          break
        }
      }
    }.start()
  }

  fun close() {
    open = false
    runCatching { send("receiver-0", RECEIVER, JSONObject().put("type", "STOP").put("requestId", request++)) }
    runCatching { socket.close() }
  }

  companion object {
    /** El reproductor que trae todo Chromecast (Default Media Receiver). */
    private const val PLAYER = "CC1AD845"
    private const val CONNECTION = "urn:x-cast:com.google.cast.tp.connection"
    private const val HEARTBEAT = "urn:x-cast:com.google.cast.tp.heartbeat"
    private const val RECEIVER = "urn:x-cast:com.google.cast.receiver"
    private const val MEDIA = "urn:x-cast:com.google.cast.media"
  }
}
