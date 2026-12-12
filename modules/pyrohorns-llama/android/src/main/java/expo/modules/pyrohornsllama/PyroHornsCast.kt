package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.ParcelFileDescriptor
import android.os.StatFs
import android.provider.Settings
import android.system.Os
import android.system.OsConstants
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.OutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.concurrent.atomic.AtomicLong
import javax.net.ssl.SSLContext
import javax.net.ssl.X509TrustManager

/**
 * Transmitir a la tele de la misma wifi, sin servicios de Google: DLNA (la mayoría de los televisores) y Chromecast (protocolo
 * propio de Cast). El archivo lo sirve este teléfono mientras dura la transmisión, con una dirección al azar. Qué formato
 * probar y si se ve lo decide `src/lib/cast-plan.ts`; el aviso en primer plano lo pone `src/store/cast.ts`.
 */
object PyroHornsCast {
  private var server: ServerSocket? = null
  private var cast: CastSession? = null
  @Volatile private var current: JSONObject? = null
  private var wifiLock: WifiManager.WifiLock? = null
  private val served = AtomicLong()

  /** La wifi (o el cable) aunque haya una VPN encendida: la tele solo está ahí. */
  @Volatile private var network: Network? = null

  private const val TRANSPORT = "AVTransport"
  private const val RENDERING = "RenderingControl"
  private const val MANAGER = "ConnectionManager"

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

