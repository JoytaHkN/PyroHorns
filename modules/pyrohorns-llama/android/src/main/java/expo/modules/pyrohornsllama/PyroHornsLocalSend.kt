package expo.modules.pyrohornsllama

import android.content.Context
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.math.BigInteger
import java.net.DatagramPacket
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.MulticastSocket
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.net.URLDecoder
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.security.spec.ECGenParameterSpec
import java.util.Date
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.X509TrustManager
import javax.security.auth.x500.X500Principal
import org.json.JSONArray
import org.json.JSONObject

/**
 * Compartir con dispositivos cercanos hablando el protocolo LocalSend v2 (REST sobre HTTPS en la misma wifi), escrito aquí desde cero.
 * Recibe y envía; el receptor siempre confirma antes de aceptar. Solo funciona mientras la pantalla «Compartir cerca» lo tiene encendido.
 * El certificado es propio, creado en el Android Keystore; la huella (SHA-256 del certificado) es la identidad que ven los demás.
 * Como en LocalSend, al enviar no se verifica el certificado del otro (cada dispositivo usa uno propio): la protección es que el receptor acepta a mano.
 */
object PyroHornsLocalSend {
  private const val KEY_ALIAS = "pyrohorns-localsend"
  private const val DEFAULT_PORT = 53317
  private const val GROUP = "224.0.0.167"
  private const val API = "/api/localsend/v2"
  private const val MAX_JSON = 4 * 1024 * 1024

  /** Lo que llega a la app: una línea JSON por suceso (`type`: device, request, progress, received, done, cancelled, sendProgress, sendDone, sendError, scanDone). */
  @Volatile var listener: ((String) -> Unit)? = null

  private class FileMeta(val id: String, val name: String, val size: Long, val type: String)
  private class Session(val id: String, val ip: String, val alias: String, val files: Map<String, FileMeta>, val tokens: Map<String, String>) {
    @Volatile var accepted = false
    val latch = CountDownLatch(1)
    val finished: MutableSet<String> = ConcurrentHashMap.newKeySet()
  }

  private val sessions = ConcurrentHashMap<String, Session>()
  private val pool = Executors.newCachedThreadPool()
  private var server: ServerSocket? = null
  private var multicast: MulticastSocket? = null
  private var lock: WifiManager.MulticastLock? = null
  private var running = false
  private var alias = "PyroHorns"
  private var fingerprint = ""
  private var port = DEFAULT_PORT
  private var receiveDir = File("/data/local/tmp")
  @Volatile private var sendCancelled = false
  @Volatile private var sendBase: String? = null
  @Volatile private var sendSession: String? = null

  private fun emit(o: JSONObject) {
    listener?.invoke(o.toString())
  }

  /* ---------- Identidad y TLS ---------- */

