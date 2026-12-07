package com.ojussinghal.learnmusic

import android.content.res.AssetManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.min

/**
 * Stream handle for a static APK asset (via AssetManager.openFd or streamed InputStream),
 * allowing zero-full-file-heap-copy HTTP 200 / Range 206 responses in 64 KB chunks.
 */
class StaticAssetStream(
    val totalLength: Long?,
    val openStreamAt: (offset: Long) -> InputStream?
)

/**
 * Multi-Threaded Embedded Loopback HTTP/1.1 Server (`127.0.0.1`) for Android.
 * Serves the exact vanilla ES-module web application in a secure context
 * (enabling ES Modules, AudioWorklet, MediaStream getUserMedia, and persistent localStorage)
 * while providing 100% API parity with `server.py` offline on-device.
 */
class LocalAppServer(
    private val dataStore: AppDataStore,
    private val staticAssetReader: (String) -> ByteArray?,
    private val preferredPort: Int = 18080,
    private val staticAssetStreamOpener: ((String) -> StaticAssetStream?)? = null
) {
    private val running = AtomicBoolean(false)
    private val lifecycleLock = Any()
    private val activeClients = ConcurrentHashMap.newKeySet<Socket>()
    private val staticAssetLengthCache = ConcurrentHashMap<String, Long>()
    private val currentAllowedOrigin = ThreadLocal<String?>()
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var workerPool: ExecutorService? = null

    @Volatile
    var port: Int = 0
        private set

    val baseUrl: String
        get() = "http://127.0.0.1:$port"

    private fun bindServerSocket(loopback: InetAddress): ServerSocket {
        if (preferredPort > 0) {
            for (attempt in 1..BIND_RETRY_ATTEMPTS) {
                val candidate = ServerSocket()
                try {
                    candidate.reuseAddress = true
                    candidate.bind(InetSocketAddress(loopback, preferredPort), 128)
                    return candidate
                } catch (_: Exception) {
                    closeQuietly(candidate)
                    if (attempt < BIND_RETRY_ATTEMPTS) {
                        try {
                            Thread.sleep(BIND_RETRY_DELAY_MS)
                        } catch (_: InterruptedException) {
                            Thread.currentThread().interrupt()
                            break
                        }
                    }
                }
            }
        }
        return ServerSocket().apply {
            reuseAddress = true
            bind(InetSocketAddress(loopback, 0), 128)
        }
    }

    private fun closeQuietly(socket: ServerSocket?) {
        try {
            socket?.close()
        } catch (_: Exception) {
        }
    }

    private fun closeQuietly(socket: Socket?) {
        try {
            socket?.close()
        } catch (_: Exception) {
        }
    }

    fun start(): Int = synchronized(lifecycleLock) {
        if (!running.compareAndSet(false, true)) return@synchronized port
        val socket = try {
            val loopback = InetAddress.getByName("127.0.0.1")
            bindServerSocket(loopback)
        } catch (t: Throwable) {
            running.set(false)
            throw t
        }
        serverSocket = socket
        port = socket.localPort

        val workerSeq = AtomicInteger(0)
        val pool = ThreadPoolExecutor(
            MAX_WORKER_THREADS,
            MAX_WORKER_THREADS,
            WORKER_KEEP_ALIVE_SEC,
            TimeUnit.SECONDS,
            LinkedBlockingQueue(MAX_QUEUED_CONNECTIONS),
            ThreadFactory { runnable ->
                Thread(runnable, "LearnMusicHttpWorker-${workerSeq.incrementAndGet()}").apply {
                    isDaemon = true
                }
            }
        ).apply {
            allowCoreThreadTimeOut(true)
        }
        workerPool = pool

        acceptThread = Thread({
            while (running.get()) {
                val client = try {
                    socket.accept()
                } catch (_: Exception) {
                    if (!running.get()) break
                    continue
                }
                val currentPool = workerPool
                if (currentPool == null || !running.get()) {
                    closeQuietly(client)
                    if (!running.get()) break
                    continue
                }
                activeClients.add(client)
                try {
                    currentPool.execute { handleClient(client) }
                } catch (_: RejectedExecutionException) {
                    activeClients.remove(client)
                    closeQuietly(client)
                } catch (_: Exception) {
                    activeClients.remove(client)
                    closeQuietly(client)
                }
            }
        }, "LearnMusicHttpAccept").apply {
            isDaemon = true
            start()
        }
        port
    }

    fun stop() = synchronized(lifecycleLock) {
        running.set(false)
        closeQuietly(serverSocket)
        serverSocket = null
        val snapshot = activeClients.toList()
        activeClients.clear()
        for (client in snapshot) {
            closeQuietly(client)
        }
        workerPool?.shutdownNow()
        workerPool = null
        acceptThread?.interrupt()
        acceptThread = null
    }

    private sealed class OriginValidation {
        object Absent : OriginValidation()
        class Allowed(val origin: String) : OriginValidation()
        object Forbidden : OriginValidation()
    }

    private fun isAllowedHost(rawHost: String?, httpVersion: String, hostCount: Int): Boolean {
        if (hostCount > 1) return false
        if (rawHost == null) {
            return httpVersion == "HTTP/1.0"
        }
        val normalized = rawHost.trim().lowercase(Locale.ROOT)
        val actualPort = port
        return normalized == "127.0.0.1:$actualPort" ||
            normalized == "localhost:$actualPort" ||
            normalized == "127.0.0.1" ||
            normalized == "localhost"
    }

    private fun validateOrigin(rawOrigin: String?, originCount: Int): OriginValidation {
        if (originCount == 0) return OriginValidation.Absent
        if (originCount > 1 || rawOrigin == null) return OriginValidation.Forbidden
        val trimmed = rawOrigin.trim()
        val actualPort = port
        return if (
            trimmed.equals("http://127.0.0.1:$actualPort", ignoreCase = true) ||
            trimmed.equals("http://localhost:$actualPort", ignoreCase = true)
        ) {
            OriginValidation.Allowed(trimmed)
        } else {
            OriginValidation.Forbidden
        }
    }

    private fun handleClient(socket: Socket) {
        var rawOutputStream: java.io.OutputStream? = null
        try {
            socket.use { client ->
                if (!running.get()) return
                client.soTimeout = 15_000
                val input = BufferedInputStream(client.getInputStream())
                rawOutputStream = client.getOutputStream()
                val output = BufferedOutputStream(rawOutputStream!!)

                val requestLine = try {
                    readLine(input, MAX_REQUEST_LINE_BYTES)
                } catch (_: LineTooLongException) {
                    writeJson(output, 414, JSONObject().put("error", "Request line too long"))
                    return
                } ?: return
                val parts = requestLine.trim().split(" ").filter { it.isNotEmpty() }
                if (parts.size < 2 || parts.size > 3) {
                    writeJson(output, 400, JSONObject().put("error", "Malformed request line"))
                    return
                }
                val method = parts[0].uppercase(Locale.ROOT)
                val isHead = method == "HEAD"
                val rawTarget = parts[1]
                val httpVersion = parts.getOrNull(2)?.uppercase(Locale.ROOT) ?: "HTTP/1.0"
                if (parts.size == 3 && !httpVersion.startsWith("HTTP/")) {
                    writeJson(output, 400, JSONObject().put("error", "Malformed HTTP version"), headOnly = isHead)
                    return
                }

                val headers = HashMap<String, String>()
                var headerCount = 0
                var hostCount = 0
                var originCount = 0
                var conflictingContentLength = false
                while (true) {
                    val line = try {
                        readLine(input, MAX_HEADER_LINE_BYTES)
                    } catch (_: LineTooLongException) {
                        writeJson(output, 431, JSONObject().put("error", "Header line too long"), headOnly = isHead)
                        return
                    }
                    if (line == null) {
                        writeJson(output, 400, JSONObject().put("error", "Truncated request headers"), headOnly = isHead)
                        return
                    }
                    if (line.isEmpty()) break
                    headerCount++
                    if (headerCount > MAX_HEADER_COUNT) {
                        writeJson(output, 431, JSONObject().put("error", "Too many request headers"), headOnly = isHead)
                        return
                    }
                    val sep = line.indexOf(':')
                    if (sep <= 0) {
                        writeJson(output, 400, JSONObject().put("error", "Malformed request header"), headOnly = isHead)
                        return
                    }
                    val headerName = line.substring(0, sep).trim().lowercase(Locale.ROOT)
                    if (headerName.isEmpty()) {
                        writeJson(output, 400, JSONObject().put("error", "Malformed request header"), headOnly = isHead)
                        return
                    }
                    val headerVal = line.substring(sep + 1).trim()
                    when (headerName) {
                        "host" -> {
                            hostCount++
                            headers["host"] = headerVal
                        }
                        "origin" -> {
                            originCount++
                            headers["origin"] = headerVal
                        }
                        "content-length" -> {
                            val existing = headers["content-length"]
                            if (existing != null && existing != headerVal) {
                                conflictingContentLength = true
                            }
                            headers["content-length"] = headerVal
                        }
                        "transfer-encoding" -> {
                            val existing = headers["transfer-encoding"]
                            headers["transfer-encoding"] = if (existing == null) headerVal else "$existing, $headerVal"
                        }
                        else -> headers[headerName] = headerVal
                    }
                }

                // Strict loopback Host & Origin enforcement (blocks cross-origin exfiltration, CSRF & DNS rebinding)
                if (!isAllowedHost(headers["host"], httpVersion, hostCount)) {
                    writeJson(output, 403, JSONObject().put("error", "Forbidden host"), headOnly = isHead)
                    return
                }
                when (val originCheck = validateOrigin(headers["origin"], originCount)) {
                    OriginValidation.Forbidden -> {
                        writeJson(output, 403, JSONObject().put("error", "Forbidden origin"), headOnly = isHead)
                        return
                    }
                    is OriginValidation.Allowed -> currentAllowedOrigin.set(originCheck.origin)
                    OriginValidation.Absent -> currentAllowedOrigin.set(null)
                }

                // RFC 9112 §6.3: reject requests carrying both Transfer-Encoding and Content-Length
                if (headers.containsKey("transfer-encoding") && headers.containsKey("content-length")) {
                    writeJson(
                        output,
                        400,
                        JSONObject().put("error", "Conflicting Transfer-Encoding and Content-Length headers"),
                        headOnly = isHead
                    )
                    return
                }
                if (conflictingContentLength) {
                    writeJson(
                        output,
                        400,
                        JSONObject().put("error", "Conflicting Content-Length headers"),
                        headOnly = isHead
                    )
                    return
                }

                val pathOnly = rawTarget.substringBefore('?')
                val rawQuery = rawTarget.substringAfter('?', "")
                val decodedPath = percentDecodePath(pathOnly)
                if (decodedPath == null) {
                    writeJson(
                        output,
                        400,
                        JSONObject().put("error", "Malformed percent-encoding in URL path"),
                        headOnly = isHead
                    )
                    return
                }
                val queryParams = parseQueryParams(rawQuery)

                if (method == "OPTIONS") {
                    writeResponse(output, 200, "OK", "text/plain; charset=utf-8", ByteArray(0))
                    return
                }

                when (method) {
                    "GET", "HEAD" -> handleGet(decodedPath, queryParams, headers, output, headOnly = isHead)
                    "POST" -> {
                        val body = readPostBody(input, output, headers, conflictingContentLength) ?: return
                        handlePost(decodedPath, queryParams, body, output)
                    }
                    else -> writeJson(
                        output,
                        405,
                        JSONObject().put("error", "Method not allowed"),
                        headOnly = isHead,
                        extraHeaders = mapOf("Allow" to "GET, HEAD, POST, OPTIONS")
                    )
                }
            }
        } catch (_: OutOfMemoryError) {
            try {
                rawOutputStream?.apply {
                    write(OOM_503_RESPONSE)
                    flush()
                }
            } catch (_: Throwable) {
                // Ignore secondary write failures under memory pressure
            }
        } catch (_: Exception) {
            // Client disconnected or malformed request
        } finally {
            currentAllowedOrigin.remove()
            activeClients.remove(socket)
        }
    }

    private fun handleGet(
        path: String,
        queryParams: Map<String, String>,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean
    ) {
        if (hasPathTraversal(path)) {
            writeJson(output, 403, JSONObject().put("error", "Forbidden"), headOnly)
            return
        }
        when {
            path == "/api/songs" -> {
                val resp = JSONObject().put("custom_songs", dataStore.listSongs())
                writeJson(output, 200, resp, headOnly)
                return
            }
            path == "/api/dataset/summary" -> {
                writeJson(output, 200, dataStore.getDatasetSummary("piano"), headOnly)
                return
            }
            path == "/api/dataset/ukulele/summary" -> {
                writeJson(output, 200, dataStore.getDatasetSummary("ukulele"), headOnly)
                return
            }
            path == "/api/dataset/guitar/summary" -> {
                writeJson(output, 200, dataStore.getDatasetSummary("guitar"), headOnly)
                return
            }
            path == "/api/dataset/vocal/summary" -> {
                writeJson(output, 200, dataStore.getDatasetSummary("vocal"), headOnly)
                return
            }
            path == "/api/dataset/profile" -> {
                val prof = dataStore.getCustomCalibratedProfile("piano")
                if (prof != null) {
                    writeJson(output, 200, prof, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "No custom piano profile"), headOnly)
                }
                return
            }
            path == "/api/dataset/ukulele/profile" -> {
                val prof = dataStore.getCustomCalibratedProfile("ukulele")
                if (prof != null) {
                    writeJson(output, 200, prof, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "No custom ukulele profile"), headOnly)
                }
                return
            }
            path == "/api/dataset/guitar/profile" -> {
                val prof = dataStore.getCustomCalibratedProfile("guitar")
                if (prof != null) {
                    writeJson(output, 200, prof, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "No custom guitar profile"), headOnly)
                }
                return
            }
            path == "/api/dataset/vocal/profile" -> {
                val prof = dataStore.getCustomCalibratedProfile("vocal")
                if (prof != null) {
                    writeJson(output, 200, prof, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "No custom vocal profile"), headOnly)
                }
                return
            }
            path == "/api/dataset/zip" -> {
                serveDatasetZip("piano", "piano_acoustic_dataset.zip", headers, output, headOnly)
                return
            }
            path == "/api/dataset/ukulele/zip" -> {
                serveDatasetZip("ukulele", "ukulele_acoustic_dataset.zip", headers, output, headOnly)
                return
            }
            path == "/api/dataset/guitar/zip" -> {
                serveDatasetZip("guitar", "guitar_acoustic_dataset.zip", headers, output, headOnly)
                return
            }
            path == "/api/dataset/vocal/zip" -> {
                serveDatasetZip("vocal", "vocal_acoustic_dataset.zip", headers, output, headOnly)
                return
            }
            path.startsWith("/audio_dataset/ukulele/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/ukulele/samples/")
                val wav = dataStore.getSampleWavFile("ukulele", fname)
                if (wav != null) {
                    serveFileWithRange(wav, guessMimeType(wav.name), headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Ukulele sample not found"), headOnly)
                }
                return
            }
            path.startsWith("/audio_dataset/guitar/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/guitar/samples/")
                val wav = dataStore.getSampleWavFile("guitar", fname)
                if (wav != null) {
                    serveFileWithRange(wav, guessMimeType(wav.name), headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Guitar sample not found"), headOnly)
                }
                return
            }
            path.startsWith("/audio_dataset/vocal/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/vocal/samples/")
                val wav = dataStore.getSampleWavFile("vocal", fname)
                if (wav != null) {
                    serveFileWithRange(wav, guessMimeType(wav.name), headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Vocal sample not found"), headOnly)
                }
                return
            }
            path.startsWith("/audio_dataset/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/samples/")
                val wav = dataStore.getSampleWavFile("piano", fname)
                if (wav != null) {
                    serveFileWithRange(wav, guessMimeType(wav.name), headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Piano sample not found"), headOnly)
                }
                return
            }
            path == "/api/sessions/recordings" -> {
                val instFilter = queryParams["instrument"]?.takeIf { it in VALID_INSTRUMENTS }
                writeJson(output, 200, dataStore.listSessionRecordings(instFilter), headOnly)
                return
            }
            path.startsWith("/api/sessions/recordings/") -> {
                val rel = path.removePrefix("/api/sessions/recordings/").trim('/')
                val segs = rel.split("/")
                if (segs.size == 2 && segs[0] in VALID_INSTRUMENTS && segs[1].endsWith(".json")) {
                    val meta = dataStore.getSessionRecordingMeta(segs[0], segs[1].removeSuffix(".json"))
                    if (meta != null) {
                        writeJson(output, 200, meta, headOnly)
                        return
                    }
                }
                writeJson(output, 404, JSONObject().put("error", "Session recording metadata not found"), headOnly)
                return
            }
            path == "/session_recordings/index.json" -> {
                val indexFile = dataStore.sessionIndexFile
                if (indexFile.exists() && indexFile.isFile) {
                    serveFileWithRange(indexFile, guessMimeType(indexFile.name), headers, output, headOnly)
                } else {
                    writeJson(
                        output,
                        200,
                        JSONObject().put("recordings", JSONArray()).put("updated_at", JSONObject.NULL),
                        headOnly
                    )
                }
                return
            }
            path.startsWith("/session_recordings/") -> {
                val rel = path.removePrefix("/session_recordings/").trim('/')
                val segs = rel.split("/")
                if (segs.size == 2 && segs[0] in VALID_INSTRUMENTS) {
                    val file = dataStore.getSessionRecordingWavFile(segs[0], segs[1])
                    if (file != null) {
                        serveFileWithRange(file, guessMimeType(file.name), headers, output, headOnly)
                        return
                    }
                }
                writeJson(output, 404, JSONObject().put("error", "Session recording not found"), headOnly)
                return
            }
            path == "/api/backing/packs" -> {
                writeJson(output, 200, dataStore.listBackingPacks(), headOnly)
                return
            }
            path == "/api/feedback" -> {
                val levelFilter = queryParams["level"]?.takeIf { it.isNotBlank() }
                    ?: queryParams["levelNumber"]?.takeIf { it.isNotBlank() }
                val resp = dataStore.listFeedback(
                    instrumentFilter = queryParams["instrument"],
                    levelFilter = levelFilter,
                    lessonIdFilter = queryParams["lessonId"],
                    partIdFilter = queryParams["partId"]
                )
                writeJson(output, 200, resp, headOnly)
                return
            }
            path == "/api/feedback/export" -> {
                val levelFilter = queryParams["level"]?.takeIf { it.isNotBlank() }
                    ?: queryParams["levelNumber"]?.takeIf { it.isNotBlank() }
                val payloadObj = dataStore.exportFeedback(
                    instrumentFilter = queryParams["instrument"],
                    levelFilter = levelFilter,
                    lessonIdFilter = queryParams["lessonId"],
                    partIdFilter = queryParams["partId"]
                )
                val jsonBytes = payloadObj.toString(2).toByteArray(Charsets.UTF_8)
                writeResponse(
                    output,
                    200,
                    "OK",
                    "application/json; charset=utf-8",
                    if (headOnly) ByteArray(0) else jsonBytes,
                    extraHeaders = mapOf(
                        "Content-Disposition" to "attachment; filename=\"learn_music_feedback.json\"",
                        "Content-Length" to jsonBytes.size.toString()
                    )
                )
                return
            }
            path.startsWith("/audio_packs/") -> {
                val rel = path.removePrefix("/audio_packs/")
                if (hasPathTraversal(rel)) {
                    writeJson(output, 403, JSONObject().put("error", "Forbidden"), headOnly)
                    return
                }
                val file = dataStore.resolveBackingPackFile(rel)
                if (file != null) {
                    serveFileWithRange(
                        file = file,
                        mimeType = guessMimeType(file.name),
                        headers = headers,
                        output = output,
                        headOnly = headOnly,
                        cacheControl = IMMUTABLE_CACHE_CONTROL
                    )
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Backing pack file not found"), headOnly)
                }
                return
            }
        }

        // Static web assets from APK assets/www/ (streamed with Range 206 in 64 KB chunks)
        val normalized = normalizeAssetPath(path)
        if (normalized == null) {
            writeJson(output, 403, JSONObject().put("error", "Forbidden"), headOnly)
            return
        }
        val mime = guessMimeType(normalized)
        val cacheControl = cacheControlForStaticPath(normalized)

        val explicitStream = staticAssetStreamOpener?.invoke(normalized)
        if (explicitStream != null) {
            serveStaticAssetStreamWithRange(normalized, explicitStream, mime, headers, output, headOnly, cacheControl)
            return
        }

        val bundledStream = dataStore.openBundledAsset(normalized)
        if (bundledStream != null) {
            serveInputStreamAssetWithRange(
                assetPath = normalized,
                firstStream = bundledStream,
                reopenStream = { dataStore.openBundledAsset(normalized) },
                mimeType = mime,
                headers = headers,
                output = output,
                headOnly = headOnly,
                cacheControl = cacheControl
            )
            return
        }

        val bytes = staticAssetReader(normalized)
        if (bytes == null) {
            writeJson(output, 404, JSONObject().put("error", "Not found: $normalized"), headOnly)
            return
        }
        serveBytesSliceWithRange(bytes, bytes.size, mime, headers, output, headOnly, cacheControl)
    }

    private fun optStringSafe(obj: JSONObject, key: String): String {
        if (!obj.has(key) || obj.isNull(key)) return ""
        return obj.opt(key) as? String ?: ""
    }

    private fun handlePost(
        path: String,
        queryParams: Map<String, String>,
        body: ByteArray,
        output: BufferedOutputStream
    ) {
        try {
            when (path) {
                "/api/parse-midi" -> {
                    val result = MidiFileParser.parse(body)
                    writeJson(output, 200, result)
                }
                "/api/songs/save" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val id = dataStore.saveSong(data)
                    writeJson(output, 200, JSONObject().put("success", true).put("id", id))
                }
                "/api/dataset/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = optStringSafe(data, "audioBase64")
                    writeJson(output, 200, dataStore.saveDatasetSample("piano", meta, b64))
                }
                "/api/dataset/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("piano"))
                    } catch (e: IllegalStateException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Calibration failed")
                        )
                    } catch (e: IllegalArgumentException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Invalid calibration audio")
                        )
                    }
                }
                "/api/dataset/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("piano"))
                }
                "/api/dataset/ukulele/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = optStringSafe(data, "audioBase64")
                    writeJson(output, 200, dataStore.saveDatasetSample("ukulele", meta, b64))
                }
                "/api/dataset/ukulele/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("ukulele"))
                    } catch (e: IllegalStateException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Ukulele calibration failed")
                        )
                    } catch (e: IllegalArgumentException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Invalid ukulele calibration audio")
                        )
                    }
                }
                "/api/dataset/ukulele/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("ukulele"))
                }
                "/api/dataset/guitar/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = optStringSafe(data, "audioBase64")
                    writeJson(output, 200, dataStore.saveDatasetSample("guitar", meta, b64))
                }
                "/api/dataset/guitar/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("guitar"))
                    } catch (e: IllegalStateException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Guitar calibration failed")
                        )
                    } catch (e: IllegalArgumentException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Invalid guitar calibration audio")
                        )
                    }
                }
                "/api/dataset/guitar/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("guitar"))
                }
                "/api/dataset/vocal/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = optStringSafe(data, "audioBase64")
                    writeJson(output, 200, dataStore.saveDatasetSample("vocal", meta, b64))
                }
                "/api/dataset/vocal/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("vocal"))
                    } catch (e: IllegalStateException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Vocal calibration failed")
                        )
                    } catch (e: IllegalArgumentException) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("success", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Invalid vocal calibration audio")
                        )
                    }
                }
                "/api/dataset/vocal/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("vocal"))
                }
                "/api/sessions/recording/audio" -> {
                    val inst = queryParams["instrument"]?.takeIf { it.isNotBlank() } ?: "piano"
                    val sid = queryParams["sessionId"]?.takeIf { it.isNotBlank() } ?: "session"
                    writeJson(output, 200, dataStore.saveSessionRecordingAudio(inst, sid, body))
                }
                "/api/sessions/recording/meta" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    writeJson(output, 200, dataStore.saveSessionRecordingMeta(data))
                }
                "/api/feedback" -> {
                    try {
                        val data = JSONObject(body.toString(Charsets.UTF_8))
                        writeJson(output, 200, dataStore.saveFeedback(data))
                    } catch (e: Exception) {
                        writeJson(
                            output,
                            400,
                            JSONObject()
                                .put("ok", false)
                                .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Invalid feedback payload")
                        )
                    }
                }
                else -> writeJson(output, 404, JSONObject().put("error", "Unknown endpoint: $path"))
            }
        } catch (e: IllegalArgumentException) {
            writeJson(
                output,
                400,
                JSONObject()
                    .put("success", false)
                    .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Invalid request")
            )
        } catch (e: Exception) {
            writeJson(
                output,
                400,
                JSONObject()
                    .put("success", false)
                    .put("error", e.message?.takeIf { it.isNotBlank() } ?: "Bad request")
            )
        }
    }

    private fun serveFileWithRange(
        file: File,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null,
        extraResponseHeaders: Map<String, String> = emptyMap()
    ) {
        val raf = try {
            RandomAccessFile(file, "r")
        } catch (_: IOException) {
            writeJson(output, 404, JSONObject().put("error", "File not found"), headOnly)
            return
        }
        raf.use { openRaf ->
            val totalLen = openRaf.length()
            val rangeResult = parseByteRange(headers["range"], totalLen)
            if (rangeResult is ByteRangeResult.Unsatisfiable) {
                writeRangeNotSatisfiable(output, totalLen)
                return
            }
            val extra = LinkedHashMap<String, String>()
            extra.putAll(extraResponseHeaders)
            extra["Accept-Ranges"] = "bytes"
            if (cacheControl != null) {
                extra["Cache-Control"] = cacheControl
            }
            when (rangeResult) {
                is ByteRangeResult.Partial -> {
                    val length = rangeResult.end - rangeResult.start + 1L
                    extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$totalLen"
                    extra["Content-Length"] = length.toString()
                    if (!headOnly && length > 0L) {
                        openRaf.seek(rangeResult.start)
                    }
                    writeHeaders(output, 206, "Partial Content", mimeType, extra)
                    if (!headOnly && length > 0L) {
                        streamRandomAccessChunked(openRaf, length, output)
                    }
                    output.flush()
                }
                ByteRangeResult.Full -> {
                    extra["Content-Length"] = totalLen.toString()
                    writeHeaders(output, 200, "OK", mimeType, extra)
                    if (!headOnly && totalLen > 0L) {
                        streamRandomAccessChunked(openRaf, totalLen, output)
                    }
                    output.flush()
                }
                ByteRangeResult.Unsatisfiable -> Unit
            }
        }
    }

    private fun serveDatasetZip(
        instrument: String,
        downloadFilename: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean
    ) {
        val tmpZip = dataStore.createTempZipFile(instrument)
        try {
            dataStore.writeDatasetZipToFile(instrument, tmpZip)
            serveFileWithRange(
                file = tmpZip,
                mimeType = "application/zip",
                headers = headers,
                output = output,
                headOnly = headOnly,
                extraResponseHeaders = mapOf(
                    "Content-Disposition" to "attachment; filename=\"$downloadFilename\""
                )
            )
        } finally {
            try {
                if (tmpZip.exists()) tmpZip.delete()
            } catch (_: Exception) {
            }
        }
    }

    private fun serveStaticAssetStreamWithRange(
        assetPath: String,
        assetStream: StaticAssetStream,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null
    ) {
        val knownLen = assetStream.totalLength ?: staticAssetLengthCache[assetPath]
        if (knownLen == null) {
            val first = assetStream.openStreamAt(0L)
            if (first == null) {
                writeJson(output, 404, JSONObject().put("error", "Asset not found"), headOnly)
                return
            }
            serveInputStreamAssetWithRange(
                assetPath = assetPath,
                firstStream = first,
                reopenStream = { assetStream.openStreamAt(0L) },
                mimeType = mimeType,
                headers = headers,
                output = output,
                headOnly = headOnly,
                cacheControl = cacheControl
            )
            return
        }
        staticAssetLengthCache.putIfAbsent(assetPath, knownLen)

        val rangeResult = parseByteRange(headers["range"], knownLen)
        if (rangeResult is ByteRangeResult.Unsatisfiable) {
            writeRangeNotSatisfiable(output, knownLen)
            return
        }

        val extra = LinkedHashMap<String, String>()
        extra["Accept-Ranges"] = "bytes"
        if (cacheControl != null) {
            extra["Cache-Control"] = cacheControl
        }

        val statusCode: Int
        val statusText: String
        val start: Long
        val length: Long
        when (rangeResult) {
            is ByteRangeResult.Partial -> {
                statusCode = 206
                statusText = "Partial Content"
                start = rangeResult.start
                length = rangeResult.end - rangeResult.start + 1L
                extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$knownLen"
                extra["Content-Length"] = length.toString()
            }
            ByteRangeResult.Full -> {
                statusCode = 200
                statusText = "OK"
                start = 0L
                length = knownLen
                extra["Content-Length"] = knownLen.toString()
            }
            ByteRangeResult.Unsatisfiable -> return
        }

        if (headOnly || length <= 0L) {
            writeHeaders(output, statusCode, statusText, mimeType, extra)
            output.flush()
            return
        }

        val stream = assetStream.openStreamAt(start)
        if (stream == null) {
            writeJson(output, 404, JSONObject().put("error", "Asset stream unavailable"), headOnly)
            return
        }
        stream.use { input ->
            writeHeaders(output, statusCode, statusText, mimeType, extra)
            copyStreamChunked(input, length, output)
            output.flush()
        }
    }

    private fun serveInputStreamAssetWithRange(
        assetPath: String? = null,
        firstStream: InputStream,
        reopenStream: () -> InputStream?,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null
    ) {
        if (firstStream.javaClass == FileInputStream::class.java) {
            val fisStream = firstStream as FileInputStream
            val channelSize = try {
                fisStream.channel.size()
            } catch (_: Exception) {
                -1L
            }
            if (channelSize >= 0L) {
                if (assetPath != null) {
                    staticAssetLengthCache[assetPath] = channelSize
                }
                fisStream.use { fis ->
                    val rangeResult = parseByteRange(headers["range"], channelSize)
                    if (rangeResult is ByteRangeResult.Unsatisfiable) {
                        writeRangeNotSatisfiable(output, channelSize)
                        return
                    }
                    val extra = LinkedHashMap<String, String>()
                    extra["Accept-Ranges"] = "bytes"
                    if (cacheControl != null) {
                        extra["Cache-Control"] = cacheControl
                    }
                    when (rangeResult) {
                        is ByteRangeResult.Partial -> {
                            val length = rangeResult.end - rangeResult.start + 1L
                            extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$channelSize"
                            extra["Content-Length"] = length.toString()
                            if (!headOnly && length > 0L) {
                                fis.channel.position(rangeResult.start)
                            }
                            writeHeaders(output, 206, "Partial Content", mimeType, extra)
                            if (!headOnly && length > 0L) {
                                copyStreamChunked(fis, length, output)
                            }
                            output.flush()
                        }
                        ByteRangeResult.Full -> {
                            extra["Content-Length"] = channelSize.toString()
                            writeHeaders(output, 200, "OK", mimeType, extra)
                            if (!headOnly && channelSize > 0L) {
                                copyStreamChunked(fis, channelSize, output)
                            }
                            output.flush()
                        }
                        ByteRangeResult.Unsatisfiable -> Unit
                    }
                }
                return
            }
        }

        // Fast path: if this immutable bundled asset's exact length is already cached, stream directly in one open.
        val cachedLen = assetPath?.let { staticAssetLengthCache[it] }
        if (cachedLen != null) {
            firstStream.use { input ->
                val rangeResult = parseByteRange(headers["range"], cachedLen)
                if (rangeResult is ByteRangeResult.Unsatisfiable) {
                    writeRangeNotSatisfiable(output, cachedLen)
                    return
                }
                val extra = LinkedHashMap<String, String>()
                extra["Accept-Ranges"] = "bytes"
                if (cacheControl != null) {
                    extra["Cache-Control"] = cacheControl
                }
                val statusCode: Int
                val statusText: String
                val start: Long
                val length: Long
                when (rangeResult) {
                    is ByteRangeResult.Partial -> {
                        statusCode = 206
                        statusText = "Partial Content"
                        start = rangeResult.start
                        length = rangeResult.end - rangeResult.start + 1L
                        extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$cachedLen"
                        extra["Content-Length"] = length.toString()
                    }
                    ByteRangeResult.Full -> {
                        statusCode = 200
                        statusText = "OK"
                        start = 0L
                        length = cachedLen
                        extra["Content-Length"] = cachedLen.toString()
                    }
                    ByteRangeResult.Unsatisfiable -> return
                }
                if (headOnly || length <= 0L) {
                    writeHeaders(output, statusCode, statusText, mimeType, extra)
                    output.flush()
                    return
                }
                if (start > 0L && !skipExact(input, start)) {
                    writeRangeNotSatisfiable(output, cachedLen)
                    return
                }
                writeHeaders(output, statusCode, statusText, mimeType, extra)
                copyStreamChunked(input, length, output)
                output.flush()
            }
            return
        }

        // Generic InputStream (e.g., compressed APK AssetInputStream):
        // Single 64 KB buffer measures exact length (and serves <= 64 KB assets — including exact 65,536-byte files — in one open).
        val probeBuf = ByteArray(STREAM_CHUNK_BYTES)
        var bufferedLen = 0
        var eof = false
        var totalLen = 0L
        firstStream.use { input ->
            while (bufferedLen < probeBuf.size) {
                val n = input.read(probeBuf, bufferedLen, probeBuf.size - bufferedLen)
                if (n <= 0) {
                    eof = true
                    break
                }
                bufferedLen += n
                totalLen += n.toLong()
            }
            if (!eof) {
                val extraByte = input.read()
                if (extraByte == -1) {
                    eof = true
                } else {
                    totalLen += 1L
                    while (true) {
                        val n = input.read(probeBuf)
                        if (n <= 0) break
                        totalLen += n.toLong()
                    }
                }
            }
        }

        if (assetPath != null) {
            staticAssetLengthCache[assetPath] = totalLen
        }

        if (eof) {
            serveBytesSliceWithRange(probeBuf, bufferedLen, mimeType, headers, output, headOnly, cacheControl)
            return
        }

        val rangeResult = parseByteRange(headers["range"], totalLen)
        if (rangeResult is ByteRangeResult.Unsatisfiable) {
            writeRangeNotSatisfiable(output, totalLen)
            return
        }

        val extra = LinkedHashMap<String, String>()
        extra["Accept-Ranges"] = "bytes"
        if (cacheControl != null) {
            extra["Cache-Control"] = cacheControl
        }

        val statusCode: Int
        val statusText: String
        val start: Long
        val length: Long
        when (rangeResult) {
            is ByteRangeResult.Partial -> {
                statusCode = 206
                statusText = "Partial Content"
                start = rangeResult.start
                length = rangeResult.end - rangeResult.start + 1L
                extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$totalLen"
                extra["Content-Length"] = length.toString()
            }
            ByteRangeResult.Full -> {
                statusCode = 200
                statusText = "OK"
                start = 0L
                length = totalLen
                extra["Content-Length"] = totalLen.toString()
            }
            ByteRangeResult.Unsatisfiable -> return
        }

        if (headOnly || length <= 0L) {
            writeHeaders(output, statusCode, statusText, mimeType, extra)
            output.flush()
            return
        }

        val fresh = reopenStream()
        if (fresh == null) {
            writeJson(output, 404, JSONObject().put("error", "Asset stream unavailable"), headOnly)
            return
        }
        fresh.use { input ->
            if (start > 0L && !skipExact(input, start)) {
                writeRangeNotSatisfiable(output, totalLen)
                return
            }
            writeHeaders(output, statusCode, statusText, mimeType, extra)
            copyStreamChunked(input, length, output)
            output.flush()
        }
    }

    private fun serveBytesSliceWithRange(
        bytes: ByteArray,
        totalLenInt: Int,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null
    ) {
        val totalLen = totalLenInt.toLong()
        val rangeResult = parseByteRange(headers["range"], totalLen)
        if (rangeResult is ByteRangeResult.Unsatisfiable) {
            writeRangeNotSatisfiable(output, totalLen)
            return
        }
        val extra = LinkedHashMap<String, String>()
        extra["Accept-Ranges"] = "bytes"
        if (cacheControl != null) {
            extra["Cache-Control"] = cacheControl
        }
        when (rangeResult) {
            is ByteRangeResult.Partial -> {
                val startInt = rangeResult.start.toInt()
                val lengthInt = (rangeResult.end - rangeResult.start + 1L).toInt()
                extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$totalLen"
                extra["Content-Length"] = lengthInt.toString()
                writeHeaders(output, 206, "Partial Content", mimeType, extra)
                if (!headOnly && lengthInt > 0) {
                    output.write(bytes, startInt, lengthInt)
                }
                output.flush()
            }
            ByteRangeResult.Full -> {
                extra["Content-Length"] = totalLenInt.toString()
                writeHeaders(output, 200, "OK", mimeType, extra)
                if (!headOnly && totalLenInt > 0) {
                    output.write(bytes, 0, totalLenInt)
                }
                output.flush()
            }
            ByteRangeResult.Unsatisfiable -> Unit
        }
    }

    private fun streamRandomAccessChunked(raf: RandomAccessFile, bytesToSend: Long, output: BufferedOutputStream) {
        val buf = ByteArray(STREAM_CHUNK_BYTES)
        var remaining = bytesToSend
        while (remaining > 0L) {
            val toRead = min(buf.size.toLong(), remaining).toInt()
            val read = raf.read(buf, 0, toRead)
            if (read <= 0) break
            output.write(buf, 0, read)
            remaining -= read.toLong()
        }
    }

    private fun copyStreamChunked(input: InputStream, bytesToSend: Long, output: BufferedOutputStream) {
        val buf = ByteArray(STREAM_CHUNK_BYTES)
        var remaining = bytesToSend
        while (remaining > 0L) {
            val toRead = min(buf.size.toLong(), remaining).toInt()
            val read = input.read(buf, 0, toRead)
            if (read <= 0) break
            output.write(buf, 0, read)
            remaining -= read.toLong()
        }
    }

    private sealed class ByteRangeResult {
        object Full : ByteRangeResult()
        data class Partial(val start: Long, val end: Long) : ByteRangeResult()
        object Unsatisfiable : ByteRangeResult()
    }

    private fun parseAsciiNonNegativeLong(raw: String): Long? {
        if (raw.isEmpty() || !raw.all { it in '0'..'9' }) return null
        return raw.toLongOrNull()
    }

    private fun parseByteRange(rangeHeader: String?, totalLen: Long): ByteRangeResult {
        if (rangeHeader == null) return ByteRangeResult.Full
        val trimmed = rangeHeader.trim()
        if (!trimmed.lowercase(Locale.ROOT).startsWith("bytes=")) return ByteRangeResult.Full
        val rawSpecs = trimmed.substring(6).trim()
        // Serve full 200 OK on multi-range requests (RFC 9110 §14.2) instead of silently truncating to the first span.
        if (rawSpecs.contains(',')) return ByteRangeResult.Full
        if (totalLen <= 0L) return ByteRangeResult.Unsatisfiable

        val dash = rawSpecs.indexOf('-')
        if (dash < 0) return ByteRangeResult.Unsatisfiable

        val startStr = rawSpecs.substring(0, dash).trim()
        val endStr = rawSpecs.substring(dash + 1).trim()
        if (startStr.isEmpty() && endStr.isEmpty()) return ByteRangeResult.Unsatisfiable

        if (startStr.isEmpty()) {
            val suffix = parseAsciiNonNegativeLong(endStr) ?: return ByteRangeResult.Unsatisfiable
            if (suffix <= 0L) return ByteRangeResult.Unsatisfiable
            val start = maxOf(0L, totalLen - suffix)
            return ByteRangeResult.Partial(start, totalLen - 1L)
        }

        val start = parseAsciiNonNegativeLong(startStr) ?: return ByteRangeResult.Unsatisfiable
        if (start < 0L || start >= totalLen) return ByteRangeResult.Unsatisfiable
        val end = if (endStr.isEmpty()) {
            totalLen - 1L
        } else {
            val parsedEnd = parseAsciiNonNegativeLong(endStr) ?: return ByteRangeResult.Unsatisfiable
            min(parsedEnd, totalLen - 1L)
        }
        if (end < start) return ByteRangeResult.Unsatisfiable
        return ByteRangeResult.Partial(start, end)
    }

    private fun writeRangeNotSatisfiable(output: BufferedOutputStream, totalLen: Long) {
        writeHeaders(
            output,
            416,
            "Range Not Satisfiable",
            "text/plain; charset=utf-8",
            mapOf(
                "Accept-Ranges" to "bytes",
                "Content-Range" to "bytes */$totalLen",
                "Content-Length" to "0"
            )
        )
        output.flush()
    }

    private fun cacheControlForStaticPath(normalizedPath: String): String? {
        return if (
            normalizedPath.startsWith("audio_backing/") ||
            normalizedPath.startsWith("assets/soundfonts/") ||
            normalizedPath.startsWith("js/vendor/")
        ) {
            IMMUTABLE_CACHE_CONTROL
        } else {
            null
        }
    }

    private fun writeJson(
        output: BufferedOutputStream,
        status: Int,
        json: JSONObject,
        headOnly: Boolean = false,
        extraHeaders: Map<String, String> = emptyMap()
    ) {
        val bytes = json.toString().toByteArray(Charsets.UTF_8)
        val reason = when (status) {
            200 -> "OK"
            400 -> "Bad Request"
            403 -> "Forbidden"
            404 -> "Not Found"
            405 -> "Method Not Allowed"
            411 -> "Length Required"
            413 -> "Payload Too Large"
            414 -> "URI Too Long"
            431 -> "Request Header Fields Too Large"
            501 -> "Not Implemented"
            503 -> "Service Unavailable"
            else -> "Error"
        }
        val headersOut = LinkedHashMap<String, String>(extraHeaders.size + 1)
        headersOut.putAll(extraHeaders)
        headersOut["Content-Length"] = bytes.size.toString()
        writeResponse(
            output,
            status,
            reason,
            "application/json; charset=utf-8",
            if (headOnly) ByteArray(0) else bytes,
            extraHeaders = headersOut
        )
    }

    private fun writeHeaders(
        output: BufferedOutputStream,
        statusCode: Int,
        statusText: String,
        contentType: String,
        extraHeaders: Map<String, String> = emptyMap()
    ) {
        val sb = StringBuilder()
        sb.append("HTTP/1.1 ").append(statusCode).append(' ').append(statusText).append("\r\n")
        sb.append("Content-Type: ").append(contentType).append("\r\n")
        val allowedOrigin = currentAllowedOrigin.get()
        if (allowedOrigin != null) {
            sb.append("Access-Control-Allow-Origin: ").append(allowedOrigin).append("\r\n")
        }
        sb.append("Vary: Origin\r\n")
        sb.append("Access-Control-Allow-Methods: GET, HEAD, POST, OPTIONS\r\n")
        sb.append("Access-Control-Allow-Headers: Content-Type, Range\r\n")
        sb.append("Access-Control-Expose-Headers: Accept-Ranges, Content-Range, Content-Length\r\n")
        if (!extraHeaders.containsKey("Cache-Control")) {
            sb.append("Cache-Control: no-cache, no-store, must-revalidate\r\n")
        }
        sb.append("Connection: close\r\n")
        for ((k, v) in extraHeaders) {
            sb.append(k).append(": ").append(v).append("\r\n")
        }
        sb.append("\r\n")
        output.write(sb.toString().toByteArray(Charsets.US_ASCII))
    }

    private fun writeResponse(
        output: BufferedOutputStream,
        statusCode: Int,
        statusText: String,
        contentType: String,
        body: ByteArray,
        extraHeaders: Map<String, String> = emptyMap()
    ) {
        val headersOut = if (extraHeaders.containsKey("Content-Length")) {
            extraHeaders
        } else {
            LinkedHashMap(extraHeaders).apply { put("Content-Length", body.size.toString()) }
        }
        writeHeaders(output, statusCode, statusText, contentType, headersOut)
        if (body.isNotEmpty()) {
            output.write(body)
        }
        output.flush()
    }

    private fun hasPathTraversal(rawPath: String): Boolean {
        if (rawPath.contains('\u0000') || rawPath.contains('\\')) return true
        return rawPath.split('/').any { it == ".." || it == "." }
    }

    private fun normalizeAssetPath(rawPath: String): String? {
        if (hasPathTraversal(rawPath)) return null
        val trimmed = rawPath.trimStart('/')
        val resolved = if (trimmed.isEmpty()) "index.html" else trimmed
        if (hasPathTraversal(resolved)) return null
        return resolved
    }

    private fun percentDecodePath(raw: String): String? {
        if (!raw.contains('%')) return raw
        val out = ByteArrayOutputStream(raw.length)
        var i = 0
        val len = raw.length
        while (i < len) {
            val ch = raw[i]
            if (ch == '%') {
                if (i + 2 >= len) return null
                val hi = hexDigitValue(raw[i + 1])
                val lo = hexDigitValue(raw[i + 2])
                if (hi < 0 || lo < 0) return null
                out.write((hi shl 4) or lo)
                i += 3
            } else {
                val start = i
                while (i < len && raw[i] != '%') i++
                out.write(raw.substring(start, i).toByteArray(Charsets.UTF_8))
            }
        }
        return String(out.toByteArray(), Charsets.UTF_8)
    }

    private fun hexDigitValue(c: Char): Int = when (c) {
        in '0'..'9' -> c - '0'
        in 'a'..'f' -> c - 'a' + 10
        in 'A'..'F' -> c - 'A' + 10
        else -> -1
    }

    private class LineTooLongException : Exception()

    private sealed class ChunkedReadResult {
        class Ok(val bytes: ByteArray) : ChunkedReadResult()
        object TooLarge : ChunkedReadResult()
        class Invalid(val reason: String) : ChunkedReadResult()
    }

    private fun readPostBody(
        input: InputStream,
        output: BufferedOutputStream,
        headers: Map<String, String>,
        conflictingContentLength: Boolean
    ): ByteArray? {
        if (conflictingContentLength) {
            writeJson(output, 400, JSONObject().put("error", "Conflicting Content-Length headers"))
            return null
        }

        val expectHeader = headers["expect"]?.trim()?.lowercase(Locale.ROOT)
        val hasTransferEncoding = headers.containsKey("transfer-encoding")
        val transferEncoding = headers["transfer-encoding"]?.trim()?.lowercase(Locale.ROOT)

        if (hasTransferEncoding) {
            if (headers.containsKey("content-length")) {
                writeJson(output, 400, JSONObject().put("error", "Conflicting Transfer-Encoding and Content-Length headers"))
                return null
            }
            val teTokens = transferEncoding.orEmpty().split(',').map { it.trim() }.filter { it.isNotEmpty() }
            if (teTokens.isEmpty()) {
                writeJson(output, 400, JSONObject().put("error", "Empty Transfer-Encoding header"))
                return null
            }
            if (teTokens.size != 1 || teTokens[0] != "chunked") {
                if (teTokens.all { it == "chunked" }) {
                    writeJson(output, 400, JSONObject().put("error", "Duplicate chunked Transfer-Encoding"))
                } else {
                    writeJson(output, 501, JSONObject().put("error", "Unsupported Transfer-Encoding"))
                }
                return null
            }
            if (expectHeader == "100-continue") {
                output.write("HTTP/1.1 100 Continue\r\n\r\n".toByteArray(Charsets.US_ASCII))
                output.flush()
            }
            return when (val chunked = readChunkedBody(input, MAX_BODY_BYTES)) {
                is ChunkedReadResult.Ok -> chunked.bytes
                ChunkedReadResult.TooLarge -> {
                    writeJson(output, 413, JSONObject().put("error", "Payload too large"))
                    null
                }
                is ChunkedReadResult.Invalid -> {
                    writeJson(output, 400, JSONObject().put("error", chunked.reason))
                    null
                }
            }
        }

        val rawContentLength = headers["content-length"]?.trim()
        val contentLength: Long = if (rawContentLength == null) {
            0L
        } else {
            val parsed = parseAsciiNonNegativeLong(rawContentLength)
            if (parsed == null || parsed < 0L) {
                writeJson(output, 400, JSONObject().put("error", "Invalid Content-Length"))
                return null
            }
            if (parsed > MAX_BODY_BYTES.toLong()) {
                writeJson(output, 413, JSONObject().put("error", "Payload too large"))
                return null
            }
            parsed
        }

        if (expectHeader == "100-continue") {
            output.write("HTTP/1.1 100 Continue\r\n\r\n".toByteArray(Charsets.US_ASCII))
            output.flush()
        }

        if (contentLength == 0L) return ByteArray(0)

        val expectedLen = contentLength.toInt()
        val body = readExactBytes(input, expectedLen)
        if (body.size < expectedLen) {
            writeJson(output, 400, JSONObject().put("error", "Truncated request body"))
            return null
        }
        return body
    }

    private fun readChunkedBody(input: InputStream, maxBytes: Int): ChunkedReadResult {
        val baos = ByteArrayOutputStream()
        var total = 0L
        while (true) {
            val sizeLine = try {
                readLine(input, MAX_HEADER_LINE_BYTES)
            } catch (_: LineTooLongException) {
                return ChunkedReadResult.Invalid("Chunk size line too long")
            } ?: return ChunkedReadResult.Invalid("Unexpected EOF in chunked body")

            val hexPart = sizeLine.substringBefore(';').trim()
            if (hexPart.isEmpty()) return ChunkedReadResult.Invalid("Missing chunk size")
            if (!hexPart.all { hexDigitValue(it) >= 0 }) {
                return ChunkedReadResult.Invalid("Invalid chunk size")
            }
            val chunkSize = hexPart.toLongOrNull(16)
                ?: return ChunkedReadResult.Invalid("Invalid chunk size")
            if (chunkSize < 0L) return ChunkedReadResult.Invalid("Negative chunk size")
            if (chunkSize == 0L) {
                var trailerCount = 0
                while (true) {
                    val trailer = try {
                        readLine(input, MAX_HEADER_LINE_BYTES)
                    } catch (_: LineTooLongException) {
                        return ChunkedReadResult.Invalid("Chunk trailer line too long")
                    } ?: return ChunkedReadResult.Invalid("Unexpected EOF in chunk trailers")
                    if (trailer.isEmpty()) break
                    trailerCount++
                    if (trailerCount > MAX_HEADER_COUNT) {
                        return ChunkedReadResult.Invalid("Too many trailer headers")
                    }
                }
                return ChunkedReadResult.Ok(baos.toByteArray())
            }
            if (chunkSize > maxBytes.toLong() || total + chunkSize > maxBytes.toLong()) {
                return ChunkedReadResult.TooLarge
            }
            val chunkBytes = readExactBytes(input, chunkSize.toInt())
            if (chunkBytes.size < chunkSize.toInt()) {
                return ChunkedReadResult.Invalid("Truncated chunk data")
            }
            baos.write(chunkBytes)
            total += chunkSize
            val crlf = try {
                readLine(input, 2)
            } catch (_: LineTooLongException) {
                return ChunkedReadResult.Invalid("Invalid chunk terminator")
            } ?: return ChunkedReadResult.Invalid("Missing chunk terminator")
            if (crlf.isNotEmpty()) {
                return ChunkedReadResult.Invalid("Invalid chunk terminator")
            }
        }
    }

    private fun readLine(input: InputStream, maxLineBytes: Int = MAX_HEADER_LINE_BYTES): String? {
        val baos = ByteArrayOutputStream()
        var prev = -1
        while (true) {
            val b = input.read()
            if (b == -1) {
                if (baos.size() == 0) return null
                if (baos.size() > maxLineBytes) throw LineTooLongException()
                return baos.toString(Charsets.UTF_8.name())
            }
            if (b == '\n'.code) {
                val bytes = baos.toByteArray()
                val len = if (prev == '\r'.code && bytes.isNotEmpty()) bytes.size - 1 else bytes.size
                if (len > maxLineBytes) throw LineTooLongException()
                return String(bytes, 0, len, Charsets.UTF_8)
            }
            if (baos.size() > maxLineBytes) {
                throw LineTooLongException()
            }
            baos.write(b)
            prev = b
        }
    }

    private fun readExactBytes(input: InputStream, length: Int): ByteArray {
        if (length <= 0) return ByteArray(0)
        val out = ByteArray(length)
        var offset = 0
        while (offset < length) {
            val read = input.read(out, offset, min(8192, length - offset))
            if (read <= 0) break
            offset += read
        }
        return if (offset == length) out else out.copyOf(offset)
    }

    private fun parseQueryParams(rawQuery: String): Map<String, String> {
        if (rawQuery.isEmpty()) return emptyMap()
        val out = HashMap<String, String>()
        for (pair in rawQuery.split('&')) {
            if (pair.isEmpty()) continue
            val idx = pair.indexOf('=')
            val k = if (idx >= 0) pair.substring(0, idx) else pair
            val v = if (idx >= 0) pair.substring(idx + 1) else ""
            try {
                out.putIfAbsent(URLDecoder.decode(k, "UTF-8"), URLDecoder.decode(v, "UTF-8"))
            } catch (_: Exception) {
                out.putIfAbsent(k, v)
            }
        }
        return out
    }

    companion object {
        private const val MAX_BODY_BYTES = 50 * 1024 * 1024 // 50 MB
        private const val MAX_REQUEST_LINE_BYTES = 8 * 1024
        private const val MAX_HEADER_LINE_BYTES = 8 * 1024
        private const val MAX_HEADER_COUNT = 100
        private const val BIND_RETRY_ATTEMPTS = 10
        private const val BIND_RETRY_DELAY_MS = 50L
        private const val MAX_WORKER_THREADS = 32
        private const val MAX_QUEUED_CONNECTIONS = 128
        private const val WORKER_KEEP_ALIVE_SEC = 30L
        const val STREAM_CHUNK_BYTES = 64 * 1024 // 64 KB chunked streaming
        const val IMMUTABLE_CACHE_CONTROL = "public, max-age=86400"
        private val VALID_INSTRUMENTS = setOf("piano", "ukulele", "guitar", "vocal")
        private val OOM_503_RESPONSE: ByteArray = (
            "HTTP/1.1 503 Service Unavailable\r\n" +
                "Content-Type: application/json; charset=utf-8\r\n" +
                "Vary: Origin\r\n" +
                "Cache-Control: no-cache, no-store, must-revalidate\r\n" +
                "Connection: close\r\n" +
                "Content-Length: 38\r\n\r\n" +
                "{\"error\":\"Insufficient server memory\"}"
            ).toByteArray(Charsets.US_ASCII)

        internal fun skipExact(stream: InputStream, bytesToSkip: Long): Boolean {
            var remaining = bytesToSkip
            var discard: ByteArray? = null
            while (remaining > 0L) {
                val skipped = stream.skip(remaining)
                if (skipped > 0L) {
                    remaining -= skipped
                    continue
                }
                val buf = discard ?: ByteArray(min(STREAM_CHUNK_BYTES.toLong(), remaining).toInt()).also {
                    discard = it
                }
                val toRead = min(buf.size.toLong(), remaining).toInt()
                val read = stream.read(buf, 0, toRead)
                if (read <= 0) return false
                remaining -= read.toLong()
            }
            return true
        }

        /**
         * Creates an O(1) size reader backed by Android [AssetManager.openFd] for uncompressed
         * bundled APK assets. Returns `null` when an asset is compressed, has unknown length, or
         * is absent so callers can fall back cleanly.
         */
        fun assetManagerSizeReader(
            assetManager: AssetManager,
            assetRoot: String = "www"
        ): (String) -> Long? = { relPath ->
            val normalizedRoot = assetRoot.trimEnd('/')
            val normalizedRelPath = relPath.trimStart('/')
            if (normalizedRelPath.isEmpty()) {
                null
            } else {
                val fullPath = if (normalizedRoot.isEmpty()) {
                    normalizedRelPath
                } else {
                    "$normalizedRoot/$normalizedRelPath"
                }
                try {
                    assetManager.openFd(fullPath).use { afd ->
                        val len = afd.length
                        if (len >= 0L) len else null
                    }
                } catch (_: IOException) {
                    null
                }
            }
        }

        /**
         * Creates a streaming opener backed by Android [AssetManager]: uses zero-copy
         * [AssetManager.openFd] for uncompressed `noCompress` media assets (`.m4a`, `.sf3`, `.wasm`,
         * etc.), falling back to streamed [AssetManager.open] + [skipExact] for compressed assets
         * or descriptors with unknown length (`afd.length < 0`).
         */
        fun assetManagerStreamOpener(
            assetManager: AssetManager,
            rootPrefix: String = "www"
        ): (String) -> StaticAssetStream? {
            val uncompressedLengths = ConcurrentHashMap<String, Long>()
            val knownCompressedAssets = ConcurrentHashMap.newKeySet<String>()
            return { relPath ->
                val normalizedRoot = rootPrefix.trimEnd('/')
                val normalizedRelPath = relPath.trimStart('/')
                val fullPath = if (normalizedRoot.isEmpty()) {
                    normalizedRelPath
                } else {
                    "$normalizedRoot/$normalizedRelPath"
                }

                val cachedAfdLen = uncompressedLengths[fullPath]
                if (cachedAfdLen != null) {
                    openUncompressedAssetStream(assetManager, fullPath, cachedAfdLen)
                } else if (knownCompressedAssets.contains(fullPath)) {
                    openCompressedAssetStream(assetManager, fullPath, initialProbe = null)
                } else {
                    val afdLen = try {
                        assetManager.openFd(fullPath).use { afd -> afd.length }
                    } catch (_: Exception) {
                        -1L
                    }
                    if (afdLen >= 0L) {
                        uncompressedLengths[fullPath] = afdLen
                        openUncompressedAssetStream(assetManager, fullPath, afdLen)
                    } else {
                        val probe = try {
                            assetManager.open(fullPath)
                        } catch (_: Exception) {
                            null
                        }
                        if (probe == null) {
                            null
                        } else {
                            knownCompressedAssets.add(fullPath)
                            openCompressedAssetStream(assetManager, fullPath, initialProbe = probe)
                        }
                    }
                }
            }
        }

        private fun openUncompressedAssetStream(
            assetManager: AssetManager,
            fullPath: String,
            afdLen: Long
        ): StaticAssetStream = StaticAssetStream(totalLength = afdLen) { offset ->
            var fd: android.content.res.AssetFileDescriptor? = null
            var stream: InputStream? = null
            try {
                fd = assetManager.openFd(fullPath)
                stream = fd.createInputStream()
                fd = null // Ownership transferred to AutoCloseInputStream
                if (offset > 0L && !skipExact(stream, offset)) {
                    stream.close()
                    null
                } else {
                    stream
                }
            } catch (_: Exception) {
                try {
                    stream?.close()
                } catch (_: Exception) {
                }
                try {
                    fd?.close()
                } catch (_: Exception) {
                }
                null
            }
        }

        private fun openCompressedAssetStream(
            assetManager: AssetManager,
            fullPath: String,
            initialProbe: InputStream?
        ): StaticAssetStream {
            val probeRef = if (initialProbe != null) AtomicReference<InputStream?>(initialProbe) else null
            return StaticAssetStream(totalLength = null) { offset ->
                var stream: InputStream? = null
                try {
                    stream = if (offset == 0L && probeRef != null) {
                        probeRef.getAndSet(null) ?: assetManager.open(fullPath)
                    } else {
                        probeRef?.getAndSet(null)?.let { stale ->
                            try {
                                stale.close()
                            } catch (_: Exception) {
                            }
                        }
                        assetManager.open(fullPath)
                    }
                    if (offset > 0L && !skipExact(stream, offset)) {
                        stream.close()
                        null
                    } else {
                        stream
                    }
                } catch (_: Exception) {
                    try {
                        stream?.close()
                    } catch (_: Exception) {
                    }
                    null
                }
            }
        }

        fun guessMimeType(path: String): String {
            val lower = path.lowercase(Locale.ROOT)
            return when {
                lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html; charset=utf-8"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript; charset=utf-8"
                lower.endsWith(".css") -> "text/css; charset=utf-8"
                lower.endsWith(".json") || lower.endsWith(".map") -> "application/json; charset=utf-8"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".mid") || lower.endsWith(".midi") -> "audio/midi"
                lower.endsWith(".musicxml") || lower.endsWith(".xml") -> "application/xml; charset=utf-8"
                lower.endsWith(".wav") -> "audio/wav"
                lower.endsWith(".m4a") -> "audio/mp4"
                lower.endsWith(".mp3") -> "audio/mpeg"
                lower.endsWith(".opus") || lower.endsWith(".ogg") -> "audio/ogg"
                lower.endsWith(".webm") -> "audio/webm"
                lower.endsWith(".aac") -> "audio/aac"
                lower.endsWith(".sf3") || lower.endsWith(".sf2") -> "application/octet-stream"
                lower.endsWith(".wasm") -> "application/wasm"
                lower.endsWith(".woff2") -> "font/woff2"
                lower.endsWith(".md") -> "text/markdown; charset=utf-8"
                lower.endsWith(".txt") -> "text/plain; charset=utf-8"
                else -> "application/octet-stream"
            }
        }
    }
}
