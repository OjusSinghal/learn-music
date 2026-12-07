package com.ojussinghal.learnmusic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Locale

class AndroidJsBridgeTest {

    @Test
    fun reportsAndroidIdentityAppVersionAndKeepScreenOnCallback() {
        val screenStates = mutableListOf<Boolean>()
        val bridge = AndroidJsBridge(
            onSetKeepScreenOn = { screenStates.add(it) },
            onDownloadDatasetZip = {},
            onExportManifestJson = { _, _ -> },
            onGetConnectedMidiDevices = { "[\"Keystation 61\"]" }
        )

        assertTrue(bridge.isAndroidApp())
        assertEquals(BuildConfig.VERSION_NAME, bridge.getAppVersion())
        assertTrue(bridge.getAppVersion().isNotBlank())

        bridge.setKeepScreenOn(true)
        bridge.setKeepScreenOn(false)
        assertEquals(listOf(true, false), screenStates)
        assertEquals("[\"Keystation 61\"]", bridge.getConnectedMidiDevices())

        // Default audio route callbacks return valid canonical JSON
        val defaultRoute = JSONObject(bridge.getAudioRoutingInfo())
        assertEquals("unknown", defaultRoute.getString("outputType"))
        val ensuredRoute = JSONObject(bridge.ensureA2dpMediaMode())
        assertEquals("unknown", ensuredRoute.getString("outputType"))
    }

    @Test
    fun normalizesDownloadDatasetZipForAllFourInstrumentsNullAndTurkishLocale() {
        val requested = mutableListOf<String>()
        val bridge = AndroidJsBridge(
            onSetKeepScreenOn = {},
            onDownloadDatasetZip = { requested.add(it) },
            onExportManifestJson = { _, _ -> },
            onGetConnectedMidiDevices = { "[]" }
        )

        bridge.downloadDatasetZip("piano")
        bridge.downloadDatasetZip("ukulele")
        bridge.downloadDatasetZip("guitar")
        bridge.downloadDatasetZip("vocal")
        bridge.downloadDatasetZip("  GUITAR  ")
        bridge.downloadDatasetZip("Ukulele")
        bridge.downloadDatasetZip("VOCAL")
        bridge.downloadDatasetZip("")
        bridge.downloadDatasetZip("violin")
        bridge.downloadDatasetZip(null)

        assertEquals(
            listOf(
                "piano",
                "ukulele",
                "guitar",
                "vocal",
                "guitar",
                "ukulele",
                "vocal",
                "piano",
                "piano",
                "piano"
            ),
            requested
        )

        // Verify Locale.ROOT normalization stays immune to Turkish dotted/dotless 'I' rules
        val prevLocale = Locale.getDefault()
        try {
            Locale.setDefault(Locale("tr", "TR"))
            requested.clear()
            bridge.downloadDatasetZip("GUITAR")
            bridge.downloadDatasetZip("PIANO")
            assertEquals(listOf("guitar", "piano"), requested)
        } finally {
            Locale.setDefault(prevLocale)
        }
    }

    @Test
    fun handlesNullableJsParamsWithoutThrowingNpeAndSanitizesExportFilenames() {
        val exported = mutableListOf<Pair<String, String>>()
        val bridge = AndroidJsBridge(
            onSetKeepScreenOn = {},
            onDownloadDatasetZip = {},
            onExportManifestJson = { name, json -> exported.add(name to json) },
            onGetConnectedMidiDevices = { "[]" }
        )

        // Nullable JS arguments must not throw NullPointerException on bridge thread
        bridge.exportManifestJson(null, null)
        bridge.exportManifestJson("..", null)
        bridge.exportManifestJson("guitar_manifest.json", "{\"instrument\":\"guitar\"}")

        assertEquals(
            listOf(
                "acoustic_manifest.json" to "",
                "acoustic_manifest.json" to "",
                "guitar_manifest.json" to "{\"instrument\":\"guitar\"}"
            ),
            exported
        )

        // Direct sanitizeExportFilename security & edge-case checks
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename(null))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename(""))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("   "))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("."))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename(".."))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("..."))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("../.."))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("/"))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("\\"))
        assertEquals("acoustic_manifest.json", AndroidJsBridge.sanitizeExportFilename("dir/.."))

        // Strips directory traversal prefixes, backslashes, and leading dots
        assertEquals("passwd", AndroidJsBridge.sanitizeExportFilename("../../etc/passwd"))
        assertEquals("my_manifest.json", AndroidJsBridge.sanitizeExportFilename("C:\\Users\\test\\my_manifest.json"))
        assertEquals("hidden.json", AndroidJsBridge.sanitizeExportFilename(".hidden.json"))
        assertEquals("evil.json", AndroidJsBridge.sanitizeExportFilename("..evil.json"))

        // Preserves safe characters and replaces unsafe characters cleanly
        assertEquals("piano_profile-v2.json", AndroidJsBridge.sanitizeExportFilename("piano_profile-v2.json"))
        assertEquals("my_manifest__1_.json", AndroidJsBridge.sanitizeExportFilename("my manifest (1).json"))

        // Caps filename length at 128 characters
        val veryLong = "a".repeat(200) + ".json"
        val sanitizedLong = AndroidJsBridge.sanitizeExportFilename(veryLong)
        assertEquals(128, sanitizedLong.length)
    }

    @Test
    fun guardsJsBridgeThreadAgainstUnexpectedCallbackExceptions() {
        val bridge = AndroidJsBridge(
            onSetKeepScreenOn = { throw IllegalStateException("window gone") },
            onDownloadDatasetZip = { throw IllegalStateException("executor shut down") },
            onExportManifestJson = { _, _ -> throw IllegalStateException("io error") },
            onGetConnectedMidiDevices = { throw RuntimeException("midi unavailable") },
            onGetAudioRoutingInfo = { throw RuntimeException("audio unavailable") },
            onEnsureA2dpMediaMode = { throw RuntimeException("mode failed") }
        )

        // Void bridge methods must swallow unexpected exceptions cleanly
        bridge.setKeepScreenOn(true)
        bridge.downloadDatasetZip("guitar")
        bridge.exportManifestJson("test.json", "{}")

        // Getter bridge methods must return safe canonical fallback JSON
        assertEquals("[]", bridge.getConnectedMidiDevices())
        val fallbackRoute = JSONObject(bridge.getAudioRoutingInfo())
        assertEquals("unknown", fallbackRoute.getString("outputType"))
        val fallbackEnsure = JSONObject(bridge.ensureA2dpMediaMode())
        assertEquals("unknown", fallbackEnsure.getString("outputType"))
    }
}
