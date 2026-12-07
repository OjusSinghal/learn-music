package com.ojussinghal.learnmusic

import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.Socket
import java.net.URL
import java.util.concurrent.atomic.AtomicInteger

class LocalAppServerRangeAndMediaTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private lateinit var appFilesDir: File
    private lateinit var staticRootDir: File
    private lateinit var dataStore: AppDataStore
    private lateinit var server: LocalAppServer

    private lateinit var demoM4aBytes: ByteArray
    private lateinit var compressedFallbackBytes: ByteArray
    private lateinit var soundfontSf3Bytes: ByteArray
    private lateinit var wasmBytes: ByteArray
    private lateinit var packAudioBytes: ByteArray

    private fun deterministicBytes(size: Int, seed: Int): ByteArray {
        val out = ByteArray(size)
        for (i in 0 until size) {
            out[i] = (((i * 31) + seed) and 0xFF).toByte()
        }
        return out
    }

    @Before
    fun setUp() {
        appFilesDir = tempFolder.newFolder("app_files")
        staticRootDir = tempFolder.newFolder("static_www")

        // Create multi-chunk payloads (> 128 KB) spanning multiple 64 KB streaming buffers
        demoM4aBytes = deterministicBytes(160_000, seed = 17)
        compressedFallbackBytes = deterministicBytes(150_000, seed = 43)
        soundfontSf3Bytes = deterministicBytes(140_000, seed = 71)
        wasmBytes = byteArrayOf(0x00, 0x61, 0x73, 0x6D, 0x01, 0x00, 0x00, 0x00) + deterministicBytes(2048, seed = 99)
        packAudioBytes = deterministicBytes(155_000, seed = 113)

        // Populate simulated bundled assets (audio_backing/demos, assets/soundfonts, js/vendor, index.html)
        File(staticRootDir, "index.html").writeText("<!doctype html><html><body>Learn Music</body></html>", Charsets.UTF_8)
        File(staticRootDir, "audio_backing/demos").apply { mkdirs() }
        File(staticRootDir, "audio_backing/demos/demo_uku_never_again_vocal.m4a").writeBytes(demoM4aBytes)
        File(staticRootDir, "audio_backing/demos/demo_gtr_sol_de_verano_vocal.opus").writeBytes(compressedFallbackBytes)
        File(staticRootDir, "assets/soundfonts").apply { mkdirs() }
        File(staticRootDir, "assets/soundfonts/studio_band.sf3").writeBytes(soundfontSf3Bytes)
        File(staticRootDir, "js/vendor/signalsmith_stretch").apply { mkdirs() }
        File(staticRootDir, "js/vendor/signalsmith_stretch/stretch.wasm").writeBytes(wasmBytes)
        File(staticRootDir, "js/vendor/signalsmith_stretch/SignalsmithStretch.mjs").writeText("export default {};", Charsets.UTF_8)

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

        // Seed a BYO/on-demand backing pack in backingCacheDir
        val manifestJson = JSONObject()
            .put("title", "Acoustic Campfire BYO")
            .put("source", "byo")
            .put("bpm", 92)
            .toString(2)
        dataStore.saveBackingPackFile("byo_campfire", "pack.json", manifestJson.toByteArray(Charsets.UTF_8))
        dataStore.saveBackingPackFile("byo_campfire", "vocal.m4a", packAudioBytes)
        dataStore.saveBackingPackFile("byo_campfire", "stems/band.webm", deterministicBytes(4096, seed = 55))

        // Wire staticAssetStreamOpener simulating BOTH openFd() known-length assets AND compressed unknown-length InputStream fallback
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
                } else if (rel.endsWith(".opus")) {
                    // Simulate compressed APK asset (totalLength = null, non-FileInputStream skip-and-copy fallback)
                    StaticAssetStream(totalLength = null) { offset ->
                        val raw: InputStream = ByteArrayInputStream(compressedFallbackBytes)
                        if (offset > 0L && !LocalAppServer.skipExact(raw, offset)) {
                            raw.close()
                            null
                        } else {
                            raw
                        }
                    }
                } else {
                    // Simulate uncompressed noCompress APK asset via openFd() (known exact length)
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
        val contentRange: String?,
        val acceptRanges: String?,
        val cacheControl: String?,
        val contentLength: Long,
        val body: ByteArray
    )

    private fun httpRequest(
        method: String,
        path: String,
        rangeHeader: String? = null
    ): HttpResult {
        val conn = (URL("${server.baseUrl}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 5_000
            readTimeout = 5_000
            if (rangeHeader != null) setRequestProperty("Range", rangeHeader)
        }
        val status = conn.responseCode
        val contentType = conn.contentType ?: ""
        val contentRange = conn.getHeaderField("Content-Range")
        val acceptRanges = conn.getHeaderField("Accept-Ranges")
        val cacheControl = conn.getHeaderField("Cache-Control")
        val contentLength = conn.getHeaderFieldLong("Content-Length", -1L)
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val body = if (method == "HEAD") ByteArray(0) else (stream?.use { it.readBytes() } ?: ByteArray(0))
        conn.disconnect()
        return HttpResult(status, contentType, contentRange, acceptRanges, cacheControl, contentLength, body)
    }

    private fun rawHttpStatus(rawTargetPath: String): Int {
        Socket("127.0.0.1", server.port).use { socket ->
            socket.soTimeout = 5_000
            val req = "GET $rawTargetPath HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"
            socket.getOutputStream().write(req.toByteArray(Charsets.US_ASCII))
            socket.getOutputStream().flush()
            val statusLine = socket.getInputStream().bufferedReader(Charsets.US_ASCII).readLine() ?: return -1
            return statusLine.split(" ").getOrNull(1)?.toIntOrNull() ?: -1
        }
    }

    @Test
    fun guessesAllCompressedAudioSoundfontAndWasmMimeTypes() {
        assertEquals("audio/mp4", LocalAppServer.guessMimeType("demo_uku_never_again_vocal.m4a"))
        assertEquals("audio/mpeg", LocalAppServer.guessMimeType("track.mp3"))
        assertEquals("audio/ogg", LocalAppServer.guessMimeType("vocal.opus"))
        assertEquals("audio/ogg", LocalAppServer.guessMimeType("vocal.ogg"))
        assertEquals("audio/webm", LocalAppServer.guessMimeType("band.webm"))
        assertEquals("audio/aac", LocalAppServer.guessMimeType("stem.aac"))
        assertEquals("application/octet-stream", LocalAppServer.guessMimeType("studio_band.sf3"))
        assertEquals("application/octet-stream", LocalAppServer.guessMimeType("bank.sf2"))
        assertEquals("application/wasm", LocalAppServer.guessMimeType("stretch.wasm"))
        assertEquals("application/javascript; charset=utf-8", LocalAppServer.guessMimeType("SignalsmithStretch.mjs"))

        // Verify live HTTP headers on static & cached media assets
        val m4aRes = httpRequest("HEAD", "/audio_backing/demos/demo_uku_never_again_vocal.m4a")
        assertEquals(200, m4aRes.status)
        assertEquals("audio/mp4", m4aRes.contentType)
        assertEquals("bytes", m4aRes.acceptRanges)
        assertEquals(LocalAppServer.IMMUTABLE_CACHE_CONTROL, m4aRes.cacheControl)
        assertEquals(demoM4aBytes.size.toLong(), m4aRes.contentLength)

        val sf3Res = httpRequest("HEAD", "/assets/soundfonts/studio_band.sf3")
        assertEquals(200, sf3Res.status)
        assertEquals("application/octet-stream", sf3Res.contentType)
        assertEquals(LocalAppServer.IMMUTABLE_CACHE_CONTROL, sf3Res.cacheControl)

        val wasmRes = httpRequest("GET", "/js/vendor/signalsmith_stretch/stretch.wasm")
        assertEquals(200, wasmRes.status)
        assertEquals("application/wasm", wasmRes.contentType)
        assertEquals(LocalAppServer.IMMUTABLE_CACHE_CONTROL, wasmRes.cacheControl)
        assertArrayEquals(wasmBytes, wasmRes.body)

        val webmRes = httpRequest("HEAD", "/audio_packs/byo_campfire/stems/band.webm")
        assertEquals(200, webmRes.status)
        assertEquals("audio/webm", webmRes.contentType)
        assertEquals(LocalAppServer.IMMUTABLE_CACHE_CONTROL, webmRes.cacheControl)

        val htmlRes = httpRequest("GET", "/index.html")
        assertEquals(200, htmlRes.status)
        assertTrue(htmlRes.cacheControl?.contains("no-cache") == true)
    }

    @Test
    fun streamsRange206AndRejectsInvalidRange416AcrossStaticAndCachedAssets() {
        // 1. Static uncompressed asset (openFd-style known length) — bounded, open-ended, multi-chunk & 416
        val bounded = httpRequest("GET", "/audio_backing/demos/demo_uku_never_again_vocal.m4a", "bytes=0-1023")
        assertEquals(206, bounded.status)
        assertEquals("audio/mp4", bounded.contentType)
        assertEquals("bytes", bounded.acceptRanges)
        assertEquals("bytes 0-1023/${demoM4aBytes.size}", bounded.contentRange)
        assertEquals(1024L, bounded.contentLength)
        assertArrayEquals(demoM4aBytes.copyOfRange(0, 1024), bounded.body)

        val openEnded = httpRequest("GET", "/audio_backing/demos/demo_uku_never_again_vocal.m4a", "bytes=512-")
        assertEquals(206, openEnded.status)
        assertEquals("bytes 512-${demoM4aBytes.size - 1}/${demoM4aBytes.size}", openEnded.contentRange)
        assertArrayEquals(demoM4aBytes.copyOfRange(512, demoM4aBytes.size), openEnded.body)

        // Straddle 64 KB chunk boundary
        val crossChunk = httpRequest("GET", "/assets/soundfonts/studio_band.sf3", "bytes=65000-135000")
        assertEquals(206, crossChunk.status)
        assertEquals("bytes 65000-135000/${soundfontSf3Bytes.size}", crossChunk.contentRange)
        assertArrayEquals(soundfontSf3Bytes.copyOfRange(65000, 135001), crossChunk.body)

        // 2. Compressed APK asset fallback (totalLength = null, streamed skip-and-copy across > 128 KB)
        val compBounded = httpRequest("GET", "/audio_backing/demos/demo_gtr_sol_de_verano_vocal.opus", "bytes=0-1023")
        assertEquals(206, compBounded.status)
        assertEquals("audio/ogg", compBounded.contentType)
        assertEquals("bytes 0-1023/${compressedFallbackBytes.size}", compBounded.contentRange)
        assertArrayEquals(compressedFallbackBytes.copyOfRange(0, 1024), compBounded.body)

        val compMid = httpRequest("GET", "/audio_backing/demos/demo_gtr_sol_de_verano_vocal.opus", "bytes=70000-")
        assertEquals(206, compMid.status)
        assertEquals("bytes 70000-${compressedFallbackBytes.size - 1}/${compressedFallbackBytes.size}", compMid.contentRange)
        assertArrayEquals(compressedFallbackBytes.copyOfRange(70000, compressedFallbackBytes.size), compMid.body)

        // 3. Cached/BYO audio pack inside AppDataStore.backingCacheDir (/audio_packs/<pack_id>/<file>)
        val packSlice = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", "bytes=0-1023")
        assertEquals(206, packSlice.status)
        assertEquals("audio/mp4", packSlice.contentType)
        assertEquals("bytes 0-1023/${packAudioBytes.size}", packSlice.contentRange)
        assertArrayEquals(packAudioBytes.copyOfRange(0, 1024), packSlice.body)

        val packOpen = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", "bytes=512-")
        assertEquals(206, packOpen.status)
        assertEquals("bytes 512-${packAudioBytes.size - 1}/${packAudioBytes.size}", packOpen.contentRange)
        assertArrayEquals(packAudioBytes.copyOfRange(512, packAudioBytes.size), packOpen.body)

        val packSuffix = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", "bytes=-256")
        assertEquals(206, packSuffix.status)
        assertEquals("bytes ${packAudioBytes.size - 256}-${packAudioBytes.size - 1}/${packAudioBytes.size}", packSuffix.contentRange)
        assertArrayEquals(packAudioBytes.copyOfRange(packAudioBytes.size - 256, packAudioBytes.size), packSuffix.body)

        // 4. Invalid / unsatisfiable ranges -> HTTP 416 Range Not Satisfiable
        for (badRange in listOf("bytes=999999-", "bytes=500-100", "bytes=-0", "bytes=abc-def", "bytes=-")) {
            val resStatic = httpRequest("GET", "/audio_backing/demos/demo_uku_never_again_vocal.m4a", badRange)
            assertEquals("Expected 416 on static asset for $badRange", 416, resStatic.status)
            assertEquals("bytes */${demoM4aBytes.size}", resStatic.contentRange)

            val resPack = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", badRange)
            assertEquals("Expected 416 on backing pack for $badRange", 416, resPack.status)
            assertEquals("bytes */${packAudioBytes.size}", resPack.contentRange)
        }
    }

    @Test
    fun servesBackingPacksInventoryParityAndIsolatesFromDatasetResets() {
        val res = httpRequest("GET", "/api/backing/packs")
        assertEquals(200, res.status)
        assertTrue(res.contentType.contains("application/json"))

        val json = JSONObject(res.body.decodeToString())
        assertEquals(2, json.getInt("total_demos"))
        val demos = json.getJSONArray("demos")
        assertEquals(2, demos.length())
        assertEquals("demo_gtr_sol_de_verano_vocal.opus", demos.getJSONObject(0).getString("filename"))
        assertEquals("/audio_backing/demos/demo_gtr_sol_de_verano_vocal.opus", demos.getJSONObject(0).getString("url"))
        assertEquals("audio/ogg", demos.getJSONObject(0).getString("mimeType"))
        assertEquals(compressedFallbackBytes.size.toLong(), demos.getJSONObject(0).getLong("sizeBytes"))

        assertEquals("demo_uku_never_again_vocal.m4a", demos.getJSONObject(1).getString("filename"))
        assertEquals("/audio_backing/demos/demo_uku_never_again_vocal.m4a", demos.getJSONObject(1).getString("url"))
        assertEquals("audio/mp4", demos.getJSONObject(1).getString("mimeType"))
        assertEquals(demoM4aBytes.size.toLong(), demos.getJSONObject(1).getLong("sizeBytes"))

        val soundfonts = json.getJSONArray("soundfonts")
        assertEquals(1, soundfonts.length())
        assertEquals("studio_band.sf3", soundfonts.getJSONObject(0).getString("filename"))
        assertEquals("/assets/soundfonts/studio_band.sf3", soundfonts.getJSONObject(0).getString("url"))

        assertEquals(1, json.getInt("total_packs"))
        val packs = json.getJSONArray("packs")
        val pack = packs.getJSONObject(0)
        assertEquals("byo_campfire", pack.getString("id"))
        assertEquals("Acoustic Campfire BYO", pack.getString("title"))
        assertEquals("byo", pack.getString("source"))
        assertEquals(3, pack.getInt("fileCount"))
        assertNotNull(pack.optJSONObject("manifest"))
        assertEquals(dataStore.backingCacheDir.absolutePath, json.getString("packs_dir"))

        // Verify strict isolation: resetting all 4 acoustic datasets NEVER touches backing_cache/
        dataStore.resetDataset("piano")
        dataStore.resetDataset("ukulele")
        dataStore.resetDataset("guitar")
        dataStore.resetDataset("vocal")

        val afterReset = JSONObject(httpRequest("GET", "/api/backing/packs").body.decodeToString())
        assertEquals(1, afterReset.getInt("total_packs"))
        assertEquals(200, httpRequest("HEAD", "/audio_packs/byo_campfire/vocal.m4a").status)
    }

    @Test
    fun rejectsPathTraversalAcrossStaticAndBackingPackRoutes() {
        val secretFile = File(appFilesDir, "secret.txt").apply { writeText("DO_NOT_LEAK", Charsets.UTF_8) }
        assertTrue(secretFile.exists())

        // AppDataStore path-traversal guards
        assertNull(dataStore.resolveBackingPackFile("../secret.txt"))
        assertNull(dataStore.resolveBackingPackFile("byo_campfire/../../secret.txt"))
        assertNull(dataStore.resolveBackingPackFile("byo_campfire\\..\\secret.txt"))
        assertNull(dataStore.resolveBackingPackFile("single_segment.m4a"))

        // Live HTTP raw-wire path-traversal guards
        val attackPaths = listOf(
            "/../secret.txt",
            "/audio_packs/../secret.txt",
            "/audio_packs/byo_campfire/../../secret.txt",
            "/audio_packs/%2e%2e/secret.txt",
            "/audio_packs/byo_campfire/%2e%2e/%2e%2e/secret.txt",
            "/audio_backing/../index.html",
            "/assets/soundfonts/../../index.html",
            "/js/vendor/../../index.html"
        )
        for (attack in attackPaths) {
            val status = rawHttpStatus(attack)
            assertEquals("Expected 403 Forbidden for traversal path $attack", 403, status)
        }
    }

    @Test
    fun recognizesPackManifestJsonAlongsideLegacyManifestNames() {
        // 1. Canonical pack_manifest.json written by tools/import_byo_song.py
        val canonicalManifest = JSONObject()
            .put("title", "BYO Imported Song")
            .put("source", "import_byo_song")
            .put("bpm", 104)
            .toString(2)
        dataStore.saveBackingPackFile("byo_imported", "pack_manifest.json", canonicalManifest.toByteArray(Charsets.UTF_8))
        dataStore.saveBackingPackFile("byo_imported", "band.m4a", deterministicBytes(4096, seed = 11))

        // 2. Fallback manifest.json
        val fallbackManifest = JSONObject()
            .put("title", "Legacy Manifest Song")
            .put("source", "manifest_fallback")
            .toString(2)
        dataStore.saveBackingPackFile("byo_manifest", "manifest.json", fallbackManifest.toByteArray(Charsets.UTF_8))
        dataStore.saveBackingPackFile("byo_manifest", "vocal.m4a", deterministicBytes(2048, seed = 19))

        // 3. Precedence: pack_manifest.json wins over pack.json when both exist
        dataStore.saveBackingPackFile(
            "byo_precedence",
            "pack.json",
            JSONObject().put("title", "Older Pack Json").put("source", "legacy").toString().toByteArray(Charsets.UTF_8)
        )
        dataStore.saveBackingPackFile(
            "byo_precedence",
            "pack_manifest.json",
            JSONObject().put("title", "Preferred Pack Manifest").put("source", "canonical").toString().toByteArray(Charsets.UTF_8)
        )
        dataStore.saveBackingPackFile("byo_precedence", "lead.m4a", deterministicBytes(1024, seed = 29))

        val res = httpRequest("GET", "/api/backing/packs")
        assertEquals(200, res.status)
        val json = JSONObject(res.body.decodeToString())
        assertEquals(4, json.getInt("total_packs"))

        val byId = HashMap<String, JSONObject>()
        val packs = json.getJSONArray("packs")
        for (i in 0 until packs.length()) {
            val p = packs.getJSONObject(i)
            byId[p.getString("id")] = p
        }

        val imported = byId["byo_imported"]
        assertNotNull(imported)
        assertEquals("BYO Imported Song", imported!!.getString("title"))
        assertEquals("import_byo_song", imported.getString("source"))
        assertEquals(104, imported.getJSONObject("manifest").getInt("bpm"))

        val fallback = byId["byo_manifest"]
        assertNotNull(fallback)
        assertEquals("Legacy Manifest Song", fallback!!.getString("title"))
        assertEquals("manifest_fallback", fallback.getString("source"))
        assertNotNull(fallback.optJSONObject("manifest"))

        val prec = byId["byo_precedence"]
        assertNotNull(prec)
        assertEquals("Preferred Pack Manifest", prec!!.getString("title"))
        assertEquals("canonical", prec.getString("source"))

        // Existing pack.json pack still intact
        assertEquals("Acoustic Campfire BYO", byId["byo_campfire"]!!.getString("title"))
    }

    @Test
    fun usesO1StaticAssetSizeReaderAndHandlesAbsentDemosDirectoryGracefully() {
        val isolatedBaseDir = tempFolder.newFolder("o1_size_reader_store")
        val sizeReaderCalls = mutableListOf<String>()
        val streamFallbackCalls = mutableListOf<String>()
        val fallbackCompressedBytes = deterministicBytes(12_345, seed = 77)

        val store = AppDataStore(
            baseDir = isolatedBaseDir,
            assetReader = { rel ->
                streamFallbackCalls.add(rel)
                if (rel == "audio_backing/l1_l2/frere_jacques_vocal.m4a") {
                    ByteArrayInputStream(fallbackCompressedBytes)
                } else {
                    null
                }
            },
            assetLister = { relDir ->
                when (relDir) {
                    // Simulate trimmed APK (User A2): audio_backing/demos/ does not exist
                    "audio_backing/demos" -> throw java.io.IOException("Directory audio_backing/demos not packaged")
                    "audio_backing/l1_l2" -> listOf("auld_lang_syne_band.m4a", "frere_jacques_vocal.m4a")
                    "assets/soundfonts" -> listOf("studio_band.sf3")
                    else -> emptyList()
                }
            },
            staticAssetSizeReader = { rel ->
                sizeReaderCalls.add(rel)
                when (rel) {
                    "audio_backing/l1_l2/auld_lang_syne_band.m4a" -> 449_999L
                    "assets/soundfonts/studio_band.sf3" -> 9_305_378L
                    // Returning null simulates a compressed asset -> cleanly falls back to assetReader
                    else -> null
                }
            }
        )

        val first = store.listBackingPacks()
        assertEquals(0, first.getInt("total_demos"))
        assertEquals(0, first.getJSONArray("demos").length())
        assertEquals(2, first.getInt("total_l1_l2"))
        assertEquals(2, first.getInt("total_curriculum_tracks"))

        val l1l2 = first.getJSONArray("l1_l2")
        assertEquals("auld_lang_syne_band.m4a", l1l2.getJSONObject(0).getString("filename"))
        assertEquals(449_999L, l1l2.getJSONObject(0).getLong("sizeBytes"))
        assertEquals("frere_jacques_vocal.m4a", l1l2.getJSONObject(1).getString("filename"))
        assertEquals(fallbackCompressedBytes.size.toLong(), l1l2.getJSONObject(1).getLong("sizeBytes"))

        val soundfonts = first.getJSONArray("soundfonts")
        assertEquals(1, soundfonts.length())
        assertEquals(9_305_378L, soundfonts.getJSONObject(0).getLong("sizeBytes"))

        // O(1) path avoided opening streams for openFd-sized assets
        assertEquals(listOf("audio_backing/l1_l2/frere_jacques_vocal.m4a"), streamFallbackCalls)
        assertTrue(sizeReaderCalls.contains("audio_backing/l1_l2/auld_lang_syne_band.m4a"))
        assertTrue(sizeReaderCalls.contains("assets/soundfonts/studio_band.sf3"))

        // Second call must hit the in-memory size cache with 0 extra I/O calls
        val sizeCallsBefore = sizeReaderCalls.size
        val streamCallsBefore = streamFallbackCalls.size
        val second = store.listBackingPacks()
        assertEquals(2, second.getInt("total_l1_l2"))
        assertEquals(sizeCallsBefore, sizeReaderCalls.size)
        assertEquals(streamCallsBefore, streamFallbackCalls.size)
    }

    @Test
    fun handlesRangeEdgeCasesClampSuffixZeroByteNonBytesUnitAndSkipExact() {
        // 1. Clamp end >= totalLen to totalLen - 1 across both static and cached assets
        val clampedStatic = httpRequest("GET", "/audio_backing/demos/demo_uku_never_again_vocal.m4a", "bytes=159500-9999999")
        assertEquals(206, clampedStatic.status)
        assertEquals("bytes", clampedStatic.acceptRanges)
        assertEquals("bytes 159500-${demoM4aBytes.size - 1}/${demoM4aBytes.size}", clampedStatic.contentRange)
        assertEquals(500L, clampedStatic.contentLength)
        assertArrayEquals(demoM4aBytes.copyOfRange(159500, demoM4aBytes.size), clampedStatic.body)

        val clampedPack = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", "bytes=154500-9999999")
        assertEquals(206, clampedPack.status)
        assertEquals("bytes", clampedPack.acceptRanges)
        assertEquals("bytes 154500-${packAudioBytes.size - 1}/${packAudioBytes.size}", clampedPack.contentRange)
        assertEquals(500L, clampedPack.contentLength)
        assertArrayEquals(packAudioBytes.copyOfRange(154500, packAudioBytes.size), clampedPack.body)

        // 2. Suffix length > totalLen clamps start to 0 and serves the entire asset as 206
        val hugeSuffixStatic = httpRequest("GET", "/assets/soundfonts/studio_band.sf3", "bytes=-9999999")
        assertEquals(206, hugeSuffixStatic.status)
        assertEquals("bytes", hugeSuffixStatic.acceptRanges)
        assertEquals("bytes 0-${soundfontSf3Bytes.size - 1}/${soundfontSf3Bytes.size}", hugeSuffixStatic.contentRange)
        assertEquals(soundfontSf3Bytes.size.toLong(), hugeSuffixStatic.contentLength)
        assertArrayEquals(soundfontSf3Bytes, hugeSuffixStatic.body)

        val hugeSuffixPack = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", "bytes=-9999999")
        assertEquals(206, hugeSuffixPack.status)
        assertEquals("bytes", hugeSuffixPack.acceptRanges)
        assertEquals("bytes 0-${packAudioBytes.size - 1}/${packAudioBytes.size}", hugeSuffixPack.contentRange)
        assertArrayEquals(packAudioBytes, hugeSuffixPack.body)

        // 3. Empty 0-byte file: Range -> 416 with Content-Range: bytes */0; Full GET -> 200 with 0 bytes
        dataStore.saveBackingPackFile("byo_campfire", "empty.m4a", ByteArray(0))
        File(staticRootDir, "audio_backing/l1_l2").apply { mkdirs() }
        File(staticRootDir, "audio_backing/l1_l2/empty.m4a").writeBytes(ByteArray(0))

        val emptyPackRange = httpRequest("GET", "/audio_packs/byo_campfire/empty.m4a", "bytes=0-0")
        assertEquals(416, emptyPackRange.status)
        assertEquals("bytes", emptyPackRange.acceptRanges)
        assertEquals("bytes */0", emptyPackRange.contentRange)

        val emptyPackFull = httpRequest("GET", "/audio_packs/byo_campfire/empty.m4a")
        assertEquals(200, emptyPackFull.status)
        assertEquals("bytes", emptyPackFull.acceptRanges)
        assertEquals(0L, emptyPackFull.contentLength)
        assertEquals(0, emptyPackFull.body.size)

        val emptyStaticRange = httpRequest("GET", "/audio_backing/l1_l2/empty.m4a", "bytes=0-0")
        assertEquals(416, emptyStaticRange.status)
        assertEquals("bytes", emptyStaticRange.acceptRanges)
        assertEquals("bytes */0", emptyStaticRange.contentRange)

        // 4. Non-"bytes=" Range unit is ignored -> 200 full payload with Accept-Ranges: bytes
        val nonBytesUnit = httpRequest("GET", "/js/vendor/signalsmith_stretch/stretch.wasm", "items=0-15")
        assertEquals(200, nonBytesUnit.status)
        assertEquals("bytes", nonBytesUnit.acceptRanges)
        assertNull(nonBytesUnit.contentRange)
        assertArrayEquals(wasmBytes, nonBytesUnit.body)

        // 5. Multi-range header serves full 200 OK per RFC 9110 §14.2 instead of silently truncating to first span
        val multiRange = httpRequest("GET", "/audio_packs/byo_campfire/vocal.m4a", "bytes=10-25, 100-120")
        assertEquals(200, multiRange.status)
        assertEquals("bytes", multiRange.acceptRanges)
        assertNull(multiRange.contentRange)
        assertEquals(packAudioBytes.size.toLong(), multiRange.contentLength)
        assertArrayEquals(packAudioBytes, multiRange.body)

        // 6. LocalAppServer.skipExact handles streams whose skip() returns 0 and detects early EOF
        val payload = deterministicBytes(256, seed = 5)
        val zeroSkipStream = object : InputStream() {
            private var idx = 0
            override fun read(): Int = if (idx < payload.size) payload[idx++].toInt() and 0xFF else -1
            override fun skip(n: Long): Long = 0L
        }
        assertTrue(LocalAppServer.skipExact(zeroSkipStream, 100L))
        assertEquals(payload[100].toInt() and 0xFF, zeroSkipStream.read())

        val shortStream = object : InputStream() {
            private var idx = 0
            override fun read(): Int = if (idx < 10) idx++ else -1
            override fun skip(n: Long): Long = 0L
        }
        assertTrue(!LocalAppServer.skipExact(shortStream, 50L))
    }

    @Test
    fun cachesCompressedAssetLengthsHandlesExact64KbBoundaryFileInputStreamRangeAndEncodedPackUrls() {
        // 1. Exact 65,536-byte compressed asset served in 1 open (no unnecessary reopen) + >64 KB cached on 2nd request
        val exact64kBytes = deterministicBytes(LocalAppServer.STREAM_CHUNK_BYTES, seed = 31)
        val largeCompressedBytes = deterministicBytes(150_000, seed = 67)
        val exact64kOpens = AtomicInteger(0)
        val largeOpens = AtomicInteger(0)

        val cacheServer = LocalAppServer(
            dataStore = dataStore,
            staticAssetReader = { null },
            preferredPort = 0,
            staticAssetStreamOpener = { rel ->
                when (rel) {
                    "js/exact64k.js" -> StaticAssetStream(totalLength = null) { offset ->
                        exact64kOpens.incrementAndGet()
                        val raw: InputStream = ByteArrayInputStream(exact64kBytes)
                        if (offset > 0L && !LocalAppServer.skipExact(raw, offset)) {
                            raw.close()
                            null
                        } else {
                            raw
                        }
                    }
                    "js/large_compressed.js" -> StaticAssetStream(totalLength = null) { offset ->
                        largeOpens.incrementAndGet()
                        val raw: InputStream = ByteArrayInputStream(largeCompressedBytes)
                        if (offset > 0L && !LocalAppServer.skipExact(raw, offset)) {
                            raw.close()
                            null
                        } else {
                            raw
                        }
                    }
                    else -> null
                }
            }
        )
        cacheServer.start()
        try {
            fun reqOn(base: String, method: String, path: String, range: String? = null): HttpResult {
                val conn = (URL("$base$path").openConnection() as HttpURLConnection).apply {
                    requestMethod = method
                    connectTimeout = 5_000
                    readTimeout = 5_000
                    if (range != null) setRequestProperty("Range", range)
                }
                val status = conn.responseCode
                val contentType = conn.contentType ?: ""
                val contentRange = conn.getHeaderField("Content-Range")
                val acceptRanges = conn.getHeaderField("Accept-Ranges")
                val cacheControl = conn.getHeaderField("Cache-Control")
                val contentLength = conn.getHeaderFieldLong("Content-Length", -1L)
                val stream = if (status in 200..299) conn.inputStream else conn.errorStream
                val body = if (method == "HEAD") ByteArray(0) else (stream?.use { it.readBytes() } ?: ByteArray(0))
                conn.disconnect()
                return HttpResult(status, contentType, contentRange, acceptRanges, cacheControl, contentLength, body)
            }

            // Exact 65,536-byte asset: 1 single open on first GET (probe detects EOF without reopening)
            val exactRes = reqOn(cacheServer.baseUrl, "GET", "/js/exact64k.js")
            assertEquals(200, exactRes.status)
            assertEquals(exact64kBytes.size.toLong(), exactRes.contentLength)
            assertArrayEquals(exact64kBytes, exactRes.body)
            assertEquals("Exact 65,536-byte asset must not reopen stream", 1, exact64kOpens.get())

            // >64 KB compressed asset: Request #1 measures & streams (2 opens); Request #2 hits cached length (1 open); HEAD hits cache (0 opens)
            val large1 = reqOn(cacheServer.baseUrl, "GET", "/js/large_compressed.js", "bytes=0-1023")
            assertEquals(206, large1.status)
            assertEquals("bytes 0-1023/${largeCompressedBytes.size}", large1.contentRange)
            assertArrayEquals(largeCompressedBytes.copyOfRange(0, 1024), large1.body)
            assertEquals(2, largeOpens.get())

            val large2 = reqOn(cacheServer.baseUrl, "GET", "/js/large_compressed.js", "bytes=70000-71023")
            assertEquals(206, large2.status)
            assertEquals("bytes 70000-71023/${largeCompressedBytes.size}", large2.contentRange)
            assertArrayEquals(largeCompressedBytes.copyOfRange(70000, 71024), large2.body)
            assertEquals("Cached length must skip measurement pass on 2nd request", 3, largeOpens.get())

            val largeHead = reqOn(cacheServer.baseUrl, "HEAD", "/js/large_compressed.js")
            assertEquals(200, largeHead.status)
            assertEquals(largeCompressedBytes.size.toLong(), largeHead.contentLength)
            assertEquals(0, largeHead.body.size)
            assertEquals("Cached HEAD must perform 0 stream opens", 3, largeOpens.get())

            // 2. FileInputStream Range 206 & 416 fast-path (when staticAssetStreamOpener == null)
            val fisServer = LocalAppServer(
                dataStore = dataStore,
                staticAssetReader = { null },
                preferredPort = 0,
                staticAssetStreamOpener = null
            )
            fisServer.start()
            try {
                val fis206 = reqOn(fisServer.baseUrl, "GET", "/audio_backing/demos/demo_uku_never_again_vocal.m4a", "bytes=1000-2023")
                assertEquals(206, fis206.status)
                assertEquals("bytes 1000-2023/${demoM4aBytes.size}", fis206.contentRange)
                assertArrayEquals(demoM4aBytes.copyOfRange(1000, 2024), fis206.body)

                val fis416 = reqOn(fisServer.baseUrl, "GET", "/audio_backing/demos/demo_uku_never_again_vocal.m4a", "bytes=999999-")
                assertEquals(416, fis416.status)
                assertEquals("bytes */${demoM4aBytes.size}", fis416.contentRange)
            } finally {
                fisServer.stop()
            }
        } finally {
            cacheServer.stop()
        }

        // 3. Percent-encoded /audio_packs/ URLs round-trip cleanly for filenames with spaces, #, ?, %
        val specialBytes = deterministicBytes(2048, seed = 88)
        dataStore.saveBackingPackFile("byo_special", "my song #1 (50%?) take.m4a", specialBytes)
        val packsJson = JSONObject(httpRequest("GET", "/api/backing/packs").body.decodeToString())
        val packs = packsJson.getJSONArray("packs")
        var encodedUrl: String? = null
        for (i in 0 until packs.length()) {
            val p = packs.getJSONObject(i)
            if (p.getString("id") == "byo_special") {
                encodedUrl = p.getJSONArray("files").getJSONObject(0).getString("url")
            }
        }
        assertNotNull(encodedUrl)
        assertEquals("/audio_packs/byo_special/my%20song%20%231%20%2850%25%3F%29%20take.m4a", encodedUrl)
        val fetchRes = httpRequest("GET", encodedUrl!!)
        assertEquals(200, fetchRes.status)
        assertArrayEquals(specialBytes, fetchRes.body)
    }
}