  /** La dirección de este teléfono en la wifi, y de paso la red por la que hablar con la tele. */
  @Suppress("DEPRECATION")
  private fun lanAddress(context: Context): String? {
    val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    for (candidate in manager.allNetworks) {
      val caps = manager.getNetworkCapabilities(candidate) ?: continue
      if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue
      if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && !caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) continue
      val address = manager.getLinkProperties(candidate)?.linkAddresses?.map { it.address }?.filterIsInstance<Inet4Address>()?.firstOrNull() ?: continue
      network = candidate
      return address.hostAddress
    }
    // Compartiendo internet desde el teléfono no hay «red» que mirar: se buscan las interfaces.
    network = null
    val all = NetworkInterface.getNetworkInterfaces()?.toList() ?: emptyList()
    for (net in all.sortedBy { if (it.name.startsWith("wlan") || it.name.startsWith("ap")) 0 else 1 }) {
      if (!net.isUp || net.isLoopback || net.name.startsWith("tun")) continue
      net.inetAddresses.toList().filterIsInstance<Inet4Address>().firstOrNull { it.isSiteLocalAddress }?.let { return it.hostAddress }
    }
    return null
  }

  /** Busca televisores: JSON [{type:"dlna"|"cast", name, host, port, control, volume, manager}]. */
  fun discover(context: Context): String {
    lanAddress(context) ?: error("No encuentro la red wifi: conéctate a la misma que la tele.")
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
      runCatching { network?.bindSocket(socket) }
      socket.soTimeout = 500
      val group = InetAddress.getByName("239.255.255.250")
      // Hay teles que solo contestan a una de estas preguntas, y los paquetes se pierden: se repite.
      fun ask() {
        for (target in listOf("urn:schemas-upnp-org:service:$TRANSPORT:1", "urn:schemas-upnp-org:device:MediaRenderer:1", "ssdp:all")) {
          val query = "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: $target\r\n\r\n".toByteArray()
          socket.send(DatagramPacket(query, query.size, group, 1900))
        }
      }
      ask()
      val buffer = ByteArray(2048)
      val start = System.currentTimeMillis()
      var again = true
      while (System.currentTimeMillis() < start + 4000) {
        if (again && System.currentTimeMillis() > start + 1200) {
          ask()
          again = false
        }
        try {
          val packet = DatagramPacket(buffer, buffer.size)
          socket.receive(packet)
          val text = String(packet.data, 0, packet.length)
          Regex("(?im)^location:\\s*(\\S+)").find(text)?.let { locations.add(it.groupValues[1]) }
        } catch (_: java.net.SocketTimeoutException) {
        }
      }
    }
    val pool = java.util.concurrent.Executors.newFixedThreadPool(6)
    locations.take(32).map { pool.submit { describe(it, found) } }.forEach { runCatching { it.get(8, java.util.concurrent.TimeUnit.SECONDS) } }
    pool.shutdownNow()
  }

  /** Lee la ficha de un aparato; solo entra si sabe reproducir (AVTransport). */
  private fun describe(location: String, found: MutableMap<String, JSONObject>) {
    try {
      val url = URL(location)
      val xml = request(url.host, if (url.port > 0) url.port else 80, "GET", url.file.ifEmpty { "/" }, emptyMap(), "")
      val base = Regex("<URLBase>\\s*([^<\\s]+)\\s*</URLBase>").find(xml)?.let { URL(it.groupValues[1]) } ?: url
      fun control(name: String): URL? {
        val service = Regex("<service>([\\s\\S]*?)</service>").findAll(xml).map { it.groupValues[1] }.firstOrNull { ":service:$name:" in it } ?: return null
        val path = Regex("<controlURL>\\s*([^<\\s]+)\\s*</controlURL>").find(service)?.groupValues?.get(1) ?: return null
        return URL(base, if (path.startsWith("http") || path.startsWith("/")) path else "/$path")
      }
      val transport = control(TRANSPORT) ?: return
      val name = Regex("<friendlyName>([^<]*)</friendlyName>").find(xml)?.groupValues?.get(1)?.let { unescape(it) } ?: url.host
      found["${transport.host}:dlna"] = JSONObject().put("type", "dlna").put("name", name).put("host", transport.host)
        .put("port", if (transport.port > 0) transport.port else 80).put("control", transport.file)
        .put("volume", control(RENDERING)?.file ?: "").put("manager", control(MANAGER)?.file ?: "")
    } catch (_: Exception) {
    }
  }

  /** HTTP a mano: los televisores hablan sin cifrar y así no se abre esa puerta para toda la app. */
  private fun request(host: String, port: Int, method: String, path: String, headers: Map<String, String>, body: String): String {
    Socket().use { socket ->
      try {
        runCatching { network?.bindSocket(socket) }
        socket.connect(InetSocketAddress(host, port), 4000)
      } catch (_: IOException) {
        error("No pude conectar con la tele: revisa que siga encendida y en la misma wifi.")
      }
      socket.soTimeout = 6000
      val bytes = body.toByteArray()
      val head = StringBuilder("$method $path HTTP/1.1\r\nHost: $host:$port\r\nConnection: close\r\nContent-Length: ${bytes.size}\r\n")
      headers.forEach { (k, v) -> head.append("$k: $v\r\n") }
      socket.getOutputStream().apply {
        write(head.append("\r\n").toString().toByteArray())
        write(bytes)
        flush()
      }
      // Algunos televisores no cierran la conexión: se para al tener la respuesta entera, o al agotarse la espera.
      val received = ByteArrayOutputStream()
      val buffer = ByteArray(8192)
      try {
        while (received.size() < 1_000_000) {
          val n = socket.getInputStream().read(buffer)
          if (n < 0) break
          received.write(buffer, 0, n)
          if (complete(received.toString("ISO-8859-1"))) break
        }
      } catch (_: java.net.SocketTimeoutException) {
      }
      // En ISO-8859-1 cada byte es una letra: así las cuentas de largo salen bien.
      val reply = received.toString("ISO-8859-1")
      check(reply.startsWith("HTTP/1.1 200") || reply.startsWith("HTTP/1.0 200")) { "El televisor respondió: ${reply.lineSequence().firstOrNull()?.ifEmpty { null } ?: "nada"}" }
      var content = reply.substringAfter("\r\n\r\n")
      if (chunked(reply)) content = dechunk(content)
      return String(content.toByteArray(Charsets.ISO_8859_1), Charsets.UTF_8)
    }
  }

  private fun chunked(reply: String) = Regex("(?i)transfer-encoding:\\s*chunked").containsMatchIn(reply.substringBefore("\r\n\r\n"))

  private fun complete(reply: String): Boolean {
    val end = reply.indexOf("\r\n\r\n")
    if (end < 0) return false
    if (chunked(reply)) return reply.endsWith("0\r\n\r\n")
    val length = Regex("(?i)content-length:\\s*(\\d+)").find(reply.substring(0, end))?.groupValues?.get(1)?.toIntOrNull() ?: return false
    return reply.length - end - 4 >= length
  }

  private fun dechunk(text: String): String {
    val out = StringBuilder()
    var at = 0
    while (true) {
      val line = text.indexOf("\r\n", at)
      if (line < 0) break
      val size = text.substring(at, line).substringBefore(';').trim().toIntOrNull(16) ?: break
      if (size <= 0) break
      val from = line + 2
      out.append(text, from, minOf(from + size, text.length))
      at = from + size + 2
      if (at >= text.length) break
    }
    return out.toString()
  }

  private fun soap(device: JSONObject, service: String, action: String, arguments: String): String {
    val path = device.optString(if (service == TRANSPORT) "control" else if (service == RENDERING) "volume" else "manager")
    check(path.isNotEmpty()) { "El televisor no admite esa orden." }
    val instance = if (service == MANAGER) "" else "<InstanceID>0</InstanceID>"
    val body = "<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" " +
      "s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:$action xmlns:u=\"urn:schemas-upnp-org:service:$service:1\">" +
      "$instance$arguments</u:$action></s:Body></s:Envelope>"
    return request(
      device.getString("host"), device.getInt("port"), "POST", path,
      mapOf("Content-Type" to "text/xml; charset=\"utf-8\"", "SOAPAction" to "\"urn:schemas-upnp-org:service:$service:1#$action\""), body
    )
  }

  private fun escape(text: String) = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

  private fun unescape(text: String) = text.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")

  private fun tag(xml: String, name: String) = Regex("<$name>([^<]*)</$name>").find(xml)?.groupValues?.get(1)

  /** Los formatos que el televisor dice saber abrir; vacío si no lo cuenta. */
  fun sink(context: Context, device: String): String {
    lanAddress(context)
    return tag(soap(JSONObject(device), MANAGER, "GetProtocolInfo", ""), "Sink") ?: ""
  }

  /** De dónde se leen los trozos que pide la tele. */
  private class Source(val size: Long, val open: (Long) -> FileInputStream)

  /** Sin copiar el archivo si se puede leer a saltos; lo que llega de algunas nubes no, y entonces se copia a la caché. */
  private fun source(context: Context, uri: String): Source {
    val parsed = Uri.parse(uri)
    if (parsed.scheme == "file") return fileSource(File(parsed.path!!))
    val resolver = context.contentResolver
    val size = runCatching {
      resolver.openFileDescriptor(parsed, "r")!!.use {
        Os.lseek(it.fileDescriptor, 0, OsConstants.SEEK_CUR)
        it.statSize
      }
    }.getOrDefault(-1L)
    if (size > 0) {
      return Source(size) { from -> ParcelFileDescriptor.AutoCloseInputStream(resolver.openFileDescriptor(parsed, "r")!!).also { it.channel.position(from) } }
    }
    val copy = File(context.cacheDir, "transmitir.bin")
    (resolver.openInputStream(parsed) ?: error("No se pudo abrir el archivo.")).use { input -> copy.outputStream().use { input.copyTo(it, 1 shl 20) } }
    return fileSource(copy)
  }

  private fun fileSource(file: File): Source {
    check(file.isFile) { "No se pudo abrir el archivo." }
    return Source(file.length()) { from -> FileInputStream(file).also { it.channel.position(from) } }
  }

  /** Reproduce un archivo del teléfono en el televisor elegido. */
  @Synchronized
  fun play(context: Context, device: String, uri: String, mime: String, title: String) {
    release(context)
    val tv = JSONObject(device)
    val address = lanAddress(context) ?: error("No encuentro la red wifi: conéctate a la misma que la tele.")
    // Un enlace de internet (https) lo baja la tele por su cuenta: no pasa por el teléfono ni abre servidor local.
    val direct = uri.startsWith("https://")
    var url = uri
    var size = -1L
    if (direct) {
      served.set(1)
    } else {
      val source = source(context, uri)
      size = source.size
      val token = SecureRandom().let { r -> (1..16).map { "abcdefghijklmnopqrstuvwxyz0123456789"[r.nextInt(36)] }.joinToString("") }
      val extension = if (mime == "video/mp4") "mp4" else title.substringAfterLast('.', "bin").lowercase().filter { it.isLetterOrDigit() }.take(5)
      val path = "/$token.$extension"
      val socket = ServerSocket(0)
      server = socket
      served.set(0)
      serve(socket, source, path, mime)
      url = "http://$address:${socket.localPort}$path"
    }
    // Sin esto la wifi baja de potencia con la pantalla apagada y la tele se queda esperando.
    @Suppress("DEPRECATION")
    wifiLock = (context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
      .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "pyrohorns-cast").apply {
        setReferenceCounted(false)
        acquire()
      }
    current = tv
    if (tv.getString("type") == "dlna") {
      val kind = if (mime.startsWith("video/")) "videoItem" else if (mime.startsWith("audio/")) "audioItem.musicTrack" else "imageItem.photo"
      val meta = "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" " +
        "xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\"><item id=\"0\" parentID=\"-1\" restricted=\"1\"><dc:title>${escape(title)}</dc:title>" +
        "<upnp:class>object.item.$kind</upnp:class><res protocolInfo=\"http-get:*:$mime:${features(mime)}\"${if (size > 0) " size=\"$size\"" else ""}>${escape(url)}</res></item></DIDL-Lite>"
      // Si estaba reproduciendo otra cosa, algunas teles rechazan la nueva.
      runCatching { soap(tv, TRANSPORT, "Stop", "") }
      soap(tv, TRANSPORT, "SetAVTransportURI", "<CurrentURI>${escape(url)}</CurrentURI><CurrentURIMetaData>${escape(meta)}</CurrentURIMetaData>")
      try {
        soap(tv, TRANSPORT, "Play", "<Speed>1</Speed>")
      } catch (_: Exception) {
        // Aún estaba cargando.
        Thread.sleep(1500)
        soap(tv, TRANSPORT, "Play", "<Speed>1</Speed>")
      }
    } else {
      cast = CastSession(tv.getString("host"), tv.getInt("port"), network).also { it.load(url, mime, title) }
    }
  }

  /** Cómo va: JSON {state, position, duration, volume, served}. */
  @Synchronized
  fun status(): String {
    val out = JSONObject().put("state", "unknown").put("position", 0).put("duration", 0).put("volume", -1).put("served", served.get())
    val tv = current ?: return out.put("state", "stopped").toString()
    if (tv.getString("type") != "dlna") {
      cast?.status(out)
      return out.toString()
    }
    runCatching {
      val info = soap(tv, TRANSPORT, "GetTransportInfo", "")
      val state = when (tag(info, "CurrentTransportState")) {
        "PLAYING" -> "playing"
        "PAUSED_PLAYBACK" -> "paused"
        "TRANSITIONING" -> "buffering"
        "STOPPED", "NO_MEDIA_PRESENT" -> "stopped"
        else -> "unknown"
      }
      out.put("state", if (tag(info, "CurrentTransportStatus") == "ERROR_OCCURRED") "error" else state)
    }
    runCatching {
      val info = soap(tv, TRANSPORT, "GetPositionInfo", "")
      out.put("position", seconds(tag(info, "RelTime"))).put("duration", seconds(tag(info, "TrackDuration")))
    }
    runCatching { tag(soap(tv, RENDERING, "GetVolume", "<Channel>Master</Channel>"), "CurrentVolume")?.toIntOrNull()?.let { out.put("volume", it) } }
    return out.toString()
  }

  private fun seconds(time: String?): Int =
    time?.substringBefore('.')?.split(":")?.fold(0) { total, part -> total * 60 + (part.toIntOrNull() ?: 0) } ?: 0

  /** pause, play, seek (segundos) o volume (0–100). */
  @Synchronized
  fun control(action: String, value: Int) {
    val tv = current ?: return
    if (tv.getString("type") != "dlna") {
      cast?.control(action, value)
      return
    }
    when (action) {
      "pause" -> soap(tv, TRANSPORT, "Pause", "")
      "play" -> soap(tv, TRANSPORT, "Play", "<Speed>1</Speed>")
      "seek" -> soap(tv, TRANSPORT, "Seek", "<Unit>REL_TIME</Unit><Target>%d:%02d:%02d</Target>".format(java.util.Locale.US, value / 3600, value % 3600 / 60, value % 60))
      "volume" -> soap(tv, RENDERING, "SetVolume", "<Channel>Master</Channel><DesiredVolume>$value</DesiredVolume>")
    }
  }

  private fun release(context: Context) {
    val tv = current
    current = null
    try {
      if (tv?.optString("type") == "dlna") soap(tv, TRANSPORT, "Stop", "")
    } catch (_: Exception) {
    }
    cast?.close()
    cast = null
    server?.close()
    server = null
    wifiLock?.takeIf { it.isHeld }?.release()
    wifiLock = null
    File(context.cacheDir, "transmitir.bin").delete()
  }

  @Synchronized
  fun stop(context: Context) {
    release(context)
    File(context.cacheDir, "transmitir.mp4").delete()
  }

  /** Cambia el contenedor a MP4 copiando video y audio tal cual (no pierde calidad). Devuelve la dirección del archivo nuevo. */
  @Synchronized
  fun remux(context: Context, uri: String): String {
    release(context)
    val out = File(context.cacheDir, "transmitir.mp4")
    out.delete()
    val extractor = MediaExtractor()
    var muxer: MediaMuxer? = null
    var done = false
    try {
      extractor.setDataSource(context, Uri.parse(uri), null)
      val tracks = (0 until extractor.trackCount).map { it to extractor.getTrackFormat(it) }
      fun kind(format: MediaFormat) = format.getString(MediaFormat.KEY_MIME) ?: ""
      val video = tracks.firstOrNull { kind(it.second).startsWith("video/") }
      val audios = tracks.filter { kind(it.second).startsWith("audio/") }
      val audio = audios.firstOrNull { kind(it.second) == MediaFormat.MIMETYPE_AUDIO_AAC }
      check(video != null) { "No encuentro el video dentro del archivo." }
      check(audio != null || audios.isEmpty()) {
        "El audio de este video (${kind(audios.first().second).substringAfter('/')}) no cabe en MP4 sin convertirlo."
      }
      val size = runCatching { context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")!!.use { it.statSize } }.getOrDefault(0L)
      check(StatFs(context.cacheDir.path).availableBytes > size) { "No hay espacio libre para preparar el video." }
      val target = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4).also { muxer = it }
      val chosen = listOfNotNull(video, audio)
      val map = chosen.associate { (index, format) ->
        extractor.selectTrack(index)
        index to runCatching { target.addTrack(format) }.getOrElse { error("Este video usa ${kind(format).substringAfter('/')}, que no cabe en MP4 sin convertirlo.") }
      }
      if (video.second.containsKey("rotation-degrees")) target.setOrientationHint(video.second.getInteger("rotation-degrees"))
      target.start()
      val largest = chosen.maxOf { (_, f) -> if (f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 0 }
      val buffer = ByteBuffer.allocateDirect(maxOf(largest, 8 shl 20))
      val info = MediaCodec.BufferInfo()
      while (true) {
        val n = extractor.readSampleData(buffer, 0)
        if (n < 0) break
        val flags = if (extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
        info.set(0, n, extractor.sampleTime, flags)
        target.writeSampleData(map.getValue(extractor.sampleTrackIndex), buffer, info)
        extractor.advance()
      }
      target.stop()
      done = true
    } finally {
      runCatching { muxer?.release() }
      extractor.release()
      if (!done) out.delete()
    }
    return Uri.fromFile(out).toString()
  }

  private fun features(mime: String) =
    "DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=" + (if (mime.startsWith("image/")) "00D00000000000000000000000000000" else "01700000000000000000000000000000")

  /** Servidor mínimo de un solo archivo, con trozos (Range) para poder adelantar. */
  private fun serve(socket: ServerSocket, source: Source, path: String, mime: String) {
    Thread {
      while (!socket.isClosed) {
        val client = try {
          socket.accept()
        } catch (_: Exception) {
          break
        }
        Thread { answer(client, source, path, mime) }.start()
      }
    }.start()
  }

  private fun answer(client: Socket, source: Source, path: String, mime: String) {
    client.use {
      try {
        client.soTimeout = 15000
        client.sendBufferSize = 1 shl 20
        val reader = client.getInputStream().bufferedReader()
        val first = reader.readLine() ?: return
        var range: MatchResult? = null
        while (true) {
          val line = reader.readLine() ?: break
          if (line.isEmpty()) break
          Regex("(?i)^range:\\s*bytes=(\\d*)-(\\d*)").find(line)?.let { range = it }
        }
        val (method, asked) = first.split(" ").let { (it.getOrElse(0) { "" }) to it.getOrElse(1) { "" } }
        val out: OutputStream = client.getOutputStream()
        if (asked != path) {
          out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n".toByteArray())
          return
        }
        val size = source.size
        var from = 0L
        var to = size - 1
        val start = range?.groupValues?.get(1)?.toLongOrNull()
        val end = range?.groupValues?.get(2)?.toLongOrNull()
        if (start != null) {
          from = start
          to = minOf(end ?: to, to)
        } else if (end != null) {
          // «Los últimos N»: así buscan algunas teles el índice que los .mkv y .mp4 llevan al final.
          from = maxOf(0, size - end)
        }
        val partial = start != null || end != null
        if (partial && from > to) {
          out.write("HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */$size\r\nContent-Length: 0\r\n\r\n".toByteArray())
          return
        }
        val head = StringBuilder(if (partial) "HTTP/1.1 206 Partial Content\r\n" else "HTTP/1.1 200 OK\r\n")
        head.append("Content-Type: $mime\r\nAccept-Ranges: bytes\r\nContent-Length: ${to - from + 1}\r\nConnection: close\r\n")
        head.append("Access-Control-Allow-Origin: *\r\ncontentFeatures.dlna.org: ${features(mime)}\r\n")
        head.append("transferMode.dlna.org: ${if (mime.startsWith("image/")) "Interactive" else "Streaming"}\r\n")
        if (partial) head.append("Content-Range: bytes $from-$to/$size\r\n")
        out.write(head.append("\r\n").toString().toByteArray())
        if (method == "HEAD") return
        source.open(from).use { data ->
          val buffer = ByteArray(256 * 1024)
          var left = to - from + 1
          while (left > 0) {
            val n = data.read(buffer, 0, minOf(buffer.size.toLong(), left).toInt())
            if (n < 0) break
            out.write(buffer, 0, n)
            served.addAndGet(n.toLong())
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
 * aparato, que no se puede comprobar con las raíces del teléfono: la conexión va cifrada y solo dentro de la wifi. Si la
 * conexión se cae, el aparato sigue reproduciendo y se vuelve a enganchar a la misma sesión.
 */
private class CastSession(private val host: String, private val port: Int, private val network: Network?) {
  private var socket: Socket? = null
  private lateinit var input: DataInputStream
  private lateinit var output: DataOutputStream
  @Volatile private var alive = false
  private var request = 1
  private var transport = ""
  @Volatile private var mediaSession = 0
  @Volatile private var state = "unknown"
  @Volatile private var time = 0.0
  @Volatile private var timeAt = 0L
  @Volatile private var duration = 0.0
  @Volatile private var volume = -1

  private fun open() {
    val trust = object : X509TrustManager {
      override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {}
      override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {}
      override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
    }
    val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), SecureRandom()) }
    val plain = Socket()
    try {
      runCatching { network?.bindSocket(plain) }
      plain.connect(InetSocketAddress(host, port), 4000)
    } catch (_: IOException) {
      error("No pude conectar con la tele: revisa que siga encendida y en la misma wifi.")
    }
    val secure = context.socketFactory.createSocket(plain, host, port, true)
    secure.soTimeout = 10000
    socket = secure
    input = DataInputStream(BufferedInputStream(secure.getInputStream()))
    output = DataOutputStream(secure.getOutputStream())
    send("receiver-0", CONNECTION, JSONObject().put("type", "CONNECT"))
  }

  private fun varint(out: ByteArrayOutputStream, value: Int) {
    var v = value
    while (v >= 0x80) {
      out.write((v and 0x7f) or 0x80)
      v = v ushr 7
    }
    out.write(v)
  }

  @Synchronized
  private fun send(destination: String, namespace: String, payload: JSONObject) {
    val message = ByteArrayOutputStream()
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

  private fun ask(destination: String, namespace: String, payload: JSONObject) = send(destination, namespace, payload.put("requestId", request++))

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
    val message = runCatching { JSONObject(payload) }.getOrDefault(JSONObject())
    if (namespace == HEARTBEAT && message.optString("type") == "PING") send("receiver-0", HEARTBEAT, JSONObject().put("type", "PONG"))
    update(message)
    return namespace to message
  }

  /** Apunta lo que cuenta el aparato. */
  private fun update(message: JSONObject) {
    if (message.optString("type") == "RECEIVER_STATUS") {
      message.optJSONObject("status")?.optJSONObject("volume")?.takeIf { it.has("level") }?.let { volume = Math.round(it.optDouble("level") * 100).toInt() }
    }
    if (message.optString("type") != "MEDIA_STATUS") return
    val media = message.optJSONArray("status")?.optJSONObject(0) ?: return
    mediaSession = media.optInt("mediaSessionId", mediaSession)
    state = when (media.optString("playerState")) {
      "PLAYING" -> "playing"
      "PAUSED" -> "paused"
      "BUFFERING" -> "buffering"
      "IDLE" -> if (media.optString("idleReason") == "ERROR") "error" else "stopped"
      else -> state
    }
    time = media.optDouble("currentTime", time)
    timeAt = System.currentTimeMillis()
    media.optJSONObject("media")?.optDouble("duration", 0.0)?.takeIf { it > 0 }?.let { duration = it }
  }

  private fun waitFor(predicate: (JSONObject) -> Boolean): JSONObject {
    val until = System.currentTimeMillis() + 15000
    while (System.currentTimeMillis() < until) {
      val (_, message) = receive()
      if (message.optString("type") in listOf("LOAD_FAILED", "LOAD_CANCELLED", "INVALID_REQUEST")) error("El Chromecast no pudo reproducir ese archivo.")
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
    open()
    ask("receiver-0", RECEIVER, JSONObject().put("type", "LAUNCH").put("appId", PLAYER))
    transport = transportId(waitFor { transportId(it) != null })!!
    send(transport, CONNECTION, JSONObject().put("type", "CONNECT"))
    val media = JSONObject().put("contentId", url).put("contentType", mime).put("streamType", "BUFFERED")
      .put("metadata", JSONObject().put("metadataType", 0).put("title", title))
    ask(transport, MEDIA, JSONObject().put("type", "LOAD").put("autoplay", true).put("media", media))
    waitFor { it.optString("type") == "MEDIA_STATUS" }
    listen()
  }

  /** El aparato corta si no recibe señales de vida. */
  private fun listen() {
    val mine = socket ?: return
    mine.soTimeout = 0
    alive = true
    Thread {
      while (alive && socket === mine) {
        try {
          send("receiver-0", HEARTBEAT, JSONObject().put("type", "PING"))
          Thread.sleep(4000)
        } catch (_: Exception) {
          break
        }
      }
    }.start()
    Thread {
      while (alive && socket === mine) {
        try {
          receive()
        } catch (_: Exception) {
          if (socket === mine) alive = false
          break
        }
      }
    }.start()
  }

  /** Si se cayó la conexión, vuelve a la sesión que sigue abierta en el aparato. */
  private fun ensure(): Boolean {
    if (alive) return true
    runCatching { socket?.close() }
    return runCatching {
      open()
      ask("receiver-0", RECEIVER, JSONObject().put("type", "GET_STATUS"))
      val running = transportId(waitFor { it.optString("type") == "RECEIVER_STATUS" })
      if (running == null) {
        state = "stopped"
        return false
      }
      transport = running
      send(transport, CONNECTION, JSONObject().put("type", "CONNECT"))
      ask(transport, MEDIA, JSONObject().put("type", "GET_STATUS"))
      listen()
    }.isSuccess
  }

  fun status(out: JSONObject) {
    if (ensure()) {
      runCatching {
        ask(transport, MEDIA, JSONObject().put("type", "GET_STATUS"))
        ask("receiver-0", RECEIVER, JSONObject().put("type", "GET_STATUS"))
        Thread.sleep(300)
      }
    }
    val position = if (state == "playing") time + (System.currentTimeMillis() - timeAt) / 1000.0 else time
    out.put("state", state).put("position", position.toInt()).put("duration", duration.toInt()).put("volume", volume)
  }

  fun control(action: String, value: Int) {
    check(ensure()) { "Se perdió la conexión con el Chromecast." }
    if (action == "volume") return ask("receiver-0", RECEIVER, JSONObject().put("type", "SET_VOLUME").put("volume", JSONObject().put("level", value / 100.0)))
    val message = JSONObject().put("type", action.uppercase(java.util.Locale.US)).put("mediaSessionId", mediaSession)
    if (action == "seek") message.put("currentTime", value)
    ask(transport, MEDIA, message)
  }

  fun close() {
    alive = false
    runCatching { ask("receiver-0", RECEIVER, JSONObject().put("type", "STOP")) }
    runCatching { socket?.close() }
    socket = null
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