  private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  private fun serverContext(): SSLContext {
    val ks = keyStore()
    if (!ks.containsAlias(KEY_ALIAS)) {
      val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
      val now = System.currentTimeMillis()
      generator.initialize(
        KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY)
          .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
          .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA384, KeyProperties.DIGEST_SHA512, KeyProperties.DIGEST_NONE)
          .setCertificateSubject(X500Principal("CN=PyroHorns"))
          .setCertificateSerialNumber(BigInteger.valueOf(now))
          .setCertificateNotBefore(Date(now - 86_400_000L))
          .setCertificateNotAfter(Date(now + 3650L * 86_400_000L))
          .build(),
      )
      generator.generateKeyPair()
    }
    val cert = ks.getCertificate(KEY_ALIAS) as X509Certificate
    fingerprint = MessageDigest.getInstance("SHA-256").digest(cert.encoded).joinToString("") { "%02x".format(it) }
    val factory = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm())
    factory.init(ks, null)
    return SSLContext.getInstance("TLS").apply { init(factory.keyManagers, null, SecureRandom()) }
  }

  private val trustAll = object : X509TrustManager {
    override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
    override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
    override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
  }
  private val clientFactory: SSLSocketFactory by lazy {
    SSLContext.getInstance("TLS").apply { init(null, arrayOf(trustAll), SecureRandom()) }.socketFactory
  }

  private fun open(url: String, method: String, connectMs: Int = 4000, readMs: Int = 30_000): HttpURLConnection {
    val connection = URL(url).openConnection() as HttpURLConnection
    if (connection is HttpsURLConnection) {
      connection.sslSocketFactory = clientFactory
      connection.hostnameVerifier = HostnameVerifier { _, _ -> true }
    }
    connection.requestMethod = method
    connection.connectTimeout = connectMs
    connection.readTimeout = readMs
    return connection
  }

  /* ---------- Red ---------- */

  private fun lanInterface(): Pair<NetworkInterface, Inet4Address>? {
    for (ni in NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()) {
      if (!ni.isUp || ni.isLoopback || !ni.supportsMulticast()) continue
      val address = ni.inetAddresses.toList().filterIsInstance<Inet4Address>().firstOrNull { it.isSiteLocalAddress } ?: continue
      return ni to address
    }
    return null
  }

  private fun info(announce: Boolean? = null): JSONObject = JSONObject()
    .put("alias", alias)
    .put("version", "2.0")
    .put("deviceModel", Build.MANUFACTURER)
    .put("deviceType", "mobile")
    .put("fingerprint", fingerprint)
    .put("port", port)
    .put("protocol", "https")
    .put("download", false)
    .also { if (announce != null) it.put("announce", announce) }

  private fun peerEvent(o: JSONObject, ip: String): JSONObject = JSONObject()
    .put("type", "device")
    .put("alias", o.optString("alias", ip))
    .put("ip", ip)
    .put("port", o.optInt("port", DEFAULT_PORT))
    .put("protocol", o.optString("protocol", "https"))
    .put("model", o.optString("deviceModel", ""))
    .put("kind", o.optString("deviceType", ""))
    .put("fingerprint", o.optString("fingerprint", ip))

  /* ---------- Arranque y parada ---------- */

  /** Enciende el servidor y el descubrimiento. Devuelve {alias, fingerprint, port, ip}. */
  @Synchronized
  fun start(context: Context, name: String, dir: String): String {
    stop()
    alias = name.trim().ifEmpty { Build.MODEL ?: "PyroHorns" }
    receiveDir = File(dir).apply { mkdirs() }
    val ssl = serverContext()
    var bound: ServerSocket? = null
    for (candidate in DEFAULT_PORT..DEFAULT_PORT + 10) {
      try {
        bound = ssl.serverSocketFactory.createServerSocket(candidate)
        port = candidate
        break
      } catch (_: Exception) {
      }
    }
    val socket = bound ?: error("No pude abrir un puerto para recibir.")
    server = socket
    running = true
    pool.execute {
      while (running) {
        try {
          val client = socket.accept()
          pool.execute { handle(client) }
        } catch (_: Exception) {
          if (!running) break
        }
      }
    }
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    lock = wifi.createMulticastLock("pyrohorns-localsend").apply {
      setReferenceCounted(false)
      acquire()
    }
    startMulticast()
    announce()
    val ip = lanInterface()?.second?.hostAddress ?: ""
    return JSONObject().put("alias", alias).put("fingerprint", fingerprint).put("port", port).put("ip", ip).toString()
  }

  @Synchronized
  fun stop() {
    running = false
    runCatching { server?.close() }
    server = null
    runCatching { multicast?.close() }
    multicast = null
    runCatching { lock?.release() }
    lock = null
    sessions.values.forEach { it.latch.countDown() }
    sessions.clear()
  }

  /* ---------- Descubrimiento ---------- */

  private fun startMulticast() {
    val group = InetAddress.getByName(GROUP)
    val ms = try {
      MulticastSocket(null).apply {
        reuseAddress = true
        bind(InetSocketAddress(DEFAULT_PORT))
      }
    } catch (_: Exception) {
      return
    }
    val lan = lanInterface()
    try {
      if (lan != null) {
        ms.networkInterface = lan.first
        ms.joinGroup(InetSocketAddress(group, DEFAULT_PORT), lan.first)
      } else {
        @Suppress("DEPRECATION") ms.joinGroup(group)
      }
    } catch (_: Exception) {
      runCatching { ms.close() }
      return
    }
    multicast = ms
    pool.execute {
      val buffer = ByteArray(4096)
      while (running) {
        try {
          val packet = DatagramPacket(buffer, buffer.size)
          ms.receive(packet)
          val text = String(packet.data, 0, packet.length, Charsets.UTF_8)
          val o = JSONObject(text)
          if (o.optString("fingerprint") == fingerprint) continue
          val ip = packet.address.hostAddress ?: continue
          emit(peerEvent(o, ip))
          if (o.optBoolean("announce", false)) pool.execute { answerAnnouncement(o, ip) }
        } catch (_: Exception) {
          if (!running) break
        }
      }
    }
  }

  /** Dice «aquí estoy» a todos los que escuchan. */
  fun announce() {
    val ms = multicast ?: return
    pool.execute {
      try {
        val bytes = info(true).toString().toByteArray(Charsets.UTF_8)
        ms.send(DatagramPacket(bytes, bytes.size, InetAddress.getByName(GROUP), DEFAULT_PORT))
      } catch (_: Exception) {
      }
    }
  }

  /** Quien anuncia espera que se le responda por HTTP; si no se puede, por multicast. */
  private fun answerAnnouncement(o: JSONObject, ip: String) {
    val base = "${o.optString("protocol", "https")}://$ip:${o.optInt("port", DEFAULT_PORT)}"
    try {
      val connection = open("$base$API/register", "POST", 2500, 4000)
      connection.doOutput = true
      connection.setRequestProperty("Content-Type", "application/json")
      connection.outputStream.use { it.write(info().toString().toByteArray(Charsets.UTF_8)) }
      connection.responseCode
      connection.disconnect()
    } catch (_: Exception) {
      val ms = multicast ?: return
      runCatching {
        val bytes = info(false).toString().toByteArray(Charsets.UTF_8)
        ms.send(DatagramPacket(bytes, bytes.size, InetAddress.getByName(GROUP), DEFAULT_PORT))
      }
    }
  }

  /** Si el multicast no llega (algunas wifi lo bloquean), se prueba cada dirección de la red local. */
  fun scan() {
    val lan = lanInterface() ?: return emit(JSONObject().put("type", "scanDone"))
    val mine = lan.second.address
    val workers = Executors.newFixedThreadPool(40)
    pool.execute {
      for (host in 1..254) {
        if (host == (mine[3].toInt() and 0xff)) continue
        val ip = "${mine[0].toInt() and 0xff}.${mine[1].toInt() and 0xff}.${mine[2].toInt() and 0xff}.$host"
        workers.execute {
          try {
            val connection = open("https://$ip:$DEFAULT_PORT$API/register", "POST", 700, 1500)
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(info().toString().toByteArray(Charsets.UTF_8)) }
            if (connection.responseCode == 200) {
              val o = JSONObject(connection.inputStream.use { String(it.readBytes(), Charsets.UTF_8) })
              if (o.optString("fingerprint") != fingerprint) emit(peerEvent(o, ip))
            }
            connection.disconnect()
          } catch (_: Exception) {
          }
        }
      }
      workers.shutdown()
      runCatching { workers.awaitTermination(40, TimeUnit.SECONDS) }
      emit(JSONObject().put("type", "scanDone"))
    }
  }

  /* ---------- Servidor HTTP mínimo ---------- */

  private class Request(val method: String, val path: String, val query: Map<String, String>, val headers: Map<String, String>)

  private fun readLine(input: InputStream): String? {
    val sb = StringBuilder()
    while (true) {
      val b = input.read()
      if (b < 0) return if (sb.isEmpty()) null else sb.toString()
      if (b == '\n'.code) break
      if (b != '\r'.code) sb.append(b.toChar())
      if (sb.length > 16_384) return null
    }
    return sb.toString()
  }

  private class Limited(private val src: InputStream, private var left: Long) : InputStream() {
    override fun read(): Int {
      val one = ByteArray(1)
      val n = read(one, 0, 1)
      return if (n < 0) -1 else one[0].toInt() and 0xff
    }
    override fun read(b: ByteArray, off: Int, len: Int): Int {
      if (left <= 0) return -1
      val n = src.read(b, off, minOf(len.toLong(), left).toInt())
      if (n > 0) left -= n
      return n
    }
  }

  private class Chunked(private val src: InputStream, private val lines: (InputStream) -> String?) : InputStream() {
    private var left = 0L
    private var done = false
    override fun read(): Int {
      val one = ByteArray(1)
      val n = read(one, 0, 1)
      return if (n < 0) -1 else one[0].toInt() and 0xff
    }
    override fun read(b: ByteArray, off: Int, len: Int): Int {
      if (done) return -1
      if (left == 0L) {
        val line = lines(src) ?: return -1
        val size = line.substringBefore(';').trim().toLongOrNull(16) ?: return -1
        if (size == 0L) {
          done = true
          while (true) {
            val trailer = lines(src) ?: break
            if (trailer.isEmpty()) break
          }
          return -1
        }
        left = size
      }
      val n = src.read(b, off, minOf(len.toLong(), left).toInt())
      if (n < 0) return -1
      left -= n
      if (left == 0L) lines(src)
      return n
    }
  }

  private fun bodyOf(request: Request, input: InputStream): InputStream = when {
    request.headers["transfer-encoding"]?.contains("chunked", ignoreCase = true) == true -> Chunked(input) { readLine(it) }
    else -> Limited(input, request.headers["content-length"]?.toLongOrNull() ?: 0L)
  }

  private fun readJson(request: Request, input: InputStream): JSONObject {
    val length = request.headers["content-length"]?.toLongOrNull() ?: 0L
    if (length > MAX_JSON) throw IllegalArgumentException("demasiado grande")
    return JSONObject(String(bodyOf(request, input).readBytes(), Charsets.UTF_8).ifBlank { "{}" })
  }

  private fun respond(out: OutputStream, code: Int, body: String? = null) {
    val bytes = body?.toByteArray(Charsets.UTF_8) ?: ByteArray(0)
    val status = when (code) { 200 -> "OK"; 204 -> "No Content"; 400 -> "Bad Request"; 403 -> "Forbidden"; 404 -> "Not Found"; 409 -> "Conflict"; else -> "Error" }
    val head = "HTTP/1.1 $code $status\r\nContent-Type: application/json\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
    out.write(head.toByteArray(Charsets.UTF_8))
    out.write(bytes)
    out.flush()
  }

  private fun handle(socket: Socket) {
    try {
      socket.soTimeout = 30_000
      val input = socket.getInputStream().buffered()
      val out = socket.getOutputStream()
      val first = readLine(input) ?: return
      val parts = first.split(' ')
      if (parts.size < 2) return
      val headers = HashMap<String, String>()
      while (true) {
        val line = readLine(input) ?: return
        if (line.isEmpty()) break
        val at = line.indexOf(':')
        if (at > 0) headers[line.substring(0, at).trim().lowercase()] = line.substring(at + 1).trim()
      }
      val raw = parts[1]
      val query = HashMap<String, String>()
      raw.substringAfter('?', "").split('&').filter { it.contains('=') }.forEach {
        query[URLDecoder.decode(it.substringBefore('='), "UTF-8")] = URLDecoder.decode(it.substringAfter('='), "UTF-8")
      }
      val request = Request(parts[0].uppercase(), raw.substringBefore('?'), query, headers)
      route(request, input, out, socket.inetAddress.hostAddress ?: "")
    } catch (_: Exception) {
    } finally {
      runCatching { socket.close() }
    }
  }

  private fun route(request: Request, input: InputStream, out: OutputStream, ip: String) {
    when {
      request.method == "GET" && request.path == "$API/info" -> respond(out, 200, info().toString())
      request.method == "POST" && request.path == "$API/register" -> {
        val o = readJson(request, input)
        if (o.optString("fingerprint") != fingerprint) emit(peerEvent(o, ip))
        respond(out, 200, info().toString())
      }
      request.method == "POST" && request.path == "$API/prepare-upload" -> prepare(request, input, out, ip)
      request.method == "POST" && request.path == "$API/upload" -> upload(request, input, out, ip)
      request.method == "POST" && request.path == "$API/cancel" -> {
        val sid = request.query["sessionId"] ?: ""
        sessions.remove(sid)?.let {
          it.latch.countDown()
          emit(JSONObject().put("type", "cancelled").put("sessionId", it.id).put("alias", it.alias))
        }
        respond(out, 200)
      }
      else -> respond(out, 404)
    }
  }

  /** Alguien quiere enviarte archivos: se le pregunta al usuario y se espera su respuesta. */
  private fun prepare(request: Request, input: InputStream, out: OutputStream, ip: String) {
    val body = try { readJson(request, input) } catch (_: Exception) { return respond(out, 400) }
    val files = body.optJSONObject("files") ?: return respond(out, 400)
    if (files.length() == 0 || files.length() > 500) return respond(out, 400)
    if (sessions.isNotEmpty()) return respond(out, 409)
    val metas = LinkedHashMap<String, FileMeta>()
    val tokens = LinkedHashMap<String, String>()
    for (id in files.keys()) {
      val f = files.getJSONObject(id)
      metas[id] = FileMeta(id, f.optString("fileName", "archivo"), f.optLong("size", 0), f.optString("fileType", ""))
      tokens[id] = UUID.randomUUID().toString()
    }
    val who = body.optJSONObject("info")?.optString("alias", ip) ?: ip
    val session = Session(UUID.randomUUID().toString(), ip, who, metas, tokens)
    sessions[session.id] = session
    val list = JSONArray()
    metas.values.forEach { list.put(JSONObject().put("id", it.id).put("name", it.name).put("size", it.size).put("fileType", it.type)) }
    emit(JSONObject().put("type", "request").put("sessionId", session.id).put("alias", who).put("files", list))
    session.latch.await(120, TimeUnit.SECONDS)
    if (!session.accepted || !sessions.containsKey(session.id)) {
      sessions.remove(session.id)
      return respond(out, 403)
    }
    val granted = JSONObject()
    tokens.forEach { (id, token) -> granted.put(id, token) }
    respond(out, 200, JSONObject().put("sessionId", session.id).put("files", granted).toString())
  }

  private fun safeName(name: String): String {
    val clean = name.substringAfterLast('/').substringAfterLast('\\').replace(Regex("[\\u0000-\\u001f:*?\"<>|]"), "_").trim().trimStart('.')
    return clean.ifEmpty { "archivo" }.take(120)
  }

  private fun uniqueFile(dir: File, name: String): File {
    var target = File(dir, name)
    val stem = name.substringBeforeLast('.', name)
    val ext = if (name.contains('.')) "." + name.substringAfterLast('.') else ""
    var n = 1
    while (target.exists()) target = File(dir, "$stem ($n)$ext").also { n++ }
    return target
  }

  private fun upload(request: Request, input: InputStream, out: OutputStream, ip: String) {
    val sid = request.query["sessionId"] ?: return respond(out, 403)
    val session = sessions[sid] ?: return respond(out, 403)
    val fileId = request.query["fileId"] ?: return respond(out, 400)
    val meta = session.files[fileId] ?: return respond(out, 403)
    if (!session.accepted || session.ip != ip || session.tokens[fileId] != request.query["token"]) return respond(out, 403)
    receiveDir.mkdirs()
    val target = uniqueFile(receiveDir, safeName(meta.name))
    var total = 0L
    var lastReport = 0L
    try {
      FileOutputStream(target).use { file ->
        val body = bodyOf(request, input)
        val buffer = ByteArray(64 * 1024)
        while (true) {
          val n = body.read(buffer)
          if (n < 0) break
          file.write(buffer, 0, n)
          total += n
          val now = System.currentTimeMillis()
          if (now - lastReport > 250) {
            lastReport = now
            emit(JSONObject().put("type", "progress").put("sessionId", session.id).put("name", target.name).put("done", total).put("size", meta.size))
          }
        }
      }
    } catch (_: Exception) {
      target.delete()
      return respond(out, 500)
    }
    if (meta.size > 0 && total != meta.size) {
      target.delete()
      return respond(out, 500)
    }
    session.finished.add(fileId)
    emit(JSONObject().put("type", "received").put("sessionId", session.id).put("name", target.name).put("path", target.absolutePath).put("size", total).put("alias", session.alias))
    respond(out, 200)
    if (session.finished.size >= session.files.size) {
      sessions.remove(session.id)
      emit(JSONObject().put("type", "done").put("sessionId", session.id).put("count", session.files.size).put("alias", session.alias))
    }
  }

  /** La respuesta del usuario a «¿Aceptas recibir…?». */
  fun answer(sessionId: String, accept: Boolean) {
    val session = sessions[sessionId] ?: return
    session.accepted = accept
    if (!accept) sessions.remove(sessionId)
    session.latch.countDown()
  }

  /* ---------- Enviar ---------- */

  /** `peer`: {ip, port, protocol}. `files`: [{id, uri, name, size, type}]. El avance sale por eventos sendProgress / sendDone / sendError. */
  fun send(context: Context, peer: String, files: String) {
    sendCancelled = false
    pool.execute {
      try {
        val p = JSONObject(peer)
        val list = JSONArray(files)
        val base = "${p.optString("protocol", "https")}://${p.getString("ip")}:${p.optInt("port", DEFAULT_PORT)}"
        sendBase = base
        val offered = JSONObject()
        for (i in 0 until list.length()) {
          val f = list.getJSONObject(i)
          offered.put(f.getString("id"), JSONObject().put("id", f.getString("id")).put("fileName", f.getString("name")).put("size", f.optLong("size", 0)).put("fileType", f.optString("type", "application/octet-stream")))
        }
        val prepare = open("$base$API/prepare-upload", "POST", 5000, 130_000)
        prepare.doOutput = true
        prepare.setRequestProperty("Content-Type", "application/json")
        prepare.outputStream.use { it.write(JSONObject().put("info", info()).put("files", offered).toString().toByteArray(Charsets.UTF_8)) }
        val code = prepare.responseCode
        if (code == 204) return@execute emit(JSONObject().put("type", "sendDone").put("count", 0))
        if (code == 403) return@execute emit(JSONObject().put("type", "sendError").put("message", "El otro dispositivo rechazó los archivos."))
        if (code == 409) return@execute emit(JSONObject().put("type", "sendError").put("message", "El otro dispositivo está ocupado con otro envío."))
        if (code != 200) return@execute emit(JSONObject().put("type", "sendError").put("message", "El otro dispositivo respondió $code."))
        val answer = JSONObject(prepare.inputStream.use { String(it.readBytes(), Charsets.UTF_8) })
        val session = answer.getString("sessionId")
        sendSession = session
        val tokens = answer.getJSONObject("files")
        var sent = 0
        for (i in 0 until list.length()) {
          if (sendCancelled) break
          val f = list.getJSONObject(i)
          val id = f.getString("id")
          val token = tokens.optString(id, "")
          if (token.isEmpty()) continue
          val size = f.optLong("size", 0)
          val query = "sessionId=${Uri.encode(session)}&fileId=${Uri.encode(id)}&token=${Uri.encode(token)}"
          val upload = open("$base$API/upload?$query", "POST", 5000, 60_000)
          upload.doOutput = true
          upload.setRequestProperty("Content-Type", f.optString("type", "application/octet-stream"))
          if (size > 0) upload.setFixedLengthStreamingMode(size) else upload.setChunkedStreamingMode(64 * 1024)
          var done = 0L
          var lastReport = 0L
          context.contentResolver.openInputStream(Uri.parse(f.getString("uri"))).use { source ->
            if (source == null) throw IllegalStateException("No pude leer ${f.getString("name")}.")
            upload.outputStream.use { sink ->
              val buffer = ByteArray(64 * 1024)
              while (true) {
                if (sendCancelled) throw IllegalStateException("Envío cancelado.")
                val n = source.read(buffer)
                if (n < 0) break
                sink.write(buffer, 0, n)
                done += n
                val now = System.currentTimeMillis()
                if (now - lastReport > 250) {
                  lastReport = now
                  emit(JSONObject().put("type", "sendProgress").put("name", f.getString("name")).put("done", done).put("size", size).put("index", i + 1).put("count", list.length()))
                }
              }
            }
          }
          if (upload.responseCode != 200) throw IllegalStateException("El otro dispositivo no aceptó ${f.getString("name")} (${upload.responseCode}).")
          upload.disconnect()
          sent++
        }
        emit(JSONObject().put("type", "sendDone").put("count", sent))
      } catch (e: Exception) {
        emit(JSONObject().put("type", "sendError").put("message", e.message ?: "No se pudo enviar."))
      } finally {
        sendBase = null
        sendSession = null
      }
    }
  }

  fun cancelSend() {
    sendCancelled = true
    val base = sendBase
    val session = sendSession
    if (base != null && session != null) {
      pool.execute {
        runCatching {
          val connection = open("$base$API/cancel?sessionId=${Uri.encode(session)}", "POST", 2000, 3000)
          connection.responseCode
          connection.disconnect()
        }
      }
    }
  }
}

class PyroHornsLocalSendModule : Module() {
  private fun ctx(): Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PyroHornsLocalSend")
    Events("onLocalSend")
    OnCreate { PyroHornsLocalSend.listener = { json -> sendEvent("onLocalSend", mapOf("json" to json)) } }
    OnDestroy {
      PyroHornsLocalSend.listener = null
      PyroHornsLocalSend.stop()
    }
    Function("localSendStart") { alias: String, dir: String -> PyroHornsLocalSend.start(ctx(), alias, dir) }
    Function("localSendStop") { PyroHornsLocalSend.stop() }
    Function("localSendAnnounce") { PyroHornsLocalSend.announce() }
    Function("localSendScan") { PyroHornsLocalSend.scan() }
    Function("localSendAnswer") { sessionId: String, accept: Boolean -> PyroHornsLocalSend.answer(sessionId, accept) }
    Function("localSendSend") { peer: String, files: String -> PyroHornsLocalSend.send(ctx(), peer, files) }
    Function("localSendCancel") { PyroHornsLocalSend.cancelSend() }
  }
}
