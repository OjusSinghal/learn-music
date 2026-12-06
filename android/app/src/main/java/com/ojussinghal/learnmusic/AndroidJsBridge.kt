package com.ojussinghal.learnmusic

import android.webkit.JavascriptInterface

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
        onSetKeepScreenOn(keepOn)
    }

    @JavascriptInterface
    fun downloadDatasetZip(instrument: String) {
        val inst = when (instrument.trim().lowercase()) {
            "ukulele" -> "ukulele"
            "guitar" -> "guitar"
            "vocal" -> "vocal"
            else -> "piano"
        }
        onDownloadDatasetZip(inst)
    }

    @JavascriptInterface
    fun exportManifestJson(filename: String, jsonText: String) {
        onExportManifestJson(filename, jsonText)
    }

    @JavascriptInterface
    fun getConnectedMidiDevices(): String = onGetConnectedMidiDevices()

    @JavascriptInterface
    fun getAudioRoutingInfo(): String = onGetAudioRoutingInfo()

    @JavascriptInterface
    fun ensureA2dpMediaMode(): String = onEnsureA2dpMediaMode()
}
