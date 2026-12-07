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
}
