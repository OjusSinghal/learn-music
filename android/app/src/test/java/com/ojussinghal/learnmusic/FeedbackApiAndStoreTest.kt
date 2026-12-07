package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

class FeedbackApiAndStoreTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private lateinit var appFilesDir: File
    private lateinit var staticRootDir: File
    private lateinit var dataStore: AppDataStore
    private lateinit var server: LocalAppServer
    private lateinit var l1L2BandBytes: ByteArray
    private lateinit var l1L2VocalBytes: ByteArray

    private fun deterministicBytes(size: Int, seed: Int): ByteArray {
        val out = ByteArray(size)
        for (i in 0 until size) {
            out[i] = (((i * 29) + seed) and 0xFF).toByte()
        }
        return out
    }

    @Before
    fun setUp() {
        appFilesDir = tempFolder.newFolder("app_files")
        staticRootDir = tempFolder.newFolder("static_www")

        // Seed multi-chunk (> 128 KB) L1-L2 curriculum backing stems to verify inventory + 64 KB Range 206 streaming
        l1L2BandBytes = deterministicBytes(150_000, seed = 23)
        l1L2VocalBytes = deterministicBytes(136_000, seed = 61)
        File(staticRootDir, "audio_backing/l1_l2").apply { mkdirs() }
        File(staticRootDir, "audio_backing/l1_l2/frere_jacques_uku_band.m4a").writeBytes(l1L2BandBytes)
        File(staticRootDir, "audio_backing/l1_l2/frere_jacques_vocal.m4a").writeBytes(l1L2VocalBytes)

        dataStore = AppDataStore(
            baseDir = appFilesDir,
            assetReader = { rel ->
                val f = File(staticRootDir, rel)
                if (f.exists() && f.isFile) f.inputStream() else null
            },
            assetLister = { relDir ->
                File(staticRootDir, relDir).list()?.toList().orEmpty()
            }
        )

        server = LocalAppServer(
            dataStore = dataStore,
            staticAssetReader = { rel ->
                val f = File(staticRootDir, rel)
                if (f.exists() && f.isFile) f.readBytes() else null
            },
            preferredPort = 0,
            staticAssetStreamOpener = { rel ->
                val f = File(staticRootDir, rel)
                if (!f.exists() || !f.isFile) {
                    null
                } else {
                    StaticAssetStream(totalLength = f.length()) { offset ->
                        val fis = f.inputStream()
                        if (offset > 0L) fis.channel.position(offset)
                        fis
                    }
                }
            }
        )
        server.start()
    }

    @After
    fun tearDown() {
        server.stop()
    }

    private data class HttpResult(
        val status: Int,
        val contentType: String,
        val contentDisposition: String?,
        val contentRange: String?,
        val acceptRanges: String?,
        val contentLength: Long,
        val body: ByteArray
    ) {
        fun bodyText(): String = body.toString(Charsets.UTF_8)
        fun json(): JSONObject = JSONObject(bodyText())
    }

    private fun httpGet(path: String, method: String = "GET", rangeHeader: String? = null): HttpResult {
        val conn = (URL("${server.baseUrl}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 5_000
            readTimeout = 5_000
            if (rangeHeader != null) setRequestProperty("Range", rangeHeader)
        }
        val status = conn.responseCode
        val contentType = conn.contentType ?: ""
        val contentDisposition = conn.getHeaderField("Content-Disposition")
        val contentRange = conn.getHeaderField("Content-Range")
        val acceptRanges = conn.getHeaderField("Accept-Ranges")
        val contentLength = conn.getHeaderFieldLong("Content-Length", -1L)
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val body = if (method == "HEAD") ByteArray(0) else (stream?.use { it.readBytes() } ?: ByteArray(0))
        conn.disconnect()
        return HttpResult(status, contentType, contentDisposition, contentRange, acceptRanges, contentLength, body)
    }

    private fun httpPostJson(path: String, rawJson: String): HttpResult {
        val payload = rawJson.toByteArray(Charsets.UTF_8)
        val conn = (URL("${server.baseUrl}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 5_000
            readTimeout = 5_000
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setFixedLengthStreamingMode(payload.size)
        }
        conn.outputStream.use { it.write(payload) }
        val status = conn.responseCode
        val contentType = conn.contentType ?: ""
        val contentDisposition = conn.getHeaderField("Content-Disposition")
        val contentRange = conn.getHeaderField("Content-Range")
        val acceptRanges = conn.getHeaderField("Accept-Ranges")
        val contentLength = conn.getHeaderFieldLong("Content-Length", -1L)
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val body = stream?.use { it.readBytes() } ?: ByteArray(0)
        conn.disconnect()
        return HttpResult(status, contentType, contentDisposition, contentRange, acceptRanges, contentLength, body)
    }

    @Test
    fun createsUpsertsAndValidatesSessionFeedback() {
        // 1. Empty store returns clean empty payload
        val emptyRes = httpGet("/api/feedback")
        assertEquals(200, emptyRes.status)
        val emptyJson = emptyRes.json()
        assertTrue(emptyJson.getBoolean("ok"))
        assertEquals(1, emptyJson.getInt("version"))
        assertEquals(0, emptyJson.getInt("count"))
        assertEquals(0, emptyJson.getInt("totalCount"))
        assertTrue(emptyJson.getJSONObject("summary").isNull("averageRating"))
        assertEquals(0, emptyJson.getJSONObject("summary").getInt("ratedCount"))
        assertEquals(0, emptyJson.getJSONArray("entries").length())

        // 2. Valid create with full lesson/session metadata
        val createPayload = JSONObject()
            .put("id", "session_uku_frere_1")
            .put("instrument", "ukulele")
            .put("levelNumber", 1)
            .put("lessonId", "uku_l1_2")
            .put("lessonTitle", "Frère Jacques")
            .put("partId", "uku_l1_2_p2")
            .put("partType", "chords")
            .put("isInstrumental", false)
            .put("rating", 4)
            .put("tags", JSONArray(listOf("Great song", "Too easy", "Great song")))
            .put("comment", "  Loved the warm rhythm and clear chord changes!  ")
            .put(
                "sessionMetrics",
                JSONObject()
                    .put("accuracy", 92.4)
                    .put("stars", 3)
                    .put("tempoMultiplier", 0.9)
                    .put("practiceMode", "flow")
                    .put("playAlongEnabled", true)
                    .put("backingEnabled", true)
                    .put("vocalEnabled", true)
                    .put("completed", true)
            )
        val createRes = httpPostJson("/api/feedback", createPayload.toString())
        assertEquals(200, createRes.status)
        val createJson = createRes.json()
        assertTrue(createJson.getBoolean("ok"))
        assertEquals(1, createJson.getInt("totalCount"))
        val entry = createJson.getJSONObject("entry")
        assertEquals("session_uku_frere_1", entry.getString("id"))
        val originalTimestamp = entry.getString("timestamp")
        assertTrue(originalTimestamp.endsWith("Z"))
        assertEquals("ukulele", entry.getString("instrument"))
        assertEquals(1, entry.getInt("levelNumber"))
        assertEquals("uku_l1_2", entry.getString("lessonId"))
        assertEquals("Frère Jacques", entry.getString("lessonTitle"))
        assertEquals("uku_l1_2_p2", entry.getString("partId"))
        assertEquals("chords", entry.getString("partType"))
        assertFalse(entry.getBoolean("isInstrumental"))
        assertEquals(4, entry.getInt("rating"))
        assertEquals("Loved the warm rhythm and clear chord changes!", entry.getString("comment"))
        assertEquals(2, entry.getJSONArray("tags").length()) // duplicate tag removed
        assertEquals(92.4, entry.getJSONObject("sessionMetrics").getDouble("accuracy"), 0.001)

        // 3. Upsert by existing ID updates in place with zero duplicate rows and preserves original timestamp
        Thread.sleep(10)
        val updatePayload = JSONObject(createPayload.toString())
            .put("rating", 5)
            .put("comment", "Refined note: even better at 1.0x tempo!")
        val updateRes = httpPostJson("/api/feedback", updatePayload.toString())
        assertEquals(200, updateRes.status)
        val updateJson = updateRes.json()
        assertTrue(updateJson.getBoolean("ok"))
        assertEquals(1, updateJson.getInt("totalCount"))
        val updatedEntry = updateJson.getJSONObject("entry")
        assertEquals("session_uku_frere_1", updatedEntry.getString("id"))
        assertEquals(originalTimestamp, updatedEntry.getString("timestamp"))
        assertEquals(5, updatedEntry.getInt("rating"))
        assertEquals("Refined note: even better at 1.0x tempo!", updatedEntry.getString("comment"))

        // 4. Comment-only submission (no rating) is valid, and comment/tags clamping works cleanly
        val longComment = "A".repeat(4500)
        val manyTags = JSONArray((1..16).map { "Tag_$it" })
        val commentOnlyPayload = JSONObject()
            .put("instrument", "piano")
            .put("levelNumber", 2)
            .put("lessonId", "l2_1")
            .put("partId", "l2_1_p1")
            .put("comment", longComment)
            .put("tags", manyTags)
        val commentOnlyRes = httpPostJson("/api/feedback", commentOnlyPayload.toString())
        assertEquals(200, commentOnlyRes.status)
        val commentOnlyJson = commentOnlyRes.json()
        assertEquals(2, commentOnlyJson.getInt("totalCount"))
        val coEntry = commentOnlyJson.getJSONObject("entry")
        assertTrue(coEntry.getString("id").startsWith("fb_"))
        assertTrue(coEntry.isNull("rating"))
        assertEquals(4000, coEntry.getString("comment").length)
        assertEquals(12, coEntry.getJSONArray("tags").length())

        // 5. Validation errors -> HTTP 400
        val invalidPayloads = listOf(
            JSONObject().put("instrument", "ukulele").put("rating", 0).toString(),
            JSONObject().put("instrument", "ukulele").put("rating", 6).toString(),
            JSONObject().put("instrument", "ukulele").put("rating", -1).toString(),
            JSONObject().put("instrument", "ukulele").put("rating", 4.5).toString(),
            JSONObject().put("instrument", "ukulele").put("rating", true).toString(),
            JSONObject().put("instrument", "ukulele").put("comment", "   ").toString(),
            JSONObject().put("instrument", "ukulele").toString(),
            "{not valid json"
        )
        for (bad in invalidPayloads) {
            val res = httpPostJson("/api/feedback", bad)
            assertEquals("Expected 400 for payload: $bad", 400, res.status)
            assertFalse(res.json().getBoolean("ok"))
        }
    }

    @Test
    fun filtersFeedbackComputesSummaryMathAndExportsJson() {
        // Seed 4 entries across instruments and levels
        httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_1")
                .put("instrument", "ukulele")
                .put("levelNumber", 1)
                .put("lessonId", "uku_l1_2")
                .put("partId", "uku_l1_2_p1")
                .put("rating", 5)
                .put("tags", JSONArray(listOf("Great song", "Love lyrics")))
                .put("comment", "Entry 1")
                .toString()
        )
        Thread.sleep(5)
        httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_2")
                .put("instrument", "ukulele")
                .put("levelNumber", 1)
                .put("lessonId", "uku_l1_2")
                .put("partId", "uku_l1_2_p2")
                .put("rating", 4)
                .put("tags", JSONArray(listOf("Great song", "Too easy")))
                .put("comment", "Entry 2")
                .toString()
        )
        Thread.sleep(5)
        httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_3")
                .put("instrument", "guitar")
                .put("levelNumber", 2)
                .put("lessonId", "gtr_l2_4")
                .put("partId", "gtr_l2_4_p3")
                .put("isInstrumental", true)
                .put("rating", 4)
                .put("tags", JSONArray(listOf("Great song")))
                .put("comment", "Entry 3")
                .toString()
        )
        Thread.sleep(5)
        httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_4")
                .put("instrument", "piano")
                .put("levelNumber", 2)
                .put("lessonId", "l2_4")
                .put("partId", "l2_4_p1")
                .put("comment", "Comment only entry")
                .toString()
        )

        // All entries: newest first (fb_4 -> fb_3 -> fb_2 -> fb_1), summary avg = (5+4+4)/3 = 4.33
        val allRes = httpGet("/api/feedback")
        assertEquals(200, allRes.status)
        val allJson = allRes.json()
        assertEquals(4, allJson.getInt("count"))
        assertEquals(4, allJson.getInt("totalCount"))
        val entries = allJson.getJSONArray("entries")
        assertEquals("fb_4", entries.getJSONObject(0).getString("id"))
        assertEquals("fb_1", entries.getJSONObject(3).getString("id"))

        val summary = allJson.getJSONObject("summary")
        assertEquals(4.33, summary.getDouble("averageRating"), 0.001)
        assertEquals(3, summary.getInt("ratedCount"))
        assertEquals(4.5, summary.getJSONObject("byInstrument").getJSONObject("ukulele").getDouble("avgRating"), 0.001)
        assertEquals(2, summary.getJSONObject("byInstrument").getJSONObject("ukulele").getInt("count"))
        assertEquals(4.0, summary.getJSONObject("byInstrument").getJSONObject("guitar").getDouble("avgRating"), 0.001)
        assertTrue(summary.getJSONObject("byInstrument").getJSONObject("piano").isNull("avgRating"))
        assertEquals(4.5, summary.getJSONObject("byLevel").getJSONObject("1").getDouble("avgRating"), 0.001)
        assertEquals(4.0, summary.getJSONObject("byLevel").getJSONObject("2").getDouble("avgRating"), 0.001)
        assertEquals(3, summary.getJSONObject("topTags").getInt("Great song"))
        assertEquals(1, summary.getJSONObject("topTags").getInt("Too easy"))

        // Filter by instrument=ukulele
        val ukuRes = httpGet("/api/feedback?instrument=ukulele").json()
        assertEquals(2, ukuRes.getInt("count"))
        assertEquals(4, ukuRes.getInt("totalCount"))
        assertEquals(4.5, ukuRes.getJSONObject("summary").getDouble("averageRating"), 0.001)

        // Filter by level=2
        val lvl2Res = httpGet("/api/feedback?level=2").json()
        assertEquals(2, lvl2Res.getInt("count"))
        assertEquals(4.0, lvl2Res.getJSONObject("summary").getDouble("averageRating"), 0.001)

        // Filter by lessonId & partId
        val partRes = httpGet("/api/feedback?lessonId=uku_l1_2&partId=uku_l1_2_p2").json()
        assertEquals(1, partRes.getInt("count"))
        assertEquals("fb_2", partRes.getJSONArray("entries").getJSONObject(0).getString("id"))

        // GET /api/feedback/export -> attachment Content-Disposition + valid structured JSON
        val exportRes = httpGet("/api/feedback/export")
        assertEquals(200, exportRes.status)
        assertTrue(exportRes.contentType.contains("application/json"))
        assertEquals("attachment; filename=\"learn_music_feedback.json\"", exportRes.contentDisposition)
        val exportJson = exportRes.json()
        assertTrue(exportJson.getBoolean("ok"))
        assertEquals(4, exportJson.getInt("count"))
        assertEquals(4, exportJson.getInt("totalCount"))
        assertTrue(exportJson.optString("exportedAt").endsWith("Z"))
        assertEquals(4.33, exportJson.getJSONObject("summary").getDouble("averageRating"), 0.001)

        // HEAD /api/feedback/export succeeds without body
        val headExport = httpGet("/api/feedback/export", method = "HEAD")
        assertEquals(200, headExport.status)
        assertEquals("attachment; filename=\"learn_music_feedback.json\"", headExport.contentDisposition)
        assertTrue(headExport.contentLength > 0L)
        assertEquals(0, headExport.body.size)
    }

    @Test
    fun persistsAtomicallyAndStaysIsolatedFromAllFourAcousticDatasets() {
        val postRes = httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_persist_1")
                .put("instrument", "guitar")
                .put("levelNumber", 1)
                .put("lessonId", "gtr_l1_3")
                .put("partId", "gtr_l1_3_p3")
                .put("rating", 5)
                .put("comment", "Atomic persistence verified")
                .toString()
        )
        assertEquals(200, postRes.status)

        // Confirm file written atomically with zero stray *.tmp files
        assertTrue(dataStore.feedbackLogFile.exists())
        val leftoverTmps = dataStore.feedbackDir.listFiles { f -> f.name.endsWith(".tmp") }.orEmpty()
        assertEquals(0, leftoverTmps.size)

        // Reset all 4 acoustic datasets and verify feedback store is 100% untouched
        dataStore.resetDataset("piano")
        dataStore.resetDataset("ukulele")
        dataStore.resetDataset("guitar")
        dataStore.resetDataset("vocal")

        // Reload via a brand-new AppDataStore instance pointing to the same baseDir
        val reloadedStore = AppDataStore(baseDir = appFilesDir)
        val reloaded = reloadedStore.listFeedback()
        assertEquals(1, reloaded.getInt("totalCount"))
        assertEquals("fb_persist_1", reloaded.getJSONArray("entries").getJSONObject(0).getString("id"))
        assertEquals("Atomic persistence verified", reloaded.getJSONArray("entries").getJSONObject(0).getString("comment"))
    }

    @Test
    fun inventoriesL1L2BackingTracksAndStreamsRange206() {
        val packsRes = httpGet("/api/backing/packs")
        assertEquals(200, packsRes.status)
        val json = packsRes.json()
        assertEquals(2, json.getInt("total_l1_l2"))
        assertEquals(2, json.getInt("total_curriculum_tracks"))
        val l1l2 = json.getJSONArray("l1_l2")
        assertEquals("frere_jacques_uku_band.m4a", l1l2.getJSONObject(0).getString("filename"))
        assertEquals("/audio_backing/l1_l2/frere_jacques_uku_band.m4a", l1l2.getJSONObject(0).getString("url"))
        assertEquals("audio/mp4", l1l2.getJSONObject(0).getString("mimeType"))
        assertEquals(l1L2BandBytes.size.toLong(), l1l2.getJSONObject(0).getLong("sizeBytes"))

        // Verify 64 KB chunk-straddling Range 206 on /audio_backing/l1_l2/*.m4a
        val rangeRes = httpGet(
            "/audio_backing/l1_l2/frere_jacques_uku_band.m4a",
            rangeHeader = "bytes=60000-130000"
        )
        assertEquals(206, rangeRes.status)
        assertEquals("audio/mp4", rangeRes.contentType)
        assertEquals("bytes", rangeRes.acceptRanges)
        assertEquals("bytes 60000-130000/${l1L2BandBytes.size}", rangeRes.contentRange)
        assertArrayEquals(l1L2BandBytes.copyOfRange(60000, 130001), rangeRes.body)

        // Invalid range -> HTTP 416
        val badRange = httpGet(
            "/audio_backing/l1_l2/frere_jacques_uku_band.m4a",
            rangeHeader = "bytes=999999-"
        )
        assertEquals(416, badRange.status)
    }
}
