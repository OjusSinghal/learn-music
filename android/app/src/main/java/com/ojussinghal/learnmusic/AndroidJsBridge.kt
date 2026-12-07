package com.ojussinghal.learnmusic

import android.webkit.JavascriptInterface
import java.util.Locale

/**
 * JavaScript Bridge exposed on `window.LearnMusicAndroid`.
 * Provides native Android integrations for screen wake lock during Studio practice,
 * native dataset ZIP & manifest JSON sharing/saving, USB/BLE MIDI device status,
 * and native AudioManager routing inspection + Bluetooth A2DP / SCO guard.
 */
class AndroidJsBridge(
    private val onSetKeepScreenOn: (Boolean) -> Unit,
    private val onDownloadDatasetZip: (instrument: String) -> Unit,
    private val onExportManifestJson: (filename: String, jsonText: String) -> Unit,
    private val onGetConnectedMidiDevices: () -> String,
    private val onGetAudioRoutingInfo: () -> String = { AudioRouteMonitor.UNKNOWN_ROUTE.toJson() },
    private val onEnsureA2dpMediaMode: () -> String = { AudioRouteMonitor.UNKNOWN_ROUTE.toJson() }
) {
    @JavascriptInterface
    fun isAndroidApp(): Boolean = true

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun setKeepScreenOn(keepOn: Boolean) {
        try {
            onSetKeepScreenOn(keepOn)
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun downloadDatasetZip(instrument: String?) {
        val inst = when (instrument.orEmpty().trim().lowercase(Locale.ROOT)) {
            "ukulele" -> "ukulele"
            "guitar" -> "guitar"
            "vocal" -> "vocal"
            else -> "piano"
        }
        try {
            onDownloadDatasetZip(inst)
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun exportManifestJson(filename: String?, jsonText: String?) {
        val safeName = sanitizeExportFilename(filename)
        try {
            onExportManifestJson(safeName, jsonText.orEmpty())
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun getConnectedMidiDevices(): String = try {
        onGetConnectedMidiDevices()
    } catch (_: Exception) {
        "[]"
    }

    @JavascriptInterface
    fun getAudioRoutingInfo(): String = try {
        onGetAudioRoutingInfo()
    } catch (_: Exception) {
        AudioRouteMonitor.UNKNOWN_ROUTE.toJson()
    }

    @JavascriptInterface
    fun ensureA2dpMediaMode(): String = try {
        onEnsureA2dpMediaMode()
    } catch (_: Exception) {
        AudioRouteMonitor.UNKNOWN_ROUTE.toJson()
    }

    companion object {
        private val SAFE_FILENAME_CHARS = Regex("[^a-zA-Z0-9._-]")
        private const val MAX_EXPORT_FILENAME_LEN = 128

        internal fun sanitizeExportFilename(
            raw: String?,
            fallback: String = "acoustic_manifest.json"
        ): String {
            val leaf = raw.orEmpty()
                .replace('\\', '/')
                .substringAfterLast('/')
                .trim()
            val cleaned = SAFE_FILENAME_CHARS.replace(leaf, "_")
                .trimStart('.')
                .take(MAX_EXPORT_FILENAME_LEN)
            if (cleaned.isEmpty() || cleaned == "." || cleaned == "..") {
                return fallback
            }
            return cleaned
        }
    }
}
