package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Base64
import java.util.concurrent.Callable
import java.util.concurrent.Executors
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
            "/js/curriculum/index.js" to "application/javascript",
            "/js/curriculum/levels_1_to_4.js" to "application/javascript",
            "/js/curriculum/levels_5_to_9.js" to "application/javascript",
            "/js/ukulele/curriculum.js" to "application/javascript",
            "/js/ukulele/arranger.js" to "application/javascript",
            "/js/ukulele/renderer.js" to "application/javascript",
            "/js/ukulele/fretboard.js" to "application/javascript",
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
            "/api/songs" to "application/json",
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
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "anchor").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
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
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "anchor").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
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
            .put("metadata", JSONObject().put("id", "step_09_c4").put("category", "anchor").put("filename", "step_09_c4.wav").put("expectedMidis", JSONArray(listOf(60))))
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
        val (code, _, _) = httpGet("/../server.py")
        assertTrue("Expected 403 or 404, got $code", code == 403 || code == 404)
    }
}
