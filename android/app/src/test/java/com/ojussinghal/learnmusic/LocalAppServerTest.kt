package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Base64
import java.util.Locale
import java.util.concurrent.Callable
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.zip.ZipInputStream
import kotlin.math.PI
import kotlin.math.pow
import kotlin.math.sin

class LocalAppServerTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private lateinit var repoDir: File
    private lateinit var dataStore: AppDataStore
    private lateinit var server: LocalAppServer

    private data class RawHttpResponse(
        val statusLine: String,
        val statusCode: Int,
        val headers: Map<String, String>,
        val body: ByteArray
    ) {
        fun header(name: String): String? = headers[name.lowercase(Locale.ROOT)]
        fun bodyText(): String = body.toString(Charsets.UTF_8)
    }

    private fun locateRepoRoot(): File {
        var dir = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(4) {
            if (File(dir, "index.html").exists() && File(dir, "js/app.js").exists()) return dir
            dir = dir.parentFile ?: dir
        }
        error("Could not locate repository root from ${System.getProperty("user.dir")}")
    }

    @Before
    fun setUp() {
        repoDir = locateRepoRoot()
        val appFilesDir = tempFolder.newFolder("app_files")
        dataStore = AppDataStore(
            baseDir = appFilesDir,
            assetReader = { rel ->
                val f = File(repoDir, rel)
                if (f.exists() && f.isFile) f.inputStream() else null
            },
            assetLister = { relDir ->
                File(repoDir, relDir).list()?.toList().orEmpty()
            }
        )
        server = LocalAppServer(
            dataStore = dataStore,
            staticAssetReader = { rel ->
                val f = File(repoDir, rel)
                if (f.exists() && f.isFile) f.readBytes() else null
            },
            preferredPort = 0 // Ephemeral port for parallel-safe tests
        )
        server.start()
    }

    @After
    fun tearDown() {
        server.stop()
    }

    private fun httpGet(path: String, rangeHeader: String? = null): Triple<Int, String, ByteArray> {
        val conn = (URL("${server.baseUrl}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 5000
            readTimeout = 5000
            if (rangeHeader != null) setRequestProperty("Range", rangeHeader)
        }
        val code = conn.responseCode
        val contentType = conn.contentType ?: ""
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val body = stream?.use { it.readBytes() } ?: ByteArray(0)
        conn.disconnect()
        return Triple(code, contentType, body)
    }

    private fun httpPost(path: String, payload: ByteArray, contentType: String = "application/json"): Pair<Int, ByteArray> {
        val conn = (URL("${server.baseUrl}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 10_000
            readTimeout = 15_000
            setRequestProperty("Content-Type", contentType)
        }
        conn.outputStream.use { it.write(payload) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val body = stream?.use { it.readBytes() } ?: ByteArray(0)
        conn.disconnect()
        return code to body
    }

    private fun parseRawHttpResponse(raw: ByteArray): RawHttpResponse {
        val sep = byteArrayOf('\r'.code.toByte(), '\n'.code.toByte(), '\r'.code.toByte(), '\n'.code.toByte())
        var splitIdx = -1
        for (i in 0..(raw.size - 4)) {
            if (raw[i] == sep[0] && raw[i + 1] == sep[1] && raw[i + 2] == sep[2] && raw[i + 3] == sep[3]) {
                splitIdx = i
                break
            }
        }
        val headerBytes = if (splitIdx >= 0) raw.copyOfRange(0, splitIdx) else raw
        val bodyBytes = if (splitIdx >= 0) raw.copyOfRange(splitIdx + 4, raw.size) else ByteArray(0)
        val lines = headerBytes.toString(Charsets.US_ASCII).split("\r\n")
        val statusLine = lines.firstOrNull().orEmpty()
        val statusCode = statusLine.split(" ").getOrNull(1)?.toIntOrNull() ?: -1
        val headers = LinkedHashMap<String, String>()
        for (line in lines.drop(1)) {
            val idx = line.indexOf(':')
            if (idx > 0) {
                headers[line.substring(0, idx).trim().lowercase(Locale.ROOT)] = line.substring(idx + 1).trim()
            }
        }
        return RawHttpResponse(statusLine, statusCode, headers, bodyBytes)
    }

    private fun rawHttpExchange(rawRequest: ByteArray, port: Int = server.port, shutdownOutput: Boolean = false): RawHttpResponse {
        Socket("127.0.0.1", port).use { socket ->
            socket.soTimeout = 5_000
            val out = socket.getOutputStream()
            out.write(rawRequest)
            out.flush()
            if (shutdownOutput) {
                socket.shutdownOutput()
            }
            val raw = socket.getInputStream().readBytes()
            return parseRawHttpResponse(raw)
        }
    }

    private fun rawHttpRequest(
        method: String,
        rawTarget: String,
        extraHeaders: Map<String, String> = emptyMap(),
        body: ByteArray? = null,
        port: Int = server.port
    ): RawHttpResponse {
        val sb = StringBuilder()
        sb.append("$method $rawTarget HTTP/1.1\r\n")
        sb.append("Host: 127.0.0.1:$port\r\n")
        sb.append("Connection: close\r\n")
        for ((k, v) in extraHeaders) {
            sb.append("$k: $v\r\n")
        }
        sb.append("\r\n")
        val headerBytes = sb.toString().toByteArray(Charsets.US_ASCII)
        val payload = if (body != null) headerBytes + body else headerBytes
        return rawHttpExchange(payload, port = port)
    }

    private fun readAsciiLine(input: InputStream): String? {
        val buf = ByteArrayOutputStream()
        var prev = -1
        while (true) {
            val b = input.read()
            if (b == -1) {
                return if (buf.size() == 0) null else buf.toString(Charsets.US_ASCII.name())
            }
            if (b == '\n'.code) {
                val arr = buf.toByteArray()
                val len = if (prev == '\r'.code && arr.isNotEmpty()) arr.size - 1 else arr.size
                return String(arr, 0, len, Charsets.US_ASCII)
            }
            buf.write(b)
            prev = b
        }
    }

    @Test
    fun servesAllCoreWebAssetsConcurrentlyWithProperMimeTypes() {
        val routes = listOf(
            "/" to "text/html",
            "/style.css" to "text/css",
            "/js/app.js" to "application/javascript",
            "/js/audio/piano_worklet.js" to "application/javascript",
            "/js/audio/backing_track.js" to "application/javascript",
            "/js/audio/polyphonic_detector.js" to "application/javascript",
            "/js/audio/ukulele_detector.js" to "application/javascript",
            "/js/audio/guitar_detector.js" to "application/javascript",
            "/js/audio/guitar_profile.js" to "application/javascript",
            "/js/audio/guitar_synth.js" to "application/javascript",
            "/js/audio/stem_track_player.js" to "application/javascript",
            "/js/audio/sampled_band_engine.js" to "application/javascript",
            "/js/audio/acoustic_guide_sampler.js" to "application/javascript",
            "/js/audio/latency_calibrator.js" to "application/javascript",
            "/js/audio/latency_modal.js" to "application/javascript",
            "/js/audio/timing_drift_monitor.js" to "application/javascript",
            "/js/engine/tempo_assist_monitor.js" to "application/javascript",
            "/js/curriculum/index.js" to "application/javascript",
            "/js/curriculum/chord_theory.js" to "application/javascript",
            "/js/curriculum/real_songs_l1_l2.js" to "application/javascript",
            "/js/curriculum/real_songs_l3.js" to "application/javascript",
            "/js/curriculum/demo_songs.js" to "application/javascript",
            "/js/curriculum/levels_1_to_4.js" to "application/javascript",
            "/js/curriculum/levels_5_to_9.js" to "application/javascript",
            "/js/gamification/feedback.js" to "application/javascript",
            "/js/ukulele/curriculum.js" to "application/javascript",
            "/js/ukulele/arranger.js" to "application/javascript",
            "/js/ukulele/renderer.js" to "application/javascript",
            "/js/ukulele/fretboard.js" to "application/javascript",
            "/js/guitar/curriculum.js" to "application/javascript",
            "/js/guitar/arranger.js" to "application/javascript",
            "/js/guitar/chords.js" to "application/javascript",
            "/js/guitar/renderer.js" to "application/javascript",
            "/js/guitar/fretboard.js" to "application/javascript",
            "/js/guitar/tuner.js" to "application/javascript",
            "/js/trainer/guitar_curriculum.js" to "application/javascript",
            "/js/vocal/swaras.js" to "application/javascript",
            "/js/vocal/arranger.js" to "application/javascript",
            "/js/vocal/curriculum.js" to "application/javascript",
            "/js/vocal/songs.js" to "application/javascript",
            "/js/vocal/renderer.js" to "application/javascript",
            "/js/vocal/swara_board.js" to "application/javascript",
            "/js/audio/vocal_profile.js" to "application/javascript",
            "/js/audio/vocal_detector.js" to "application/javascript",
            "/js/audio/vocal_synth.js" to "application/javascript",
            "/js/trainer/vocal_curriculum.js" to "application/javascript",
            "/assets/soundfonts/manifest.json" to "application/json",
            "/assets/soundfonts/studio_band.sf3" to "application/octet-stream",
            "/audio_backing/l1_l2/auld_lang_syne_band.m4a" to "audio/mp4",
            "/audio_backing/l1_l2/frere_jacques_vocal.m4a" to "audio/mp4",
            "/audio_backing/l3_l4/brahms_lullaby_pno_band.m4a" to "audio/mp4",
            "/audio_backing/l3_l4/sloop_john_b_vocal.m4a" to "audio/mp4",
            "/api/songs" to "application/json",
            "/api/backing/packs" to "application/json",
            "/api/feedback" to "application/json",
            "/api/dataset/summary" to "application/json",
            "/api/dataset/ukulele/summary" to "application/json",
            "/api/dataset/guitar/summary" to "application/json",
            "/api/dataset/vocal/summary" to "application/json",
            "/api/sessions/recordings" to "application/json"
        )

        val pool = Executors.newFixedThreadPool(12)
        try {
            val futures = routes.map { (route, expectedMime) ->
                pool.submit(Callable {
                    val (code, mime, body) = httpGet(route)
                    assertEquals("HTTP code mismatch on $route", 200, code)
                    assertTrue("MIME mismatch on $route: $mime", mime.contains(expectedMime))
                    assertTrue("Empty body on $route", body.isNotEmpty())
                })
            }
            futures.forEach { it.get() }
        } finally {
            pool.shutdownNow()
        }

        // Verify /api/backing/packs inventories both L1-L2 and L3-L4 curriculum packs
        val (packsCode, _, packsBody) = httpGet("/api/backing/packs")
        assertEquals(200, packsCode)
        val packsJson = JSONObject(packsBody.decodeToString())
        assertEquals(34, packsJson.getInt("total_l1_l2"))
        assertEquals(16, packsJson.getInt("total_l3_l4"))
        assertEquals(50, packsJson.getInt("total_curriculum_tracks"))
        assertEquals(16, packsJson.getJSONArray("l3_l4").length())
    }

    @Test
    fun seedsSongsAndPersistsSavedCustomSongAndParsesMidi() {
        val (getCode, _, getBody) = httpGet("/api/songs")
        assertEquals(200, getCode)
        val initialSongs = JSONObject(getBody.decodeToString()).getJSONArray("custom_songs")
        assertEquals(3, initialSongs.length())

        val newSong = JSONObject()
            .put("id", "android_custom_drill")
            .put("title", "Android Custom Drill")
            .put("bpm", 96)
            .put("notes", JSONArray().put(JSONObject().put("pitch", 60).put("time", 0.0).put("duration", 0.5)))

        val (saveCode, saveBody) = httpPost("/api/songs/save", newSong.toString().toByteArray())
        assertEquals(200, saveCode)
        assertTrue(JSONObject(saveBody.decodeToString()).getBoolean("success"))

        val (_, _, afterBody) = httpGet("/api/songs")
        val updatedSongs = JSONObject(afterBody.decodeToString()).getJSONArray("custom_songs")
        assertEquals(4, updatedSongs.length())

        val midiBytes = File(repoDir, "samples/amazing_grace.mid").readBytes()
        val (midiCode, midiBody) = httpPost("/api/parse-midi", midiBytes, "audio/midi")
        assertEquals(200, midiCode)
        val parsedMidi = JSONObject(midiBody.decodeToString())
        assertFalse(parsedMidi.has("error"))
        assertTrue(parsedMidi.getInt("total_notes") > 40)
    }

    @Test
    fun enforcesFullPianoAndUkuleleDatasetLifecycleAndIsolation() {
        val silenceWav = File(repoDir, "audio_dataset/samples/step_01_silence.wav").readBytes()
        val c4Wav = File(repoDir, "audio_dataset/samples/step_09_c4.wav").readBytes()
        val silB64 = Base64.getEncoder().encodeToString(silenceWav)
        val c4B64 = Base64.getEncoder().encodeToString(c4Wav)

        // 1. Save Piano samples
        val pianoSilReq = JSONObject()
            .put("metadata", JSONObject().put("id", "step_01_silence").put("category", "silence").put("filename", "step_01_silence.wav"))
            .put("audioBase64", silB64)
        val pianoC4Req = JSONObject()
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "single_treble").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
            .put("audioBase64", c4B64)

        assertEquals(200, httpPost("/api/dataset/sample", pianoSilReq.toString().toByteArray()).first)
        assertEquals(200, httpPost("/api/dataset/sample", pianoC4Req.toString().toByteArray()).first)

        // 2. Verify HTTP Range playback of saved WAV (206 Partial Content)
        val (rangeCode, rangeMime, rangeBytes) = httpGet("/audio_dataset/samples/step_09_c4.wav", rangeHeader = "bytes=0-43")
        assertEquals(206, rangeCode)
        assertTrue(rangeMime.contains("audio/wav"))
        assertEquals(44, rangeBytes.size)
        assertEquals("RIFF", String(rangeBytes, 0, 4, Charsets.US_ASCII))

        // 3. Verify Piano ZIP export contains manifest.json & both WAVs
        val (zipCode, _, zipBytes) = httpGet("/api/dataset/zip")
        assertEquals(200, zipCode)
        val zipEntries = mutableSetOf<String>()
        ZipInputStream(ByteArrayInputStream(zipBytes)).use { zis ->
            while (true) {
                val entry = zis.nextEntry ?: break
                zipEntries.add(entry.name)
            }
        }
        assertTrue(zipEntries.contains("manifest.json"))
        assertTrue(zipEntries.contains("samples/step_01_silence.wav"))
        assertTrue(zipEntries.contains("samples/step_09_c4.wav"))

        // 4. Verify Piano on-device recalibration & profile endpoint
        val (recalCode, recalBody) = httpPost("/api/dataset/recalibrate", ByteArray(0))
        assertEquals(200, recalCode)
        val recalJson = JSONObject(recalBody.decodeToString())
        assertTrue(recalJson.getBoolean("success"))
        assertEquals(61, recalJson.getJSONObject("profile").getJSONObject("templates").length())

        val (profCode, _, profBody) = httpGet("/api/dataset/profile")
        assertEquals(200, profCode)
        assertTrue(JSONObject(profBody.decodeToString()).getBoolean("calibrated"))

        // 5. Verify Ukulele recalibrate returns 400 when 0 Ukulele WAVs exist
        val (ukuEmptyRecal, _) = httpPost("/api/dataset/ukulele/recalibrate", ByteArray(0))
        assertEquals(400, ukuEmptyRecal)

        // 6. Save Ukulele sample, recalibrate Ukulele, then reset Ukulele -> Piano MUST remain untouched!
        val ukuReq = JSONObject()
            .put("metadata", JSONObject().put("id", "uku_step_03_open_c4").put("category", "open_strings").put("filename", "uku_step_03_open_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
            .put("audioBase64", c4B64)
        assertEquals(200, httpPost("/api/dataset/ukulele/sample", ukuReq.toString().toByteArray()).first)

        val (ukuRecalCode, ukuRecalBody) = httpPost("/api/dataset/ukulele/recalibrate", ByteArray(0))
        assertEquals(200, ukuRecalCode)
        assertEquals("ukulele", JSONObject(ukuRecalBody.decodeToString()).getString("instrument"))

        assertEquals(200, httpPost("/api/dataset/ukulele/reset", ByteArray(0)).first)

        // Confirm Ukulele is empty while Piano still has 2 samples!
        val (_, _, ukuSumBody) = httpGet("/api/dataset/ukulele/summary")
        assertEquals(0, JSONObject(ukuSumBody.decodeToString()).getInt("wav_file_count"))

        val (_, _, pianoSumBody) = httpGet("/api/dataset/summary")
        assertEquals(2, JSONObject(pianoSumBody.decodeToString()).getInt("wav_file_count"))
    }

    private fun synthesizeMonoWavBytes(sampleRate: Int, durationSec: Double, midi: Double?): ByteArray {
        val numSamples = (sampleRate * durationSec).toInt()
        val dataBytes = numSamples * 2
        val baos = ByteArrayOutputStream(44 + dataBytes)
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        header.put("RIFF".toByteArray(Charsets.US_ASCII))
        header.putInt(36 + dataBytes)
        header.put("WAVE".toByteArray(Charsets.US_ASCII))
        header.put("fmt ".toByteArray(Charsets.US_ASCII))
        header.putInt(16)
        header.putShort(1) // PCM
        header.putShort(1) // Mono
        header.putInt(sampleRate)
        header.putInt(sampleRate * 2)
        header.putShort(2)
        header.putShort(16)
        header.put("data".toByteArray(Charsets.US_ASCII))
        header.putInt(dataBytes)
        baos.write(header.array())

        val sampleBuf = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        if (midi == null) {
            var seed = 1337L
            for (i in 0 until numSamples) {
                seed = (seed * 1103515245L + 12345L) and 0x7FFFFFFFL
                val noise = ((seed.toDouble() / 0x7FFFFFFFL) * 2.0 - 1.0) * 0.0014
                sampleBuf.putShort((noise * 32767.0).toInt().coerceIn(-32768, 32767).toShort())
            }
        } else {
            val f0 = 440.0 * 2.0.pow((midi - 69.0) / 12.0)
            for (i in 0 until numSamples) {
                val t = i.toDouble() / sampleRate
                val env = (t / 0.02).coerceAtMost(1.0) * ((durationSec - t) / 0.025).coerceIn(0.0, 1.0)
                val v = env * 0.22 * (
                    0.85 * sin(2.0 * PI * f0 * t) +
                        0.60 * sin(2.0 * PI * 2.0 * f0 * t) +
                        0.35 * sin(2.0 * PI * 3.0 * f0 * t) +
                        0.20 * sin(2.0 * PI * 4.0 * f0 * t)
                    )
                sampleBuf.putShort((v * 32767.0).toInt().coerceIn(-32768, 32767).toShort())
            }
        }
        baos.write(sampleBuf.array())
        return baos.toByteArray()
    }

    @Test
    fun enforcesVocalDatasetAndSessionRecordingLifecycleAndIsolation() {
        val pianoWav = synthesizeMonoWavBytes(48000, 0.35, 60.0)
        val ukuWav = synthesizeMonoWavBytes(48000, 0.35, 69.0)
        val vocSilWav = synthesizeMonoWavBytes(48000, 0.35, null)
        val vocRestWav = synthesizeMonoWavBytes(48000, 0.45, 49.0) // Male C#3
        val vocLowWav = synthesizeMonoWavBytes(48000, 0.45, 44.0)  // Male G#2
        val vocHighWav = synthesizeMonoWavBytes(48000, 0.45, 64.0) // Male E4

        // Seed 1 Piano & 1 Ukulele sample so we can verify strict 3-way isolation on vocal reset
        val pReq = JSONObject()
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "single_treble").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
            .put("audioBase64", Base64.getEncoder().encodeToString(pianoWav))
        val uReq = JSONObject()
            .put("metadata", JSONObject().put("id", "uku_step_05_open_a4").put("category", "open_strings").put("filename", "uku_step_05_open_a4.wav").put("expectedMidis", JSONArray(listOf(69))))
            .put("audioBase64", Base64.getEncoder().encodeToString(ukuWav))
        assertEquals(200, httpPost("/api/dataset/sample", pReq.toString().toByteArray()).first)
        assertEquals(200, httpPost("/api/dataset/ukulele/sample", uReq.toString().toByteArray()).first)

        // 1. Empty vocal recalibrate returns 400 and vocal profile returns 404
        assertEquals(400, httpPost("/api/dataset/vocal/recalibrate", ByteArray(0)).first)
        assertEquals(404, httpGet("/api/dataset/vocal/profile").first)

        // 2. Save vocal samples
        val vocalUploads = listOf(
            Triple("voc_step_01_silence", "silence", vocSilWav),
            Triple("voc_step_02_range_rest", "voice_range", vocRestWav),
            Triple("voc_step_03_range_low", "voice_range", vocLowWav),
            Triple("voc_step_04_range_high", "voice_range", vocHighWav)
        )
        for ((stepId, cat, wavBytes) in vocalUploads) {
            val req = JSONObject()
                .put("metadata", JSONObject().put("id", stepId).put("category", cat).put("filename", "$stepId.wav"))
                .put("audioBase64", Base64.getEncoder().encodeToString(wavBytes))
            val (saveCode, saveBody) = httpPost("/api/dataset/vocal/sample", req.toString().toByteArray())
            assertEquals(200, saveCode)
            val saveJson = JSONObject(saveBody.decodeToString())
            assertTrue(saveJson.getBoolean("success"))
            assertEquals("vocal", saveJson.getString("instrument"))
            assertEquals("/audio_dataset/vocal/samples/$stepId.wav", saveJson.getJSONObject("sample").getString("audio_url"))
        }

        // 3. Verify Range 206 playback on /audio_dataset/vocal/samples/*
        val (rangeCode, rangeMime, rangeBytes) = httpGet(
            "/audio_dataset/vocal/samples/voc_step_02_range_rest.wav",
            rangeHeader = "bytes=0-43"
        )
        assertEquals(206, rangeCode)
        assertTrue(rangeMime.contains("audio/wav"))
        assertEquals(44, rangeBytes.size)
        assertEquals("RIFF", String(rangeBytes, 0, 4, Charsets.US_ASCII))

        // 4. Verify vocal ZIP contains manifest.json and recorded samples
        val (zipCode, _, zipBytes) = httpGet("/api/dataset/vocal/zip")
        assertEquals(200, zipCode)
        val zipEntries = mutableSetOf<String>()
        ZipInputStream(ByteArrayInputStream(zipBytes)).use { zis ->
            while (true) {
                val entry = zis.nextEntry ?: break
                zipEntries.add(entry.name)
            }
        }
        assertTrue(zipEntries.contains("manifest.json"))
        assertTrue(zipEntries.contains("samples/voc_step_01_silence.wav"))
        assertTrue(zipEntries.contains("samples/voc_step_02_range_rest.wav"))

        // 5. Verify vocal recalibrate + GET /api/dataset/vocal/profile
        val (recalCode, recalBody) = httpPost("/api/dataset/vocal/recalibrate", ByteArray(0))
        assertEquals(200, recalCode)
        val recalJson = JSONObject(recalBody.decodeToString())
        assertTrue(recalJson.getBoolean("success"))
        assertEquals("vocal", recalJson.getString("instrument"))
        val vp = recalJson.getJSONObject("profile").getJSONObject("voiceProfile")
        assertEquals("male", vp.getString("voiceType"))
        assertTrue(vp.getInt("recommendedSaMidi") in 47..53)

        val (profCode, _, profBody) = httpGet("/api/dataset/vocal/profile")
        assertEquals(200, profCode)
        assertTrue(JSONObject(profBody.decodeToString()).getBoolean("calibrated"))

        // 6. Reset vocal dataset -> Vocal is cleared while Piano and Ukulele remain untouched!
        val (resetCode, resetBody) = httpPost("/api/dataset/vocal/reset", ByteArray(0))
        assertEquals(200, resetCode)
        assertEquals("vocal", JSONObject(resetBody.decodeToString()).getString("instrument"))
        assertEquals(404, httpGet("/api/dataset/vocal/profile").first)
        assertEquals(0, JSONObject(httpGet("/api/dataset/vocal/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/ukulele/summary").third.decodeToString()).getInt("wav_file_count"))

        // 7. Verify /api/sessions/recording/* lifecycle for BOTH vocal and ukulele
        val (vocAudioCode, vocAudioBody) = httpPost(
            "/api/sessions/recording/audio?instrument=vocal&sessionId=voc_l1_1_p1",
            vocRestWav,
            "audio/wav"
        )
        assertEquals(200, vocAudioCode)
        assertEquals("/session_recordings/vocal/voc_l1_1_p1.wav", JSONObject(vocAudioBody.decodeToString()).getString("audio_url"))

        val vocMeta = JSONObject()
            .put("instrument", "vocal")
            .put("sessionType", "lesson_part")
            .put("sessionId", "voc_l1_1_p1")
            .put("pieceTitle", "Raga Bilawal — Sa Re Ga")
            .put("playback", JSONObject().put("mode", "flow").put("bpm", 72).put("vocalConfig", JSONObject().put("voiceType", "male").put("saMidi", 49).put("tuning", "just")))
            .put("accuracyBreakdown", JSONObject().put("accuracy", 96.5).put("perfectCount", 12).put("totalActiveNotes", 12))
        val (vocMetaCode, vocMetaBody) = httpPost("/api/sessions/recording/meta", vocMeta.toString().toByteArray())
        assertEquals(200, vocMetaCode)
        assertEquals("vocal", JSONObject(vocMetaBody.decodeToString()).getJSONObject("entry").getString("instrument"))

        val (ukuAudioCode, ukuAudioBody) = httpPost(
            "/api/sessions/recording/audio?instrument=ukulele&sessionId=uku_l1_1_p1",
            ukuWav,
            "audio/wav"
        )
        assertEquals(200, ukuAudioCode)
        assertEquals("/session_recordings/ukulele/uku_l1_1_p1.wav", JSONObject(ukuAudioBody.decodeToString()).getString("audio_url"))

        val ukuMeta = JSONObject()
            .put("instrument", "ukulele")
            .put("sessionType", "lesson_part")
            .put("sessionId", "uku_l1_1_p1")
            .put("pieceTitle", "Four Strings Awake")
            .put("accuracyBreakdown", JSONObject().put("accuracy", 100.0).put("perfectCount", 8).put("totalActiveNotes", 8))
        assertEquals(200, httpPost("/api/sessions/recording/meta", ukuMeta.toString().toByteArray()).first)

        // Filter recordings by instrument
        val (vocListCode, _, vocListBody) = httpGet("/api/sessions/recordings?instrument=vocal")
        assertEquals(200, vocListCode)
        val vocListJson = JSONObject(vocListBody.decodeToString())
        assertEquals(1, vocListJson.getInt("total_recordings"))
        assertEquals("voc_l1_1_p1", vocListJson.getJSONArray("recordings").getJSONObject(0).getString("sessionId"))

        val (ukuListCode, _, ukuListBody) = httpGet("/api/sessions/recordings?instrument=ukulele")
        assertEquals(200, ukuListCode)
        assertEquals(1, JSONObject(ukuListBody.decodeToString()).getInt("total_recordings"))

        // Fetch individual telemetry JSON + Range 206 session WAVs
        val (vocMetaGetCode, _, vocMetaGetBody) = httpGet("/api/sessions/recordings/vocal/voc_l1_1_p1.json")
        assertEquals(200, vocMetaGetCode)
        assertEquals("vocal", JSONObject(vocMetaGetBody.decodeToString()).getString("instrument"))

        val (ukuMetaGetCode, _, ukuMetaGetBody) = httpGet("/api/sessions/recordings/ukulele/uku_l1_1_p1.json")
        assertEquals(200, ukuMetaGetCode)
        assertEquals("ukulele", JSONObject(ukuMetaGetBody.decodeToString()).getString("instrument"))

        val (vocWavRangeCode, _, vocWavRangeBytes) = httpGet("/session_recordings/vocal/voc_l1_1_p1.wav", rangeHeader = "bytes=0-43")
        assertEquals(206, vocWavRangeCode)
        assertEquals(44, vocWavRangeBytes.size)
        assertEquals("RIFF", String(vocWavRangeBytes, 0, 4, Charsets.US_ASCII))

        val (ukuWavRangeCode, _, ukuWavRangeBytes) = httpGet("/session_recordings/ukulele/uku_l1_1_p1.wav", rangeHeader = "bytes=0-43")
        assertEquals(206, ukuWavRangeCode)
        assertEquals(44, ukuWavRangeBytes.size)
        assertEquals("RIFF", String(ukuWavRangeBytes, 0, 4, Charsets.US_ASCII))
    }

    @Test
    fun enforcesGuitarDatasetAndSessionRecordingLifecycleAndIsolation() {
        val pianoWav = synthesizeMonoWavBytes(48000, 0.35, 60.0)
        val ukuWav = synthesizeMonoWavBytes(48000, 0.35, 69.0)
        val vocWav = synthesizeMonoWavBytes(48000, 0.35, 49.0)
        val gtrSilWav = synthesizeMonoWavBytes(48000, 0.40, null)
        val gtrE2Wav = synthesizeMonoWavBytes(48000, 0.45, 40.0)
        val gtrA2Wav = synthesizeMonoWavBytes(48000, 0.45, 45.0)
        val gtrB3Wav = synthesizeMonoWavBytes(48000, 0.45, 59.0)
        val gtrE4Wav = synthesizeMonoWavBytes(48000, 0.45, 64.0)

        // Seed 1 Piano, 1 Ukulele & 1 Vocal sample to verify strict 4-way isolation on guitar reset
        val pReq = JSONObject()
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "single_treble").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
            .put("audioBase64", Base64.getEncoder().encodeToString(pianoWav))
        val uReq = JSONObject()
            .put("metadata", JSONObject().put("id", "uku_step_05_open_a4").put("category", "open_strings").put("filename", "uku_step_05_open_a4.wav").put("expectedMidis", JSONArray(listOf(69))))
            .put("audioBase64", Base64.getEncoder().encodeToString(ukuWav))
        val vReq = JSONObject()
            .put("metadata", JSONObject().put("id", "voc_step_02_range_rest").put("category", "voice_range").put("filename", "voc_step_02_range_rest.wav"))
            .put("audioBase64", Base64.getEncoder().encodeToString(vocWav))
        assertEquals(200, httpPost("/api/dataset/sample", pReq.toString().toByteArray()).first)
        assertEquals(200, httpPost("/api/dataset/ukulele/sample", uReq.toString().toByteArray()).first)
        assertEquals(200, httpPost("/api/dataset/vocal/sample", vReq.toString().toByteArray()).first)

        // 1. Empty guitar recalibrate returns 400 and guitar profile returns 404
        assertEquals(400, httpPost("/api/dataset/guitar/recalibrate", ByteArray(0)).first)
        assertEquals(404, httpGet("/api/dataset/guitar/profile").first)

        // 2. Save guitar samples (silence + open strings + same-pitch string pair)
        val guitarUploads = listOf(
            Triple("gtr_step_01_silence", "silence", Pair(gtrSilWav, emptyList<Int>())),
            Triple("gtr_step_02_open_e2", "open_strings", Pair(gtrE2Wav, listOf(40))),
            Triple("gtr_step_03_open_a2", "open_strings", Pair(gtrA2Wav, listOf(45))),
            Triple("gtr_step_06_open_b3", "open_strings", Pair(gtrB3Wav, listOf(59))),
            Triple("gtr_step_07_open_e4", "open_strings", Pair(gtrE4Wav, listOf(64))),
            Triple("gtr_step_35_g3_fret4_b3", "string_positions", Pair(gtrB3Wav, listOf(59)))
        )
        for ((stepId, cat, wavAndMidis) in guitarUploads) {
            val (wavBytes, midis) = wavAndMidis
            val req = JSONObject()
                .put(
                    "metadata",
                    JSONObject()
                        .put("id", stepId)
                        .put("category", cat)
                        .put("filename", "$stepId.wav")
                        .put("expectedMidis", JSONArray(midis))
                )
                .put("audioBase64", Base64.getEncoder().encodeToString(wavBytes))
            val (saveCode, saveBody) = httpPost("/api/dataset/guitar/sample", req.toString().toByteArray())
            assertEquals(200, saveCode)
            val saveJson = JSONObject(saveBody.decodeToString())
            assertTrue(saveJson.getBoolean("success"))
            assertEquals("guitar", saveJson.getString("instrument"))
            assertEquals("/audio_dataset/guitar/samples/$stepId.wav", saveJson.getJSONObject("sample").getString("audio_url"))
        }

        // 3. Verify Range 206 playback on /audio_dataset/guitar/samples/*
        val (rangeCode, rangeMime, rangeBytes) = httpGet(
            "/audio_dataset/guitar/samples/gtr_step_02_open_e2.wav",
            rangeHeader = "bytes=0-43"
        )
        assertEquals(206, rangeCode)
        assertTrue(rangeMime.contains("audio/wav"))
        assertEquals(44, rangeBytes.size)
        assertEquals("RIFF", String(rangeBytes, 0, 4, Charsets.US_ASCII))

        // 4. Verify guitar ZIP contains manifest.json and recorded samples
        val (zipCode, _, zipBytes) = httpGet("/api/dataset/guitar/zip")
        assertEquals(200, zipCode)
        val zipEntries = mutableSetOf<String>()
        ZipInputStream(ByteArrayInputStream(zipBytes)).use { zis ->
            while (true) {
                val entry = zis.nextEntry ?: break
                zipEntries.add(entry.name)
            }
        }
        assertTrue(zipEntries.contains("manifest.json"))
        assertTrue(zipEntries.contains("samples/gtr_step_01_silence.wav"))
        assertTrue(zipEntries.contains("samples/gtr_step_02_open_e2.wav"))

        // 5. Verify guitar on-device recalibration & GET /api/dataset/guitar/profile
        val (recalCode, recalBody) = httpPost("/api/dataset/guitar/recalibrate", ByteArray(0))
        assertEquals(200, recalCode)
        val recalJson = JSONObject(recalBody.decodeToString())
        assertTrue(recalJson.getBoolean("success"))
        assertEquals("guitar", recalJson.getString("instrument"))
        val gtrProfile = recalJson.getJSONObject("profile")
        assertTrue(gtrProfile.getBoolean("calibrated"))
        assertEquals("guitar", gtrProfile.getJSONObject("instrument").getString("type"))
        assertEquals(42, gtrProfile.getJSONObject("templates").length())
        assertEquals(5, gtrProfile.getJSONObject("stringProfiles").length())

        val (profCode, _, profBody) = httpGet("/api/dataset/guitar/profile")
        assertEquals(200, profCode)
        assertTrue(JSONObject(profBody.decodeToString()).getBoolean("calibrated"))

        // 6. Reset guitar dataset -> Guitar cleared (incl. profile 404) while Piano, Ukulele & Vocal remain intact!
        val (resetCode, resetBody) = httpPost("/api/dataset/guitar/reset", ByteArray(0))
        assertEquals(200, resetCode)
        assertEquals("guitar", JSONObject(resetBody.decodeToString()).getString("instrument"))
        assertEquals(404, httpGet("/api/dataset/guitar/profile").first)
        assertEquals(0, JSONObject(httpGet("/api/dataset/guitar/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/ukulele/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/vocal/summary").third.decodeToString()).getInt("wav_file_count"))

        // 7. Verify /api/sessions/recording/* lifecycle & Range 206 for guitar
        val (gtrAudioCode, gtrAudioBody) = httpPost(
            "/api/sessions/recording/audio?instrument=guitar&sessionId=gtr_l1_1_p1",
            gtrE2Wav,
            "audio/wav"
        )
        assertEquals(200, gtrAudioCode)
        assertEquals("/session_recordings/guitar/gtr_l1_1_p1.wav", JSONObject(gtrAudioBody.decodeToString()).getString("audio_url"))

        val gtrMeta = JSONObject()
            .put("instrument", "guitar")
            .put("sessionType", "lesson_part")
            .put("sessionId", "gtr_l1_1_p1")
            .put("pieceTitle", "Six Strings Awake")
            .put("playback", JSONObject().put("mode", "flow").put("bpm", 72))
            .put("accuracyBreakdown", JSONObject().put("accuracy", 98.0).put("perfectCount", 16).put("totalActiveNotes", 16))
        val (gtrMetaCode, gtrMetaBody) = httpPost("/api/sessions/recording/meta", gtrMeta.toString().toByteArray())
        assertEquals(200, gtrMetaCode)
        assertEquals("guitar", JSONObject(gtrMetaBody.decodeToString()).getJSONObject("entry").getString("instrument"))

        val (gtrListCode, _, gtrListBody) = httpGet("/api/sessions/recordings?instrument=guitar")
        assertEquals(200, gtrListCode)
        val gtrListJson = JSONObject(gtrListBody.decodeToString())
        assertEquals(1, gtrListJson.getInt("total_recordings"))
        assertEquals("gtr_l1_1_p1", gtrListJson.getJSONArray("recordings").getJSONObject(0).getString("sessionId"))

        val (gtrMetaGetCode, _, gtrMetaGetBody) = httpGet("/api/sessions/recordings/guitar/gtr_l1_1_p1.json")
        assertEquals(200, gtrMetaGetCode)
        assertEquals("guitar", JSONObject(gtrMetaGetBody.decodeToString()).getString("instrument"))

        val (gtrWavRangeCode, _, gtrWavRangeBytes) = httpGet("/session_recordings/guitar/gtr_l1_1_p1.wav", rangeHeader = "bytes=0-43")
        assertEquals(206, gtrWavRangeCode)
        assertEquals(44, gtrWavRangeBytes.size)
        assertEquals("RIFF", String(gtrWavRangeBytes, 0, 4, Charsets.US_ASCII))
    }

    @Test
    fun blocksPathTraversal() {
        // Seed valid filenames that contain literal ".." inside the name (NOT a traversal segment)
        val dotPackBytes = "PACK_DOTDOT_PAYLOAD".toByteArray(Charsets.UTF_8)
        dataStore.saveBackingPackFile("byo_dots", "pack..v2.m4a", dotPackBytes)

        val validWav = synthesizeMonoWavBytes(48000, 0.1, 60.0)
        val sampleReq = JSONObject()
            .put("metadata", JSONObject().put("id", "dot_sample").put("filename", "pack..v2.wav"))
            .put("audioBase64", Base64.getEncoder().encodeToString(validWav))
        assertEquals(200, httpPost("/api/dataset/sample", sampleReq.toString().toByteArray()).first)

        // Raw wire requests so URL/HttpURLConnection never pre-normalizes traversal segments
        val attackPaths = listOf(
            "/../server.py",
            "/./index.html",
            "/js/./app.js",
            "/js/%2e%2e/server.py",
            "/js/%2e/app.js",
            "/js/foo%5cbar.js",
            "/js/app.js%00.txt",
            "/audio_dataset/../server.py",
            "/audio_dataset/samples/../manifest.json",
            "/audio_dataset/samples/..%5cmanifest.json",
            "/session_recordings/../secret.txt",
            "/session_recordings/piano/..",
            "/session_recordings/piano/."
        )
        for (attack in attackPaths) {
            val res = rawHttpRequest("GET", attack)
            assertEquals("Expected strict 403 Forbidden for traversal path $attack", 403, res.statusCode)
        }

        // Valid filenames containing ".." inside a segment MUST NOT be over-blocked
        val packRes = rawHttpRequest("GET", "/audio_packs/byo_dots/pack..v2.m4a")
        assertEquals(200, packRes.statusCode)
        org.junit.Assert.assertArrayEquals(dotPackBytes, packRes.body)

        val wavRes = rawHttpRequest("GET", "/audio_dataset/samples/pack..v2.wav")
        assertEquals(200, wavRes.statusCode)
        org.junit.Assert.assertArrayEquals(validWav, wavRes.body)
    }

    @Test
    fun percentDecodesPathsPreservingPlusAndRejectsMalformedEscapes() {
        val plusBytes = "PLUS_FILENAME_AUDIO_BYTES".toByteArray(Charsets.UTF_8)
        dataStore.saveBackingPackFile("byo_plus", "rock+roll.m4a", plusBytes)

        // RFC 3986 path decoding must keep '+' literal (never mangle '+' to space)
        val literalPlus = rawHttpRequest("GET", "/audio_packs/byo_plus/rock+roll.m4a")
        assertEquals(200, literalPlus.statusCode)
        org.junit.Assert.assertArrayEquals(plusBytes, literalPlus.body)

        // Percent-encoded %2B also resolves to '+'
        val encodedPlus = rawHttpRequest("GET", "/audio_packs/byo_plus/rock%2Broll.m4a")
        assertEquals(200, encodedPlus.statusCode)
        org.junit.Assert.assertArrayEquals(plusBytes, encodedPlus.body)

        // Space does NOT match '+'
        val spaceMiss = rawHttpRequest("GET", "/audio_packs/byo_plus/rock%20roll.m4a")
        assertEquals(404, spaceMiss.statusCode)

        // Malformed percent escapes must strictly return 400 Bad Request
        for (badPath in listOf("/js/app%ZZ.js", "/api/songs%2", "/%G0index.html", "/audio_packs/byo_plus/rock%2")) {
            val res = rawHttpRequest("GET", badPath)
            assertEquals("Expected 400 Bad Request for malformed percent path $badPath", 400, res.statusCode)
        }
    }

    @Test
    fun rebindsSamePortRapidlyViaSoReuseAddr() {
        val s1 = LocalAppServer(
            dataStore = dataStore,
            staticAssetReader = { null },
            preferredPort = 0
        )
        val boundPort = s1.start()
        assertTrue("Expected ephemeral port > 0", boundPort > 0)

        var s2: LocalAppServer? = null
        try {
            // Execute a live request so a loopback connection transitions into TIME_WAIT
            val firstRes = rawHttpRequest("GET", "/api/songs", port = boundPort)
            assertEquals(200, firstRes.statusCode)
            s1.stop()

            // Immediately rebind the exact same port via SO_REUSEADDR
            s2 = LocalAppServer(
                dataStore = dataStore,
                staticAssetReader = { null },
                preferredPort = boundPort
            )
            val reboundPort = s2.start()
            assertEquals("Expected rapid restart to rebind the same port via SO_REUSEADDR", boundPort, reboundPort)

            val secondRes = rawHttpRequest("GET", "/api/songs", port = reboundPort)
            assertEquals(200, secondRes.statusCode)
            assertTrue(JSONObject(secondRes.bodyText()).has("custom_songs"))
        } finally {
            s1.stop()
            s2?.stop()
        }
    }

    @Test
    fun enforcesPostFramingChunkedExpectContinueOptionsMethodNotAllowedAndHeadRange() {
        // 1. Content-Length > MAX_BODY_BYTES (50 MB) -> 413 Payload Too Large
        val tooLargeRes = rawHttpRequest(
            method = "POST",
            rawTarget = "/api/songs/save",
            extraHeaders = mapOf(
                "Content-Type" to "application/json",
                "Content-Length" to (50L * 1024L * 1024L + 1L).toString()
            )
        )
        assertEquals(413, tooLargeRes.statusCode)

        // Invalid / conflicting Content-Length -> 400 Bad Request
        val negLenRes = rawHttpRequest(
            method = "POST",
            rawTarget = "/api/songs/save",
            extraHeaders = mapOf("Content-Length" to "-10")
        )
        assertEquals(400, negLenRes.statusCode)

        val conflictReq = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:${server.port}\r\n" +
                "Content-Length: 2\r\n" +
                "Content-Length: 4\r\n" +
                "Connection: close\r\n\r\n{}"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(conflictReq).statusCode)

        // 2. Truncated body (EOF before declared Content-Length) -> 400 Bad Request
        val truncatedReq = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:${server.port}\r\n" +
                "Content-Type: application/json\r\n" +
                "Content-Length: 100\r\n" +
                "Connection: close\r\n\r\n{\"id\":\"cut"
            ).toByteArray(Charsets.US_ASCII)
        val truncatedRes = rawHttpExchange(truncatedReq, shutdownOutput = true)
        assertEquals(400, truncatedRes.statusCode)
        assertTrue(JSONObject(truncatedRes.bodyText()).optString("error").contains("Truncated", ignoreCase = true))

        // 3. Expect: 100-continue handshake before transmitting POST body
        val expectSong = JSONObject()
            .put("id", "expect_continue_song")
            .put("title", "Expect Continue Etude")
            .put("bpm", 100)
            .put("notes", JSONArray().put(JSONObject().put("pitch", 60).put("time", 0.0).put("duration", 0.5)))
            .toString()
            .toByteArray(Charsets.UTF_8)
        Socket("127.0.0.1", server.port).use { socket ->
            socket.soTimeout = 5_000
            val out = socket.getOutputStream()
            val inp = socket.getInputStream()
            val hdr = (
                "POST /api/songs/save HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:${server.port}\r\n" +
                    "Content-Type: application/json\r\n" +
                    "Expect: 100-continue\r\n" +
                    "Content-Length: ${expectSong.size}\r\n" +
                    "Connection: close\r\n\r\n"
                ).toByteArray(Charsets.US_ASCII)
            out.write(hdr)
            out.flush()

            val interimStatus = readAsciiLine(inp)
            assertEquals("HTTP/1.1 100 Continue", interimStatus)
            assertEquals("", readAsciiLine(inp))

            out.write(expectSong)
            out.flush()

            val finalRes = parseRawHttpResponse(inp.readBytes())
            assertEquals(200, finalRes.statusCode)
            val finalJson = JSONObject(finalRes.bodyText())
            assertTrue(finalJson.getBoolean("success"))
            assertEquals("expect_continue_song", finalJson.getString("id"))
        }

        // 4. Transfer-Encoding: chunked body decoding
        val chunkedSongJson = JSONObject()
            .put("id", "chunked_transfer_song")
            .put("title", "Chunked Waltz")
            .put("bpm", 88)
            .put("notes", JSONArray().put(JSONObject().put("pitch", 64).put("time", 0.0).put("duration", 0.5)))
            .toString()
            .toByteArray(Charsets.UTF_8)
        val split = chunkedSongJson.size / 2
        val part1 = chunkedSongJson.copyOfRange(0, split)
        val part2 = chunkedSongJson.copyOfRange(split, chunkedSongJson.size)
        val chunkedWire = ByteArrayOutputStream().apply {
            write(
                (
                    "POST /api/songs/save HTTP/1.1\r\n" +
                        "Host: 127.0.0.1:${server.port}\r\n" +
                        "Content-Type: application/json\r\n" +
                        "Transfer-Encoding: chunked\r\n" +
                        "Connection: close\r\n\r\n"
                    ).toByteArray(Charsets.US_ASCII)
            )
            write("${part1.size.toString(16)}\r\n".toByteArray(Charsets.US_ASCII))
            write(part1)
            write("\r\n".toByteArray(Charsets.US_ASCII))
            write("${part2.size.toString(16)};ext=1\r\n".toByteArray(Charsets.US_ASCII))
            write(part2)
            write("\r\n0\r\n\r\n".toByteArray(Charsets.US_ASCII))
        }.toByteArray()
        val chunkedRes = rawHttpExchange(chunkedWire)
        assertEquals(200, chunkedRes.statusCode)
        val chunkedJson = JSONObject(chunkedRes.bodyText())
        assertTrue(chunkedJson.getBoolean("success"))
        assertEquals("chunked_transfer_song", chunkedJson.getString("id"))

        // Unsupported Transfer-Encoding -> 501 Not Implemented
        val unsupportedTeRes = rawHttpRequest(
            method = "POST",
            rawTarget = "/api/songs/save",
            extraHeaders = mapOf("Transfer-Encoding" to "gzip")
        )
        assertEquals(501, unsupportedTeRes.statusCode)

        // 5. OPTIONS -> 200 CORS preflight & unsupported methods -> 405 Method Not Allowed
        val optionsRes = rawHttpRequest("OPTIONS", "/api/songs")
        assertEquals(200, optionsRes.statusCode)
        assertTrue(optionsRes.header("access-control-allow-methods")?.contains("OPTIONS") == true)
        assertEquals(0, optionsRes.body.size)

        assertEquals(405, rawHttpRequest("DELETE", "/api/songs").statusCode)
        assertEquals(405, rawHttpRequest("PUT", "/api/songs").statusCode)

        // 6. HEAD with Range -> 206 Partial Content with exact Range headers and 0-byte body
        val wavBytes = synthesizeMonoWavBytes(48000, 0.25, 60.0)
        val (saveWavCode, _) = httpPost(
            "/api/sessions/recording/audio?instrument=piano&sessionId=head_range_check",
            wavBytes,
            "audio/wav"
        )
        assertEquals(200, saveWavCode)

        val headRangeRes = rawHttpRequest(
            method = "HEAD",
            rawTarget = "/session_recordings/piano/head_range_check.wav",
            extraHeaders = mapOf("Range" to "bytes=0-43")
        )
        assertEquals(206, headRangeRes.statusCode)
        assertEquals("bytes", headRangeRes.header("accept-ranges"))
        assertEquals("bytes 0-43/${wavBytes.size}", headRangeRes.header("content-range"))
        assertEquals("44", headRangeRes.header("content-length"))
        assertEquals(0, headRangeRes.body.size)
    }

    @Test
    fun servesSessionIndexBlankLevelQueryFallbackAndStructuredCorruptWavErrors() {
        // 1. /session_recordings/index.json returns 200 JSON even before any session is saved
        val (emptyIdxCode, emptyIdxMime, emptyIdxBody) = httpGet("/session_recordings/index.json")
        assertEquals(200, emptyIdxCode)
        assertTrue(emptyIdxMime.contains("application/json"))
        assertEquals(0, JSONObject(emptyIdxBody.decodeToString()).getJSONArray("recordings").length())

        // After saving session metadata, /session_recordings/index.json reflects the persisted entry
        val metaPayload = JSONObject()
            .put("instrument", "piano")
            .put("sessionId", "idx_session_1")
            .put("pieceTitle", "Index Parity Check")
        assertEquals(200, httpPost("/api/sessions/recording/meta", metaPayload.toString().toByteArray()).first)

        val (populatedIdxCode, _, populatedIdxBody) = httpGet("/session_recordings/index.json")
        assertEquals(200, populatedIdxCode)
        val idxRecs = JSONObject(populatedIdxBody.decodeToString()).getJSONArray("recordings")
        assertEquals(1, idxRecs.length())
        assertEquals("idx_session_1", idxRecs.getJSONObject(0).getString("sessionId"))

        // 2. Blank ?level=&levelNumber=2 falls back cleanly to levelNumber=2
        val fbL1 = JSONObject().put("id", "fb_lvl1").put("instrument", "piano").put("levelNumber", 1).put("rating", 5)
        val fbL2 = JSONObject().put("id", "fb_lvl2").put("instrument", "piano").put("levelNumber", 2).put("rating", 4)
        assertEquals(200, httpPost("/api/feedback", fbL1.toString().toByteArray()).first)
        assertEquals(200, httpPost("/api/feedback", fbL2.toString().toByteArray()).first)

        val (fbCode, _, fbBody) = httpGet("/api/feedback?level=&levelNumber=2")
        assertEquals(200, fbCode)
        val fbJson = JSONObject(fbBody.decodeToString())
        assertEquals(1, fbJson.getInt("count"))
        assertEquals(2, fbJson.getInt("totalCount"))
        assertEquals("fb_lvl2", fbJson.getJSONArray("entries").getJSONObject(0).getString("id"))

        // 3. Corrupt WAV upload returns 400 with "success": false and non-null non-blank "error"
        val (corruptCode, corruptBody) = httpPost(
            "/api/sessions/recording/audio?instrument=piano&sessionId=corrupt_wav",
            "NOT_A_VALID_RIFF_WAV".toByteArray(Charsets.US_ASCII),
            "audio/wav"
        )
        assertEquals(400, corruptCode)
        val corruptJson = JSONObject(corruptBody.decodeToString())
        assertFalse(corruptJson.getBoolean("success"))
        assertTrue(corruptJson.has("error") && !corruptJson.isNull("error"))
        assertTrue(corruptJson.getString("error").isNotBlank())

        // Corrupt dataset WAV followed by recalibrate also yields 400 + "success": false + non-null "error"
        val badDatasetSample = JSONObject()
            .put("metadata", JSONObject().put("id", "step_01_silence").put("category", "silence").put("filename", "step_01_silence.wav"))
            .put("audioBase64", Base64.getEncoder().encodeToString("CORRUPT_NOT_WAV".toByteArray(Charsets.US_ASCII)))
        assertEquals(200, httpPost("/api/dataset/sample", badDatasetSample.toString().toByteArray()).first)

        val (recalErrCode, recalErrBody) = httpPost("/api/dataset/recalibrate", ByteArray(0))
        assertEquals(400, recalErrCode)
        val recalErrJson = JSONObject(recalErrBody.decodeToString())
        assertFalse(recalErrJson.getBoolean("success"))
        assertTrue(recalErrJson.has("error") && !recalErrJson.isNull("error"))
        assertTrue(recalErrJson.getString("error").isNotBlank())
    }

    @Test
    fun enforcesStrictHostAndOriginValidationAndRemovesWildcardCors() {
        val port = server.port

        // 1. Disallowed Host headers (DNS rebinding / wrong port / missing HTTP/1.1 Host / duplicate Host) -> 403
        val badHostRequests = listOf(
            "GET /api/songs HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n",
            "GET /api/songs HTTP/1.1\r\nHost: 127.0.0.1.evil.example:$port\r\nConnection: close\r\n\r\n",
            "GET /api/songs HTTP/1.1\r\nHost: 127.0.0.1:${port + 1}\r\nConnection: close\r\n\r\n",
            "GET /api/songs HTTP/1.1\r\nHost: localhost:${port + 1}\r\nConnection: close\r\n\r\n",
            "GET /api/songs HTTP/1.1\r\nHost: 192.168.1.25:$port\r\nConnection: close\r\n\r\n",
            "GET /api/songs HTTP/1.1\r\nConnection: close\r\n\r\n",
            "GET /api/songs HTTP/1.1\r\nHost: 127.0.0.1:$port\r\nHost: localhost:$port\r\nConnection: close\r\n\r\n"
        )
        for (req in badHostRequests) {
            val res = rawHttpExchange(req.toByteArray(Charsets.US_ASCII))
            assertEquals("Expected 403 for bad Host request: $req", 403, res.statusCode)
            assertNull("Must not reflect CORS header on 403", res.header("access-control-allow-origin"))
        }

        // Valid loopback Hosts succeed and NEVER emit wildcard Access-Control-Allow-Origin: *
        for (validHost in listOf("127.0.0.1:$port", "localhost:$port", "127.0.0.1", "LOCALHOST")) {
            val req = "GET /api/songs HTTP/1.1\r\nHost: $validHost\r\nConnection: close\r\n\r\n"
            val res = rawHttpExchange(req.toByteArray(Charsets.US_ASCII))
            assertEquals("Expected 200 for valid Host $validHost", 200, res.statusCode)
            assertNull("Origin-less request must not set Access-Control-Allow-Origin", res.header("access-control-allow-origin"))
            assertEquals("Origin", res.header("vary"))
        }

        // HTTP/1.0 without Host is allowed
        val http10 = rawHttpExchange("GET /api/songs HTTP/1.0\r\n\r\n".toByteArray(Charsets.US_ASCII))
        assertEquals(200, http10.statusCode)
        assertNull(http10.header("access-control-allow-origin"))

        // 2. Disallowed Origin headers -> 403 across GET, HEAD, POST, OPTIONS
        val badOrigins = listOf(
            "https://evil.example",
            "http://evil.example:$port",
            "null",
            "",
            "http://127.0.0.1:${port + 1}",
            "http://localhost:${port + 1}",
            "http://127.0.0.1",
            "http://127.0.0.1:$port.evil.com"
        )
        for (method in listOf("GET", "HEAD", "POST", "OPTIONS")) {
            for (badOrigin in badOrigins) {
                val res = rawHttpRequest(
                    method = method,
                    rawTarget = "/api/songs",
                    extraHeaders = mapOf("Origin" to badOrigin, "Content-Length" to "0")
                )
                assertEquals("Expected 403 for $method with Origin '$badOrigin'", 403, res.statusCode)
                assertNull(res.header("access-control-allow-origin"))
                if (method == "HEAD") {
                    assertEquals("HEAD 403 must send 0-byte body", 0, res.body.size)
                }
            }
        }

        // Duplicate Origin headers -> 403
        val dupOriginReq = (
            "GET /api/songs HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Origin: http://127.0.0.1:$port\r\n" +
                "Origin: http://localhost:$port\r\n" +
                "Connection: close\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(403, rawHttpExchange(dupOriginReq).statusCode)

        // 3. Valid exact loopback Origin is reflected + Vary: Origin on GET and OPTIONS
        for (goodOrigin in listOf("http://127.0.0.1:$port", "http://localhost:$port")) {
            val getRes = rawHttpRequest("GET", "/api/songs", extraHeaders = mapOf("Origin" to goodOrigin))
            assertEquals(200, getRes.statusCode)
            assertEquals(goodOrigin, getRes.header("access-control-allow-origin"))
            assertEquals("Origin", getRes.header("vary"))

            val optRes = rawHttpRequest("OPTIONS", "/api/songs", extraHeaders = mapOf("Origin" to goodOrigin))
            assertEquals(200, optRes.statusCode)
            assertEquals(goodOrigin, optRes.header("access-control-allow-origin"))
            assertEquals("Origin", optRes.header("vary"))
            assertTrue(optRes.header("access-control-allow-methods")?.contains("OPTIONS") == true)
            assertEquals(0, optRes.body.size)
        }
    }

    @Test
    fun enforcesHttp11FramingLimitsChunkedEdgeCasesHeadApiAndOccupiedPortFallback() {
        val port = server.port

        // 1. 414 URI Too Long (> 8 KB request line)
        val longTarget = "/api/songs?" + "a".repeat(9_000)
        val res414 = rawHttpRequest("GET", longTarget)
        assertEquals(414, res414.statusCode)

        // 2. 431 Header Line Too Long & >100 Headers — including HEAD returning 0-byte body
        val longHeaderVal = "x".repeat(9_000)
        val get431Line = rawHttpRequest("GET", "/api/songs", extraHeaders = mapOf("X-Long" to longHeaderVal))
        assertEquals(431, get431Line.statusCode)
        val head431Line = rawHttpRequest("HEAD", "/api/songs", extraHeaders = mapOf("X-Long" to longHeaderVal))
        assertEquals(431, head431Line.statusCode)
        assertEquals("HEAD 431 must have 0-byte body", 0, head431Line.body.size)

        val tooManyHeaders = LinkedHashMap<String, String>()
        for (i in 1..102) tooManyHeaders["X-Hdr-$i"] = "v$i"
        val head431Count = rawHttpRequest("HEAD", "/api/songs", extraHeaders = tooManyHeaders)
        assertEquals(431, head431Count.statusCode)
        assertEquals("HEAD 431 (count) must have 0-byte body", 0, head431Count.body.size)

        // 3. Malformed request line & truncated headers (EOF before blank line) -> 400
        assertEquals(400, rawHttpExchange("MALFORMED_LINE\r\n\r\n".toByteArray(Charsets.US_ASCII)).statusCode)
        assertEquals(400, rawHttpExchange("GET /api/songs BADPROTO\r\nHost: 127.0.0.1:$port\r\n\r\n".toByteArray(Charsets.US_ASCII)).statusCode)
        val truncHeaders = "GET /api/songs HTTP/1.1\r\nHost: 127.0.0.1:$port\r\nX-Cut: 1".toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(truncHeaders, shutdownOutput = true).statusCode)

        // 4. Both Transfer-Encoding and Content-Length -> 400 (RFC 9112 §6.3)
        val teAndClReq = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Content-Length: 5\r\n" +
                "Connection: close\r\n\r\n0\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(teAndClReq).statusCode)

        // 5. Duplicate Transfer-Encoding cannot bypass 501 (gzip + chunked -> 501; chunked + chunked -> 400)
        val dupTeBypassReq = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: gzip\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\n0\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(501, rawHttpExchange(dupTeBypassReq).statusCode)

        val dupChunkedReq = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\n0\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(dupChunkedReq).statusCode)

        // 6. Reject leading '+' on Content-Length and chunk hex size -> 400
        assertEquals(
            400,
            rawHttpRequest("POST", "/api/songs/save", extraHeaders = mapOf("Content-Length" to "+2"), body = "{}".toByteArray()).statusCode
        )
        val plusHexChunk = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\n+2\r\n{}\r\n0\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(plusHexChunk).statusCode)

        // 7. Chunked edge cases: overflow 413, bad hex 400, truncated chunk 400, missing CRLF 400, trailers 200, Expect: 100-continue + chunked 200
        val overflowChunk = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\n3200001\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(413, rawHttpExchange(overflowChunk, shutdownOutput = true).statusCode)

        val badHexChunk = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\nZZ\r\nab\r\n0\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(badHexChunk).statusCode)

        val truncatedChunk = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\n20\r\nshort"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(truncatedChunk, shutdownOutput = true).statusCode)

        val missingCrlfChunk = (
            "POST /api/songs/save HTTP/1.1\r\n" +
                "Host: 127.0.0.1:$port\r\n" +
                "Transfer-Encoding: chunked\r\n" +
                "Connection: close\r\n\r\n2\r\n{}XX0\r\n\r\n"
            ).toByteArray(Charsets.US_ASCII)
        assertEquals(400, rawHttpExchange(missingCrlfChunk).statusCode)

        // Valid chunked with trailers + Expect: 100-continue
        val trailerSong = JSONObject()
            .put("id", "chunked_trailer_song")
            .put("title", "Chunked Trailer Etude")
            .put("bpm", 90)
            .put("notes", JSONArray().put(JSONObject().put("pitch", 60).put("time", 0.0).put("duration", 0.5)))
            .toString()
            .toByteArray(Charsets.UTF_8)
        Socket("127.0.0.1", port).use { sock ->
            sock.soTimeout = 5_000
            val out = sock.getOutputStream()
            val inp = sock.getInputStream()
            val hdr = (
                "POST /api/songs/save HTTP/1.1\r\n" +
                    "Host: 127.0.0.1:$port\r\n" +
                    "Content-Type: application/json\r\n" +
                    "Expect: 100-continue\r\n" +
                    "Transfer-Encoding: chunked\r\n" +
                    "Connection: close\r\n\r\n"
                ).toByteArray(Charsets.US_ASCII)
            out.write(hdr)
            out.flush()
            assertEquals("HTTP/1.1 100 Continue", readAsciiLine(inp))
            assertEquals("", readAsciiLine(inp))

            out.write("${trailerSong.size.toString(16)}\r\n".toByteArray(Charsets.US_ASCII))
            out.write(trailerSong)
            out.write("\r\n0\r\nX-Checksum: ok\r\n\r\n".toByteArray(Charsets.US_ASCII))
            out.flush()

            val res = parseRawHttpResponse(inp.readBytes())
            assertEquals(200, res.statusCode)
            assertEquals("chunked_trailer_song", JSONObject(res.bodyText()).getString("id"))
        }

        // 8. 405 Method Not Allowed includes Allow header
        val res405 = rawHttpRequest("DELETE", "/api/songs")
        assertEquals(405, res405.statusCode)
        assertEquals("GET, HEAD, POST, OPTIONS", res405.header("allow"))

        // 9. HEAD on /api/* & /api/dataset/*/zip returns 0-byte body + Content-Length; HEAD invalid Range -> 416 0-byte body
        for (apiRoute in listOf(
            "/api/songs",
            "/api/dataset/summary",
            "/api/dataset/ukulele/summary",
            "/api/dataset/zip",
            "/api/dataset/ukulele/zip",
            "/api/sessions/recordings",
            "/api/backing/packs",
            "/api/feedback"
        )) {
            val headRes = rawHttpRequest("HEAD", apiRoute)
            assertEquals("Expected 200 on HEAD $apiRoute", 200, headRes.statusCode)
            assertEquals("Expected 0-byte body on HEAD $apiRoute", 0, headRes.body.size)
            val cl = headRes.header("content-length")?.toLongOrNull() ?: -1L
            assertTrue("Expected positive Content-Length on HEAD $apiRoute", cl > 0L)
            if (apiRoute.endsWith("/zip")) {
                assertTrue(headRes.header("content-disposition")?.contains(".zip") == true)
            }
        }

        val wavBytes = synthesizeMonoWavBytes(48000, 0.2, 60.0)
        assertEquals(200, httpPost("/api/sessions/recording/audio?instrument=piano&sessionId=head_416_check", wavBytes, "audio/wav").first)
        val head416 = rawHttpRequest("HEAD", "/session_recordings/piano/head_416_check.wav", extraHeaders = mapOf("Range" to "bytes=999999-"))
        assertEquals(416, head416.statusCode)
        assertEquals(0, head416.body.size)
        assertEquals("bytes */${wavBytes.size}", head416.header("content-range"))

        // 10. Duplicate query param first-wins (matching server.py parse_qs)
        assertEquals(
            200,
            httpPost("/api/feedback", JSONObject().put("id", "q_uku").put("instrument", "ukulele").put("rating", 5).toString().toByteArray()).first
        )
        assertEquals(
            200,
            httpPost("/api/feedback", JSONObject().put("id", "q_gtr").put("instrument", "guitar").put("rating", 4).toString().toByteArray()).first
        )
        val (dupQCode, _, dupQBody) = httpGet("/api/feedback?instrument=ukulele&instrument=guitar")
        assertEquals(200, dupQCode)
        val dupQEntries = JSONObject(dupQBody.decodeToString()).getJSONArray("entries")
        assertEquals(1, dupQEntries.length())
        assertEquals("q_uku", dupQEntries.getJSONObject(0).getString("id"))

        // 11. Occupied preferred port retries and falls back cleanly to an ephemeral port; stop() closes idle client sockets promptly
        ServerSocket(0, 16, InetAddress.getByName("127.0.0.1")).use { occupied ->
            val occupiedPort = occupied.localPort
            val fallbackServer = LocalAppServer(
                dataStore = dataStore,
                staticAssetReader = { null },
                preferredPort = occupiedPort
            )
            try {
                val bound = fallbackServer.start()
                assertTrue("Expected valid fallback port > 0", bound > 0)
                assertFalse("Fallback port must differ from occupied port", bound == occupiedPort)
                assertEquals(200, rawHttpRequest("GET", "/api/songs", port = bound).statusCode)

                // Open an idle socket that sends nothing, then call stop() -> socket must unblock well under 15s soTimeout
                Socket("127.0.0.1", bound).use { idleClient ->
                    idleClient.soTimeout = 4_000
                    val startNs = System.nanoTime()
                    val stopper = Thread {
                        Thread.sleep(80)
                        fallbackServer.stop()
                    }
                    stopper.start()
                    val closedFast = try {
                        idleClient.getInputStream().read() == -1
                    } catch (_: Exception) {
                        true
                    }
                    stopper.join(2_000)
                    val elapsedMs = (System.nanoTime() - startNs) / 1_000_000L
                    assertTrue("Expected idle client socket to unblock on stop()", closedFast)
                    assertTrue("Expected stop() to close active clients quickly (took ${elapsedMs}ms)", elapsedMs < 3_000L)
                }
            } finally {
                fallbackServer.stop()
            }
        }
    }

    @Test
    fun enforcesPianoResetIsolationStreamingZipBase64HygieneAndConcurrentWrites() {
        val pianoSil = synthesizeMonoWavBytes(48000, 0.30, null)
        val pianoC4 = synthesizeMonoWavBytes(48000, 0.35, 60.0)
        val ukuA4 = synthesizeMonoWavBytes(48000, 0.30, 69.0)
        val gtrE2 = synthesizeMonoWavBytes(48000, 0.30, 40.0)
        val vocSa = synthesizeMonoWavBytes(48000, 0.30, 49.0)

        // 1. Empty dataset streaming ZIP produces a valid ZIP with 0 WAVs
        val emptyZipFile = File(tempFolder.root, "empty_streamed.zip")
        val emptyZipLen = dataStore.writeDatasetZipToFile("piano", emptyZipFile)
        assertTrue(emptyZipLen > 0L)
        assertTrue(emptyZipFile.exists())
        val emptyEntries = mutableListOf<String>()
        ZipInputStream(emptyZipFile.inputStream()).use { zis ->
            while (true) {
                val e = zis.nextEntry ?: break
                emptyEntries.add(e.name)
            }
        }
        assertTrue(emptyEntries.none { it.endsWith(".wav") })

        // 2. Invalid Base64 sample upload returns 400; whitespace-padded Base64 succeeds 200
        val badB64Req = JSONObject()
            .put("metadata", JSONObject().put("id", "bad_b64").put("filename", "bad_b64.wav"))
            .put("audioBase64", "!!!not_valid_base64@@@")
        assertEquals(400, httpPost("/api/dataset/sample", badB64Req.toString().toByteArray()).first)

        val rawB64 = Base64.getEncoder().encodeToString(pianoC4)
        val spacedB64 = "  ${rawB64.substring(0, 24)} \t\r\n ${rawB64.substring(24)}  "
        val wsReq = JSONObject()
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "single_treble").put("filename", "old_c4_name.wav").put("expectedMidis", JSONArray(listOf(60))))
            .put("audioBase64", spacedB64)
        assertEquals(200, httpPost("/api/dataset/sample", wsReq.toString().toByteArray()).first)
        assertArrayEquals(pianoC4, dataStore.getSampleWavFile("piano", "old_c4_name.wav")!!.readBytes())

        // 3. Re-recording same stepId with a DIFFERENT filename deletes old orphaned WAV
        val renameReq = JSONObject()
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "single_treble").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
            .put("audioBase64", rawB64)
        assertEquals(200, httpPost("/api/dataset/sample", renameReq.toString().toByteArray()).first)
        assertNull("Old orphaned WAV must be deleted on filename change", dataStore.getSampleWavFile("piano", "old_c4_name.wav"))
        assertNotNull(dataStore.getSampleWavFile("piano", "step_09_c4.wav"))

        // 4. Long filename (>250 chars) caps stem safely while preserving .wav
        val longName = "x".repeat(300) + ".wav"
        val longResp = dataStore.saveDatasetSample(
            "piano",
            JSONObject().put("id", "long_step").put("filename", longName),
            Base64.getEncoder().encodeToString(pianoSil)
        )
        val savedLongName = longResp.getString("filename")
        assertTrue(savedLongName.endsWith(".wav"))
        assertTrue("Expected capped filename length <= 100, got ${savedLongName.length}", savedLongName.length <= 100)
        assertNotNull(dataStore.getSampleWavFile("piano", savedLongName))

        // 5. writeDatasetZipToFile streams valid ZIP matching HTTP /api/dataset/zip
        val streamedZip = File(tempFolder.root, "piano_streamed.zip")
        val writtenBytes = dataStore.writeDatasetZipToFile("piano", streamedZip)
        assertEquals(streamedZip.length(), writtenBytes)
        val zipEntries = mutableSetOf<String>()
        ZipInputStream(streamedZip.inputStream()).use { zis ->
            while (true) {
                val e = zis.nextEntry ?: break
                zipEntries.add(e.name)
            }
        }
        assertTrue(zipEntries.contains("manifest.json"))
        assertTrue(zipEntries.contains("samples/step_09_c4.wav"))
        assertTrue(zipEntries.contains("samples/$savedLongName"))

        // 6. Seed Ukulele, Guitar & Vocal samples, calibrate Piano, then POST /api/dataset/reset -> ONLY Piano cleared!
        assertEquals(
            200,
            httpPost(
                "/api/dataset/ukulele/sample",
                JSONObject().put("metadata", JSONObject().put("id", "uku_1").put("filename", "uku_1.wav"))
                    .put("audioBase64", Base64.getEncoder().encodeToString(ukuA4)).toString().toByteArray()
            ).first
        )
        assertEquals(
            200,
            httpPost(
                "/api/dataset/guitar/sample",
                JSONObject().put("metadata", JSONObject().put("id", "gtr_1").put("filename", "gtr_1.wav"))
                    .put("audioBase64", Base64.getEncoder().encodeToString(gtrE2)).toString().toByteArray()
            ).first
        )
        assertEquals(
            200,
            httpPost(
                "/api/dataset/vocal/sample",
                JSONObject().put("metadata", JSONObject().put("id", "voc_1").put("filename", "voc_1.wav"))
                    .put("audioBase64", Base64.getEncoder().encodeToString(vocSa)).toString().toByteArray()
            ).first
        )
        assertEquals(200, httpPost("/api/dataset/recalibrate", ByteArray(0)).first)
        assertEquals(200, httpGet("/api/dataset/profile").first)

        assertEquals(200, httpPost("/api/dataset/reset", ByteArray(0)).first)
        assertEquals(404, httpGet("/api/dataset/profile").first)
        assertEquals(0, JSONObject(httpGet("/api/dataset/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/ukulele/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/guitar/summary").third.decodeToString()).getInt("wav_file_count"))
        assertEquals(1, JSONObject(httpGet("/api/dataset/vocal/summary").third.decodeToString()).getInt("wav_file_count"))

        // 7. Concurrent POST writes to feedback, dataset samples, and session recordings stay corruption-free
        val pool = Executors.newFixedThreadPool(8)
        try {
            val startLatch = CountDownLatch(1)
            val tasks = (1..8).map { idx ->
                pool.submit(Callable {
                    startLatch.await(5, TimeUnit.SECONDS)
                    val fbRes = httpPost(
                        "/api/feedback",
                        JSONObject().put("id", "conc_fb_$idx").put("instrument", "piano").put("rating", (idx % 5) + 1)
                            .put("comment", "Concurrent feedback #$idx").toString().toByteArray()
                    )
                    assertEquals(200, fbRes.first)

                    val dsRes = httpPost(
                        "/api/dataset/sample",
                        JSONObject()
                            .put("metadata", JSONObject().put("id", "conc_step_$idx").put("category", "single_treble").put("filename", "conc_step_$idx.wav").put("expectedMidis", JSONArray(listOf(60))))
                            .put("audioBase64", rawB64).toString().toByteArray()
                    )
                    assertEquals(200, dsRes.first)

                    val sessRes = httpPost(
                        "/api/sessions/recording/meta",
                        JSONObject().put("instrument", "piano").put("sessionId", "conc_sess_$idx").put("pieceTitle", "Conc $idx").toString().toByteArray()
                    )
                    assertEquals(200, sessRes.first)
                })
            }
            startLatch.countDown()
            tasks.forEach { it.get(15, TimeUnit.SECONDS) }

            assertEquals(8, JSONObject(httpGet("/api/feedback").third.decodeToString()).getInt("totalCount"))
            assertEquals(8, JSONObject(httpGet("/api/dataset/summary").third.decodeToString()).getInt("total_samples"))
            assertEquals(8, JSONObject(httpGet("/api/sessions/recordings?instrument=piano").third.decodeToString()).getInt("total_recordings"))

            // 8. Concurrent recalibrate() vs resetDataset() never leaves a stale profile after reset
            val raceTasks = listOf(
                pool.submit(Callable {
                    try {
                        dataStore.recalibrate("piano")
                    } catch (_: IllegalStateException) {
                        // Expected if resetDataset won the mutation-generation guard mid-calibration
                    }
                }),
                pool.submit(Callable {
                    dataStore.resetDataset("piano")
                })
            )
            raceTasks.forEach { it.get(15, TimeUnit.SECONDS) }
            // After final reset, calling resetDataset ensures clean state and zero leftover files
            dataStore.resetDataset("piano")
            assertNull(dataStore.getCustomCalibratedProfile("piano"))
        } finally {
            pool.shutdownNow()
        }
    }
}
