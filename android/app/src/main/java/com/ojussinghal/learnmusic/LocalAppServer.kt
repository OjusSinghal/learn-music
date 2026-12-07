package com.ojussinghal.learnmusic

import android.content.res.AssetManager
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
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
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var workerPool: ExecutorService? = null

    @Volatile
    var port: Int = 0
        private set

    val baseUrl: String
        get() = "http://127.0.0.1:$port"

    fun start(): Int {
        if (running.get()) return port
        val loopback = InetAddress.getByName("127.0.0.1")
        val socket = try {
            ServerSocket(preferredPort, 128, loopback)
        } catch (_: Exception) {
            ServerSocket(0, 128, loopback)
        }
        serverSocket = socket
        port = socket.localPort
        running.set(true)
        workerPool = Executors.newCachedThreadPool()

        acceptThread = Thread({
            while (running.get()) {
                try {
                    val client = socket.accept()
                    workerPool?.execute { handleClient(client) }
                } catch (_: Exception) {
                    if (!running.get()) break
                }
            }
        }, "LearnMusicHttpAccept").apply {
            isDaemon = true
            start()
        }
        return port
    }

    fun stop() {
        running.set(false)
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        serverSocket = null
        workerPool?.shutdownNow()
        workerPool = null
        acceptThread?.interrupt()
        acceptThread = null
    }

    private fun handleClient(socket: Socket) {
        socket.use { client ->
            try {
                client.soTimeout = 15_000
                val input = BufferedInputStream(client.getInputStream())
                val output = BufferedOutputStream(client.getOutputStream())

                val requestLine = readLine(input) ?: return
                val parts = requestLine.trim().split(" ")
                if (parts.size < 2) return
                val method = parts[0].uppercase()
                val rawTarget = parts[1]

                val headers = HashMap<String, String>()
                while (true) {
                    val line = readLine(input) ?: break
                    if (line.isEmpty()) break
                    val sep = line.indexOf(':')
                    if (sep > 0) {
                        headers[line.substring(0, sep).trim().lowercase()] =
                            line.substring(sep + 1).trim()
                    }
                }

                val pathOnly = rawTarget.substringBefore('?')
                val rawQuery = rawTarget.substringAfter('?', "")
                val decodedPath = try {
                    URLDecoder.decode(pathOnly, "UTF-8")
                } catch (_: Exception) {
                    pathOnly
                }
                val queryParams = parseQueryParams(rawQuery)

                if (method == "OPTIONS") {
                    writeResponse(output, 200, "OK", "text/plain; charset=utf-8", ByteArray(0))
                    return
                }

                when (method) {
                    "GET", "HEAD" -> handleGet(decodedPath, queryParams, headers, output, headOnly = method == "HEAD")
                    "POST" -> {
                        val contentLength = headers["content-length"]?.toIntOrNull()?.coerceIn(0, MAX_BODY_BYTES) ?: 0
                        val body = readExactBytes(input, contentLength)
                        handlePost(decodedPath, queryParams, body, output)
                    }
                    else -> writeJson(output, 405, JSONObject().put("error", "Method not allowed"))
                }
            } catch (_: Exception) {
                // Client disconnected or malformed request
            }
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
                val zipBytes = dataStore.buildDatasetZipBytes("piano")
                writeResponse(
                    output,
                    200,
                    "OK",
                    "application/zip",
                    if (headOnly) ByteArray(0) else zipBytes,
                    extraHeaders = mapOf(
                        "Content-Disposition" to "attachment; filename=\"piano_acoustic_dataset.zip\"",
                        "Content-Length" to zipBytes.size.toString()
                    )
                )
                return
            }
            path == "/api/dataset/ukulele/zip" -> {
                val zipBytes = dataStore.buildDatasetZipBytes("ukulele")
                writeResponse(
                    output,
                    200,
                    "OK",
                    "application/zip",
                    if (headOnly) ByteArray(0) else zipBytes,
                    extraHeaders = mapOf(
                        "Content-Disposition" to "attachment; filename=\"ukulele_acoustic_dataset.zip\"",
                        "Content-Length" to zipBytes.size.toString()
                    )
                )
                return
            }
            path == "/api/dataset/guitar/zip" -> {
                val zipBytes = dataStore.buildDatasetZipBytes("guitar")
                writeResponse(
                    output,
                    200,
                    "OK",
                    "application/zip",
                    if (headOnly) ByteArray(0) else zipBytes,
                    extraHeaders = mapOf(
                        "Content-Disposition" to "attachment; filename=\"guitar_acoustic_dataset.zip\"",
                        "Content-Length" to zipBytes.size.toString()
                    )
                )
                return
            }
            path == "/api/dataset/vocal/zip" -> {
                val zipBytes = dataStore.buildDatasetZipBytes("vocal")
                writeResponse(
                    output,
                    200,
                    "OK",
                    "application/zip",
                    if (headOnly) ByteArray(0) else zipBytes,
                    extraHeaders = mapOf(
                        "Content-Disposition" to "attachment; filename=\"vocal_acoustic_dataset.zip\"",
                        "Content-Length" to zipBytes.size.toString()
                    )
                )
                return
            }
            path.startsWith("/audio_dataset/ukulele/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/ukulele/samples/")
                val wav = dataStore.getSampleWavFile("ukulele", fname)
                if (wav != null) {
                    serveFileWithRange(wav, "audio/wav", headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Ukulele sample not found"), headOnly)
                }
                return
            }
            path.startsWith("/audio_dataset/guitar/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/guitar/samples/")
                val wav = dataStore.getSampleWavFile("guitar", fname)
                if (wav != null) {
                    serveFileWithRange(wav, "audio/wav", headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Guitar sample not found"), headOnly)
                }
                return
            }
            path.startsWith("/audio_dataset/vocal/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/vocal/samples/")
                val wav = dataStore.getSampleWavFile("vocal", fname)
                if (wav != null) {
                    serveFileWithRange(wav, "audio/wav", headers, output, headOnly)
                } else {
                    writeJson(output, 404, JSONObject().put("error", "Vocal sample not found"), headOnly)
                }
                return
            }
            path.startsWith("/audio_dataset/samples/") -> {
                val fname = path.removePrefix("/audio_dataset/samples/")
                val wav = dataStore.getSampleWavFile("piano", fname)
                if (wav != null) {
                    serveFileWithRange(wav, "audio/wav", headers, output, headOnly)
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
            path.startsWith("/session_recordings/") -> {
                val rel = path.removePrefix("/session_recordings/").trim('/')
                val segs = rel.split("/")
                if (segs.size == 2 && segs[0] in VALID_INSTRUMENTS) {
                    val wav = dataStore.getSessionRecordingWavFile(segs[0], segs[1])
                    if (wav != null) {
                        val mime = if (segs[1].endsWith(".json")) "application/json; charset=utf-8" else "audio/wav"
                        serveFileWithRange(wav, mime, headers, output, headOnly)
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
                val levelFilter = queryParams["level"] ?: queryParams["levelNumber"]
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
                val levelFilter = queryParams["level"] ?: queryParams["levelNumber"]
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
                if (hasPathTraversal(rel) || rel.contains("..")) {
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
            serveStaticAssetStreamWithRange(explicitStream, mime, headers, output, headOnly, cacheControl)
            return
        }

        val bundledStream = dataStore.openBundledAsset(normalized)
        if (bundledStream != null) {
            serveInputStreamAssetWithRange(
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
                    val b64 = data.optString("audioBase64", "")
                    writeJson(output, 200, dataStore.saveDatasetSample("piano", meta, b64))
                }
                "/api/dataset/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("piano"))
                    } catch (e: IllegalStateException) {
                        writeJson(output, 400, JSONObject().put("success", false).put("error", e.message))
                    }
                }
                "/api/dataset/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("piano"))
                }
                "/api/dataset/ukulele/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = data.optString("audioBase64", "")
                    writeJson(output, 200, dataStore.saveDatasetSample("ukulele", meta, b64))
                }
                "/api/dataset/ukulele/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("ukulele"))
                    } catch (e: IllegalStateException) {
                        writeJson(output, 400, JSONObject().put("success", false).put("error", e.message))
                    }
                }
                "/api/dataset/ukulele/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("ukulele"))
                }
                "/api/dataset/guitar/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = data.optString("audioBase64", "")
                    writeJson(output, 200, dataStore.saveDatasetSample("guitar", meta, b64))
                }
                "/api/dataset/guitar/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("guitar"))
                    } catch (e: IllegalStateException) {
                        writeJson(output, 400, JSONObject().put("success", false).put("error", e.message))
                    }
                }
                "/api/dataset/guitar/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("guitar"))
                }
                "/api/dataset/vocal/sample" -> {
                    val data = JSONObject(body.toString(Charsets.UTF_8))
                    val meta = data.optJSONObject("metadata") ?: JSONObject()
                    val b64 = data.optString("audioBase64", "")
                    writeJson(output, 200, dataStore.saveDatasetSample("vocal", meta, b64))
                }
                "/api/dataset/vocal/recalibrate" -> {
                    try {
                        writeJson(output, 200, dataStore.recalibrate("vocal"))
                    } catch (e: IllegalStateException) {
                        writeJson(output, 400, JSONObject().put("success", false).put("error", e.message))
                    }
                }
                "/api/dataset/vocal/reset" -> {
                    writeJson(output, 200, dataStore.resetDataset("vocal"))
                }
                "/api/sessions/recording/audio" -> {
                    val inst = queryParams["instrument"] ?: "piano"
                    val sid = queryParams["sessionId"] ?: "session"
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
                                .put("error", e.message ?: "Invalid feedback payload")
                        )
                    }
                }
                else -> writeJson(output, 404, JSONObject().put("error", "Unknown endpoint: $path"))
            }
        } catch (e: Exception) {
            writeJson(output, 400, JSONObject().put("error", e.message ?: "Bad request"))
        }
    }

    private fun serveFileWithRange(
        file: File,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null
    ) {
        val totalLen = file.length()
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
                val length = rangeResult.end - rangeResult.start + 1L
                extra["Content-Range"] = "bytes ${rangeResult.start}-${rangeResult.end}/$totalLen"
                extra["Content-Length"] = length.toString()
                writeHeaders(output, 206, "Partial Content", mimeType, extra)
                if (!headOnly && length > 0L) {
                    RandomAccessFile(file, "r").use { raf ->
                        raf.seek(rangeResult.start)
                        streamRandomAccessChunked(raf, length, output)
                    }
                }
                output.flush()
            }
            ByteRangeResult.Full -> {
                extra["Content-Length"] = totalLen.toString()
                writeHeaders(output, 200, "OK", mimeType, extra)
                if (!headOnly && totalLen > 0L) {
                    RandomAccessFile(file, "r").use { raf ->
                        streamRandomAccessChunked(raf, totalLen, output)
                    }
                }
                output.flush()
            }
            ByteRangeResult.Unsatisfiable -> Unit
        }
    }

    private fun serveStaticAssetStreamWithRange(
        assetStream: StaticAssetStream,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null
    ) {
        val knownLen = assetStream.totalLength
        if (knownLen == null) {
            val first = assetStream.openStreamAt(0L)
            if (first == null) {
                writeJson(output, 404, JSONObject().put("error", "Asset not found"), headOnly)
                return
            }
            serveInputStreamAssetWithRange(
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
        firstStream: InputStream,
        reopenStream: () -> InputStream?,
        mimeType: String,
        headers: Map<String, String>,
        output: BufferedOutputStream,
        headOnly: Boolean,
        cacheControl: String? = null
    ) {
        if (firstStream is FileInputStream) {
            val channelSize = try {
                firstStream.channel.size()
            } catch (_: Exception) {
                -1L
            }
            if (channelSize >= 0L) {
                firstStream.use { fis ->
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
                            writeHeaders(output, 206, "Partial Content", mimeType, extra)
                            if (!headOnly && length > 0L) {
                                fis.channel.position(rangeResult.start)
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

        // Generic InputStream (e.g., compressed APK AssetInputStream):
        // Single 64 KB buffer measures exact length (and serves <= 64 KB assets in one open without re-reading).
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
                while (true) {
                    val n = input.read(probeBuf)
                    if (n <= 0) break
                    totalLen += n.toLong()
                }
            }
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

    private fun parseByteRange(rangeHeader: String?, totalLen: Long): ByteRangeResult {
        if (rangeHeader == null) return ByteRangeResult.Full
        val trimmed = rangeHeader.trim()
        if (!trimmed.lowercase().startsWith("bytes=")) return ByteRangeResult.Full
        if (totalLen <= 0L) return ByteRangeResult.Unsatisfiable

        val spec = trimmed.substring(6).substringBefore(',').trim()
        val dash = spec.indexOf('-')
        if (dash < 0) return ByteRangeResult.Unsatisfiable

        val startStr = spec.substring(0, dash).trim()
        val endStr = spec.substring(dash + 1).trim()
        if (startStr.isEmpty() && endStr.isEmpty()) return ByteRangeResult.Unsatisfiable

        if (startStr.isEmpty()) {
            val suffix = endStr.toLongOrNull() ?: return ByteRangeResult.Unsatisfiable
            if (suffix <= 0L) return ByteRangeResult.Unsatisfiable
            val start = maxOf(0L, totalLen - suffix)
            return ByteRangeResult.Partial(start, totalLen - 1L)
        }

        val start = startStr.toLongOrNull() ?: return ByteRangeResult.Unsatisfiable
        if (start < 0L || start >= totalLen) return ByteRangeResult.Unsatisfiable
        val end = if (endStr.isEmpty()) {
            totalLen - 1L
        } else {
            val parsedEnd = endStr.toLongOrNull() ?: return ByteRangeResult.Unsatisfiable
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
        headOnly: Boolean = false
    ) {
        val bytes = json.toString().toByteArray(Charsets.UTF_8)
        val reason = when (status) {
            200 -> "OK"
            400 -> "Bad Request"
            403 -> "Forbidden"
            404 -> "Not Found"
            405 -> "Method Not Allowed"
            else -> "Error"
        }
        writeResponse(
            output,
            status,
            reason,
            "application/json; charset=utf-8",
            if (headOnly) ByteArray(0) else bytes,
            extraHeaders = mapOf("Content-Length" to bytes.size.toString())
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
        sb.append("Access-Control-Allow-Origin: *\r\n")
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
        return rawPath.split('/').any { it == ".." }
    }

    private fun normalizeAssetPath(rawPath: String): String? {
        if (hasPathTraversal(rawPath)) return null
        val trimmed = rawPath.trimStart('/')
        val resolved = if (trimmed.isEmpty()) "index.html" else trimmed
        if (resolved.contains("..") || resolved.contains('\\') || resolved.contains('\u0000')) return null
        return resolved
    }

    private fun readLine(input: InputStream): String? {
        val baos = ByteArrayOutputStream()
        var prev = -1
        while (true) {
            val b = input.read()
            if (b == -1) {
                return if (baos.size() == 0) null else baos.toString("UTF-8")
            }
            if (b == '\n'.code) {
                val bytes = baos.toByteArray()
                val len = if (prev == '\r'.code && bytes.isNotEmpty()) bytes.size - 1 else bytes.size
                return String(bytes, 0, len, Charsets.UTF_8)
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
                out[URLDecoder.decode(k, "UTF-8")] = URLDecoder.decode(v, "UTF-8")
            } catch (_: Exception) {
                out[k] = v
            }
        }
        return out
    }

    companion object {
        private const val MAX_BODY_BYTES = 50 * 1024 * 1024 // 50 MB
        const val STREAM_CHUNK_BYTES = 64 * 1024 // 64 KB chunked streaming
        const val IMMUTABLE_CACHE_CONTROL = "public, max-age=86400"
        private val VALID_INSTRUMENTS = setOf("piano", "ukulele", "guitar", "vocal")

        internal fun skipExact(stream: InputStream, bytesToSkip: Long): Boolean {
            var remaining = bytesToSkip
            val discard = ByteArray(min(STREAM_CHUNK_BYTES.toLong(), maxOf(1L, remaining)).toInt())
            while (remaining > 0L) {
                val skipped = stream.skip(remaining)
                if (skipped > 0L) {
                    remaining -= skipped
                    continue
                }
                val toRead = min(discard.size.toLong(), remaining).toInt()
                val read = stream.read(discard, 0, toRead)
                if (read <= 0) return false
                remaining -= read.toLong()
            }
            return true
        }

        /**
         * Creates a streaming opener backed by Android [AssetManager]: uses zero-copy
         * [AssetManager.openFd] for uncompressed `noCompress` media assets (`.m4a`, `.sf3`, `.wasm`,
         * etc.), falling back to streamed [AssetManager.open] + [skipExact] for compressed assets.
         */
        fun assetManagerStreamOpener(
            assetManager: AssetManager,
            rootPrefix: String = "www"
        ): (String) -> StaticAssetStream? = { relPath ->
            val fullPath = "$rootPrefix/$relPath"
            val afd = try {
                assetManager.openFd(fullPath)
            } catch (_: Exception) {
                null
            }
            if (afd != null) {
                val len = afd.length
                afd.close()
                if (len >= 0L) {
                    StaticAssetStream(totalLength = len) { offset ->
                        var fd: android.content.res.AssetFileDescriptor? = null
                        try {
                            fd = assetManager.openFd(fullPath)
                            val stream = fd.createInputStream()
                            fd = null // Ownership transferred to AutoCloseInputStream
                            if (offset > 0L && !skipExact(stream, offset)) {
                                stream.close()
                                null
                            } else {
                                stream
                            }
                        } catch (_: Exception) {
                            try {
                                fd?.close()
                            } catch (_: Exception) {
                            }
                            null
                        }
                    }
                } else {
                    null
                }
            } else {
                val probe = try {
                    assetManager.open(fullPath)
                } catch (_: Exception) {
                    null
                }
                if (probe == null) {
                    null
                } else {
                    probe.close()
                    StaticAssetStream(totalLength = null) { offset ->
                        try {
                            val stream = assetManager.open(fullPath)
                            if (offset > 0L && !skipExact(stream, offset)) {
                                stream.close()
                                null
                            } else {
                                stream
                            }
                        } catch (_: Exception) {
                            null
                        }
                    }
                }
            }
        }

        fun guessMimeType(path: String): String {
            val lower = path.lowercase()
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
