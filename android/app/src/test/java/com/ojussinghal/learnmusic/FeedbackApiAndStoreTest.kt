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
        // Seed 4 entries across instruments and levels (no Thread.sleep needed; deterministic (timestamp, id) tie-breaker)
        assertEquals(
            200,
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
            ).status
        )
        assertEquals(
            200,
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
            ).status
        )
        assertEquals(
            200,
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
            ).status
        )
        assertEquals(
            200,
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
            ).status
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
    fun preservesFeedbackRoundAndClearedAtAcrossQueriesAndSaves() {
        val clearedIso = "2026-12-09T16:00:00.000Z"
        dataStore.feedbackLogFile.writeText(
            JSONObject()
                .put("version", 1)
                .put("round", 2)
                .put("clearedAt", clearedIso)
                .put("updatedAt", clearedIso)
                .put("entries", JSONArray())
                .toString(2),
            Charsets.UTF_8
        )

        val emptyGet = httpGet("/api/feedback")
        assertEquals(200, emptyGet.status)
        val emptyJson = emptyGet.json()
        assertEquals(2, emptyJson.getInt("round"))
        assertEquals(clearedIso, emptyJson.getString("clearedAt"))
        assertEquals(0, emptyJson.getInt("count"))
        assertEquals(0, emptyJson.getInt("totalCount"))

        val exportBefore = httpGet("/api/feedback/export").json()
        assertEquals(2, exportBefore.getInt("round"))
        assertEquals(clearedIso, exportBefore.getString("clearedAt"))

        val postRes = httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_r2_1")
                .put("instrument", "ukulele")
                .put("levelNumber", 1)
                .put("lessonId", "uku_l1_lesson_1")
                .put("partId", "uku_l1_1_p1")
                .put("rating", 5)
                .put("comment", "Round 2 open strings feel great!")
                .toString()
        )
        assertEquals(200, postRes.status)
        val postJson = postRes.json()
        assertEquals(2, postJson.getInt("round"))
        assertEquals(clearedIso, postJson.getString("clearedAt"))
        assertEquals(1, postJson.getInt("totalCount"))

        val afterGet = httpGet("/api/feedback").json()
        assertEquals(2, afterGet.getInt("round"))
        assertEquals(clearedIso, afterGet.getString("clearedAt"))
        assertEquals(1, afterGet.getInt("totalCount"))
        assertEquals("fb_r2_1", afterGet.getJSONArray("entries").getJSONObject(0).getString("id"))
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

    @Test
    fun sortsFeedbackDeterministicallyByTimestampThenIdAndRecoversCorruptLog() {
        val sameTs = "2026-12-07T12:00:00.000Z"
        val seededEntries = JSONArray()
        for ((id, rating) in listOf("fb_b" to 3, "fb_z" to 5, "fb_a" to 4, "fb_m" to 4)) {
            seededEntries.put(
                JSONObject()
                    .put("id", id)
                    .put("timestamp", sameTs)
                    .put("updatedAt", sameTs)
                    .put("instrument", "piano")
                    .put("levelNumber", 1)
                    .put("rating", rating)
                    .put("tags", JSONArray())
                    .put("comment", "Same-millisecond entry $id")
                    .put("sessionMetrics", JSONObject())
            )
        }
        dataStore.feedbackLogFile.writeText(
            JSONObject()
                .put("version", 1)
                .put("updatedAt", sameTs)
                .put("entries", seededEntries)
                .toString(2),
            Charsets.UTF_8
        )

        val listed = dataStore.listFeedback()
        val listedIds = (0 until listed.getJSONArray("entries").length()).map {
            listed.getJSONArray("entries").getJSONObject(it).getString("id")
        }
        assertEquals(listOf("fb_z", "fb_m", "fb_b", "fb_a"), listedIds)

        val exported = dataStore.exportFeedback()
        val exportedIds = (0 until exported.getJSONArray("entries").length()).map {
            exported.getJSONArray("entries").getJSONObject(it).getString("id")
        }
        assertEquals(listOf("fb_z", "fb_m", "fb_b", "fb_a"), exportedIds)

        // Rating-only payload with `level` alias succeeds; non-string comment rejects with 400
        val ratingOnly = httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("id", "fb_rating_only")
                .put("instrument", "vocal")
                .put("level", 3)
                .put("rating", 5)
                .toString()
        )
        assertEquals(200, ratingOnly.status)
        assertEquals(3, ratingOnly.json().getJSONObject("entry").getInt("levelNumber"))
        assertEquals("", ratingOnly.json().getJSONObject("entry").getString("comment"))

        val badCommentType = httpPostJson(
            "/api/feedback",
            JSONObject()
                .put("instrument", "piano")
                .put("rating", 4)
                .put("comment", 12345)
                .toString()
        )
        assertEquals(400, badCommentType.status)

        // Corrupt feedback_log.json recovers cleanly to empty list and accepts new writes
        dataStore.feedbackLogFile.writeText("{corrupt json!!!", Charsets.UTF_8)
        val recoveredEmpty = dataStore.listFeedback()
        assertEquals(0, recoveredEmpty.getInt("count"))
        assertEquals(0, recoveredEmpty.getInt("totalCount"))

        val postAfterCorrupt = dataStore.saveFeedback(
            JSONObject().put("id", "fb_after_corrupt").put("instrument", "piano").put("rating", 5)
        )
        assertTrue(postAfterCorrupt.getBoolean("ok"))
        assertEquals(1, postAfterCorrupt.getInt("totalCount"))
    }

    @Test
    fun handlesJsonObjectNullSafelyWithoutCreatingLiteralNullFiles() {
        // 1. saveSong with {"id": null} generates a safe auto-ID and NEVER writes "null.json"
        val nullIdSong = JSONObject()
            .put("id", JSONObject.NULL)
            .put("title", "Null ID Free Play")
            .put("bpm", 90)
            .put("notes", JSONArray())
        val savedId = dataStore.saveSong(nullIdSong)
        assertTrue("Expected generated song_ ID, got $savedId", savedId.startsWith("song_"))
        assertFalse("Must never write literal null.json", File(dataStore.songsDir, "null.json").exists())
        assertTrue(File(dataStore.songsDir, "$savedId.json").exists())

        // 2. saveSessionRecordingMeta with sessionId: null, partId: null falls through to songId
        val freePlayMeta = JSONObject()
            .put("instrument", "piano")
            .put("sessionId", JSONObject.NULL)
            .put("partId", JSONObject.NULL)
            .put("songId", "free_play_ballad")
            .put("pieceTitle", JSONObject.NULL)
            .put("completedAt", JSONObject.NULL)
            .put("sessionType", JSONObject.NULL)
        val metaResp = dataStore.saveSessionRecordingMeta(freePlayMeta)
        assertTrue(metaResp.getBoolean("success"))
        val entry = metaResp.getJSONObject("entry")
        assertEquals("free_play_ballad", entry.getString("sessionId"))
        assertEquals("free_play_ballad", entry.getString("pieceTitle"))
        assertEquals("song", entry.getString("sessionType"))
        assertFalse("completedAt must not be literal \"null\"", entry.getString("completedAt") == "null")
        assertFalse(File(dataStore.sessionRecordingsDir, "piano/null.json").exists())
        assertTrue(File(dataStore.sessionRecordingsDir, "piano/free_play_ballad.json").exists())

        // 3. saveDatasetSample with id: null and filename: null never writes "null.wav"
        val nullSampleResp = dataStore.saveDatasetSample(
            instrument = "piano",
            metadata = JSONObject().put("id", JSONObject.NULL).put("filename", JSONObject.NULL),
            audioBase64 = ""
        )
        assertTrue(nullSampleResp.getBoolean("success"))
        val savedFname = nullSampleResp.getString("filename")
        assertFalse("Must never produce null.wav", savedFname == "null.wav")
        assertTrue(savedFname.endsWith(".wav"))
    }

    @Test
    fun sanitizesDatasetFilenamesRejectsTraversalWritesAtomicallyAndFiltersFeedbackExport() {
        val samplePayload = ByteArray(48) { idx ->
            when (idx) {
                0 -> 'R'.code.toByte()
                1 -> 'I'.code.toByte()
                2 -> 'F'.code.toByte()
                3 -> 'F'.code.toByte()
                else -> (idx and 0xFF).toByte()
            }
        }
        val b64 = java.util.Base64.getEncoder().encodeToString(samplePayload)

        // 1. Adversarial filenames & data-URI base64 prefix stripping
        val adversarialNames = listOf(
            "../evil.wav",
            "../../etc/passwd",
            "..wav",
            ".",
            "..",
            "sub\\bad.wav",
            "   ",
            "step 09 (c4)!.wav"
        )
        for ((idx, rawName) in adversarialNames.withIndex()) {
            val stepId = "step_adv_$idx"
            val resp = dataStore.saveDatasetSample(
                instrument = "piano",
                metadata = JSONObject().put("id", stepId).put("filename", rawName),
                audioBase64 = "data:audio/wav;base64,$b64"
            )
            val savedName = resp.getString("filename")
            assertTrue("Expected .wav suffix for $rawName -> $savedName", savedName.endsWith(".wav"))
            assertFalse("Unexpected slash in $savedName", savedName.contains('/') || savedName.contains('\\'))
            assertFalse("Unexpected leading dot in $savedName", savedName.startsWith("."))
            val savedFile = dataStore.getSampleWavFile("piano", savedName)
            assertTrue("Expected saved file inside pianoSamplesDir for $savedName", savedFile != null && savedFile.exists())
            assertArrayEquals(samplePayload, savedFile!!.readBytes())
        }

        // Duplicate stepId upserts in place without creating duplicate manifest entries
        val countBeforeUpsert = dataStore.getDatasetSummary("piano").getInt("total_samples")
        dataStore.saveDatasetSample(
            instrument = "piano",
            metadata = JSONObject().put("id", "step_adv_0").put("filename", "pack..v2.wav"),
            audioBase64 = b64
        )
        assertEquals(countBeforeUpsert, dataStore.getDatasetSummary("piano").getInt("total_samples"))

        // 2. getSampleWavFile & getSessionRecordingWavFile traversal rejection (while allowing pack..v2.wav)
        assertTrue(dataStore.getSampleWavFile("piano", "pack..v2.wav") != null)
        for (bad in listOf("", ".", "..", "../manifest.json", "sub/pack..v2.wav", "sub\\pack..v2.wav", "pack..v2.wav\u0000.txt")) {
            assertEquals("Expected null for unsafe sample lookup '$bad'", null, dataStore.getSampleWavFile("piano", bad))
            assertEquals("Expected null for unsafe session lookup '$bad'", null, dataStore.getSessionRecordingWavFile("piano", bad))
        }

        // saveBackingPackFile rejects traversal / unsafe pack IDs
        for ((packId, relPath) in listOf(
            "../escape" to "audio.m4a",
            ".hidden" to "audio.m4a",
            "valid_pack" to "../escape.m4a",
            "valid_pack" to "a/../../escape.m4a",
            "valid_pack" to "sub\\evil.m4a",
            "valid_pack" to "./dot.m4a"
        )) {
            var threw = false
            try {
                dataStore.saveBackingPackFile(packId, relPath, ByteArray(4))
            } catch (_: IllegalArgumentException) {
                threw = true
            }
            assertTrue("Expected IllegalArgumentException for saveBackingPackFile($packId, $relPath)", threw)
        }

        // 3. Atomic writes leave zero stray *.tmp files across all AppDataStore directories
        dataStore.saveSessionRecordingAudio("piano", "atomic_sess", samplePayload)
        dataStore.saveSessionRecordingMeta(JSONObject().put("instrument", "piano").put("sessionId", "atomic_sess"))
        dataStore.saveSong(JSONObject().put("id", "atomic_song").put("title", "Atomic Song").put("notes", JSONArray()))
        val dirsToCheck = listOf(
            dataStore.songsDir,
            dataStore.pianoDatasetDir,
            dataStore.pianoSamplesDir,
            dataStore.sessionRecordingsDir,
            File(dataStore.sessionRecordingsDir, "piano"),
            dataStore.backingCacheDir,
            dataStore.feedbackDir
        )
        for (dir in dirsToCheck) {
            val tmps = dir.listFiles { f -> f.name.endsWith(".tmp") }.orEmpty()
            assertEquals("Stray .tmp files in ${dir.name}", 0, tmps.size)
        }

        // 4. Query-filtered GET /api/feedback/export preserves attachment filename & recomputes subset summary
        assertEquals(
            200,
            httpPostJson(
                "/api/feedback",
                JSONObject()
                    .put("id", "exp_1")
                    .put("instrument", "ukulele")
                    .put("levelNumber", 1)
                    .put("lessonId", "uku_l1_1")
                    .put("partId", "uku_l1_1_p1")
                    .put("rating", 5)
                    .toString()
            ).status
        )
        assertEquals(
            200,
            httpPostJson(
                "/api/feedback",
                JSONObject()
                    .put("id", "exp_2")
                    .put("instrument", "guitar")
                    .put("levelNumber", 2)
                    .put("lessonId", "gtr_l2_1")
                    .put("partId", "gtr_l2_1_p2")
                    .put("rating", 3)
                    .toString()
            ).status
        )
        assertEquals(
            200,
            httpPostJson(
                "/api/feedback",
                JSONObject()
                    .put("id", "exp_3")
                    .put("instrument", "ukulele")
                    .put("levelNumber", 2)
                    .put("lessonId", "uku_l2_1")
                    .put("partId", "uku_l2_1_p1")
                    .put("rating", 4)
                    .toString()
            ).status
        )

        val filteredInst = httpGet("/api/feedback/export?instrument=ukulele")
        assertEquals(200, filteredInst.status)
        assertEquals("attachment; filename=\"learn_music_feedback.json\"", filteredInst.contentDisposition)
        val filteredInstJson = filteredInst.json()
        assertEquals(2, filteredInstJson.getInt("count"))
        assertEquals(3, filteredInstJson.getInt("totalCount"))
        assertEquals(4.5, filteredInstJson.getJSONObject("summary").getDouble("averageRating"), 0.001)
        assertTrue(filteredInstJson.optString("exportedAt").endsWith("Z"))

        val filteredBlankFallback = httpGet("/api/feedback/export?level=&levelNumber=2&instrument=guitar")
        assertEquals(200, filteredBlankFallback.status)
        assertEquals("attachment; filename=\"learn_music_feedback.json\"", filteredBlankFallback.contentDisposition)
        val fbJson = filteredBlankFallback.json()
        assertEquals(1, fbJson.getInt("count"))
        assertEquals(3, fbJson.getInt("totalCount"))
        assertEquals("exp_2", fbJson.getJSONArray("entries").getJSONObject(0).getString("id"))
        assertEquals(3.0, fbJson.getJSONObject("summary").getDouble("averageRating"), 0.001)
    }

    @Test
    fun enforcesSessionLruEvictionNonFiniteDoublesReservedMetricsCorruptBackupAndStartupTmpSweep() {
        // 1. sanitizeSessionMetrics rejects invalid types for reserved keys (cannot leak through extra-keys loop)
        val metricsPayload = JSONObject()
            .put("id", "fb_reserved_metrics")
            .put("instrument", "piano")
            .put("rating", 4)
            .put(
                "sessionMetrics",
                JSONObject()
                    .put("stars", 2.5)
                    .put(" stars ", 2.5)
                    .put("completed", "yes")
                    .put("accuracy", "not_a_number")
                    .put("tempoMultiplier", "Infinity")
                    .put("practiceMode", 12345)
                    .put("playAlongEnabled", "true")
                    .put("backingEnabled", 1)
                    .put("vocalEnabled", "false")
                    .put("customMetric", 77)
            )
        val metricsRes = httpPostJson("/api/feedback", metricsPayload.toString())
        assertEquals(200, metricsRes.status)
        val cleanedMetrics = metricsRes.json().getJSONObject("entry").getJSONObject("sessionMetrics")
        assertFalse("Invalid float stars must be rejected", cleanedMetrics.has("stars"))
        assertFalse("Invalid string completed must be rejected", cleanedMetrics.has("completed"))
        assertFalse("Invalid string accuracy must be rejected", cleanedMetrics.has("accuracy"))
        assertFalse("Invalid string tempoMultiplier must be rejected", cleanedMetrics.has("tempoMultiplier"))
        assertFalse("Invalid int practiceMode must be rejected", cleanedMetrics.has("practiceMode"))
        assertFalse("Invalid string playAlongEnabled must be rejected", cleanedMetrics.has("playAlongEnabled"))
        assertFalse("Invalid int backingEnabled must be rejected", cleanedMetrics.has("backingEnabled"))
        assertFalse("Invalid string vocalEnabled must be rejected", cleanedMetrics.has("vocalEnabled"))
        assertEquals(77, cleanedMetrics.getInt("customMetric"))

        // 2. Non-finite Double strings ("NaN", "Infinity", "-Infinity") in saveSessionRecordingMeta fall back safely
        val nonFiniteMeta = JSONObject()
            .put("instrument", "piano")
            .put("sessionId", "nan_safe_session")
            .put("playback", JSONObject().put("tempoMultiplier", "NaN"))
            .put("accuracyBreakdown", JSONObject().put("accuracy", "Infinity"))
            .put("audio", JSONObject().put("durationSec", "-Infinity"))
        val nfResp = httpPostJson("/api/sessions/recording/meta", nonFiniteMeta.toString())
        assertEquals(200, nfResp.status)
        val nfEntry = nfResp.json().getJSONObject("entry")
        assertEquals(1.0, nfEntry.getDouble("tempoMultiplier"), 1e-6)
        assertEquals(0.0, nfEntry.getDouble("accuracy"), 1e-6)
        assertEquals(0.0, nfEntry.getDouble("durationSec"), 1e-6)

        // 3. listSessionRecordings re-sorts out-of-order index.json newest-first on read
        dataStore.sessionIndexFile.writeText(
            JSONObject()
                .put(
                    "recordings",
                    JSONArray()
                        .put(JSONObject().put("key", "piano:old").put("instrument", "piano").put("sessionId", "old").put("completedAt", "2026-01-01T00:00:01Z"))
                        .put(JSONObject().put("key", "piano:newest").put("instrument", "piano").put("sessionId", "newest").put("completedAt", "2026-01-01T00:00:09Z"))
                        .put(JSONObject().put("key", "piano:mid").put("instrument", "piano").put("sessionId", "mid").put("completedAt", "2026-01-01T00:00:05Z"))
                )
                .put("updated_at", "2026-01-01T00:00:09Z")
                .toString(2),
            Charsets.UTF_8
        )
        val sortedList = dataStore.listSessionRecordings("piano").getJSONArray("recordings")
        assertEquals(3, sortedList.length())
        assertEquals("newest", sortedList.getJSONObject(0).getString("sessionId"))
        assertEquals("mid", sortedList.getJSONObject(1).getString("sessionId"))
        assertEquals("old", sortedList.getJSONObject(2).getString("sessionId"))

        // 4. Corrupt JSON recovery creates .corrupt.bak backups BEFORE overwriting (feedback, manifest, session index)
        val corruptFeedbackText = "{broken_feedback!!!"
        dataStore.feedbackLogFile.writeText(corruptFeedbackText, Charsets.UTF_8)
        assertTrue(dataStore.saveFeedback(JSONObject().put("id", "fb_bak_test").put("instrument", "piano").put("rating", 5)).getBoolean("ok"))
        val fbBak = File(dataStore.feedbackDir, "feedback_log.json.corrupt.bak")
        assertTrue("Expected feedback_log.json.corrupt.bak", fbBak.exists())
        assertEquals(corruptFeedbackText, fbBak.readText(Charsets.UTF_8))

        val corruptManifestText = "{broken_manifest!!!"
        dataStore.pianoManifestFile.writeText(corruptManifestText, Charsets.UTF_8)
        assertTrue(dataStore.saveDatasetSample("piano", JSONObject().put("id", "bak_step"), "").getBoolean("success"))
        val manifestBak = File(dataStore.pianoDatasetDir, "manifest.json.corrupt.bak")
        assertTrue("Expected manifest.json.corrupt.bak", manifestBak.exists())
        assertEquals(corruptManifestText, manifestBak.readText(Charsets.UTF_8))

        val corruptIndexText = "{broken_index!!!"
        dataStore.sessionIndexFile.writeText(corruptIndexText, Charsets.UTF_8)
        assertTrue(dataStore.saveSessionRecordingMeta(JSONObject().put("instrument", "piano").put("sessionId", "bak_sess")).getBoolean("success"))
        val idxBak = File(dataStore.sessionRecordingsDir, "index.json.corrupt.bak")
        assertTrue("Expected index.json.corrupt.bak", idxBak.exists())
        assertEquals(corruptIndexText, idxBak.readText(Charsets.UTF_8))

        // 5. Startup *.tmp sweep cleans orphaned temp files on AppDataStore initialization
        val sweepBase = tempFolder.newFolder("tmp_sweep_store")
        val strayTmp1 = File(File(sweepBase, "learning_feedback").apply { mkdirs() }, "feedback_log.json.99.tmp").apply { writeText("partial") }
        val strayTmp2 = File(File(sweepBase, "audio_dataset/samples").apply { mkdirs() }, "step_01.wav.42.tmp").apply { writeText("partial") }
        val strayTmp3 = File(File(sweepBase, "session_recordings/piano").apply { mkdirs() }, "s1.wav.7.tmp").apply { writeText("partial") }
        AppDataStore(baseDir = sweepBase)
        assertFalse("Startup sweep must delete stray feedback .tmp", strayTmp1.exists())
        assertFalse("Startup sweep must delete stray dataset .tmp", strayTmp2.exists())
        assertFalse("Startup sweep must delete stray session .tmp", strayTmp3.exists())

        // 6. LRU session recording eviction cap (default 200 MB, tested with small 12 KB cap)
        val lruBase = tempFolder.newFolder("lru_cap_store")
        val lruStore = AppDataStore(baseDir = lruBase, maxSessionRecordingsBytes = 12_000L)
        fun makeRiffWav(size: Int): ByteArray = ByteArray(size) { i ->
            when (i) {
                0 -> 'R'.code.toByte()
                1 -> 'I'.code.toByte()
                2 -> 'F'.code.toByte()
                3 -> 'F'.code.toByte()
                else -> (i and 0xFF).toByte()
            }
        }
        val wav4k = makeRiffWav(4_000)

        lruStore.saveSessionRecordingAudio("piano", "s1", wav4k)
        lruStore.saveSessionRecordingMeta(JSONObject().put("instrument", "piano").put("sessionId", "s1").put("completedAt", "2026-01-01T00:00:01Z"))
        lruStore.saveSessionRecordingAudio("piano", "s2", wav4k)
        lruStore.saveSessionRecordingMeta(JSONObject().put("instrument", "piano").put("sessionId", "s2").put("completedAt", "2026-01-01T00:00:02Z"))

        // Plant a stale orphaned .wav (no index entry)
        val orphanWav = File(File(lruStore.sessionRecordingsDir, "piano"), "orphan_stale.wav").apply {
            writeBytes(wav4k)
            setLastModified(System.currentTimeMillis() - 60_000L)
        }
        assertTrue(orphanWav.exists())

        // Saving s3 pushes over 12 KB -> prunes orphan_stale.wav first, then evicts oldest indexed s1, preserving s2 & s3
        lruStore.saveSessionRecordingAudio("piano", "s3", wav4k)
        lruStore.saveSessionRecordingMeta(JSONObject().put("instrument", "piano").put("sessionId", "s3").put("completedAt", "2026-01-01T00:00:03Z"))

        assertFalse("Stale orphan WAV must be pruned when over budget", orphanWav.exists())
        assertFalse("Oldest indexed WAV s1 must be evicted", File(lruStore.sessionRecordingsDir, "piano/s1.wav").exists())
        assertFalse("Oldest indexed JSON s1 must be evicted", File(lruStore.sessionRecordingsDir, "piano/s1.json").exists())
        assertTrue("Newer s2 WAV must remain", File(lruStore.sessionRecordingsDir, "piano/s2.wav").exists())
        assertTrue("Current s3 WAV must remain", File(lruStore.sessionRecordingsDir, "piano/s3.wav").exists())

        val remainingRecs = lruStore.listSessionRecordings("piano").getJSONArray("recordings")
        assertEquals(2, remainingRecs.length())
        assertEquals("s3", remainingRecs.getJSONObject(0).getString("sessionId"))
        assertEquals("s2", remainingRecs.getJSONObject(1).getString("sessionId"))

        // Currently-written session is NEVER deleted even if larger than the cap itself
        val wav15k = makeRiffWav(15_000)
        lruStore.saveSessionRecordingAudio("piano", "s4_huge", wav15k)
        assertTrue("Currently-written WAV must never be self-evicted", File(lruStore.sessionRecordingsDir, "piano/s4_huge.wav").exists())
        assertFalse("Older s2 must be evicted to make room", File(lruStore.sessionRecordingsDir, "piano/s2.wav").exists())
        assertFalse("Older s3 must be evicted to make room", File(lruStore.sessionRecordingsDir, "piano/s3.wav").exists())
    }
}
