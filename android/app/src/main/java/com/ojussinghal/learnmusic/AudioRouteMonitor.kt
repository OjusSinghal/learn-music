package com.ojussinghal.learnmusic

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject

/**
 * Pure-Kotlin snapshot of an Android `AudioDeviceInfo` endpoint so routing classification,
 * priority resolution, and JSON serialization are 100% unit-testable on the JVM without
 * Robolectric or Android framework mocks.
 */
data class AudioDeviceSnapshot(
    val type: Int,
    val productName: String = "",
    val isSink: Boolean = false,
    val isSource: Boolean = false
)

/**
 * Canonical audio route state exchanged between Android native (`AudioRouteMonitor` /
 * `AndroidJsBridge`) and the shared WebView frontend (`AudioLatencyStore` / `AudioSyncModal`).
 *
 * Baseline latency note:
 * - Android WebView input + display baseline: `60` ms (`DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS`)
 * - Desktop browser input + display baseline: `38` ms (`DESKTOP_INPUT_PLUS_DISPLAY_MS`)
 */
data class AudioRouteInfo(
    val outputType: String,
    val outputName: String,
    val inputType: String,
    val inputName: String,
    val isBluetoothOutput: Boolean,
    val isBluetoothScoInput: Boolean,
    val estimatedInputPlusDisplayMs: Int = AudioRouteMonitor.DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS
) {
    fun toJson(): String {
        val obj = JSONObject()
        obj.put("outputType", outputType)
        obj.put("outputName", outputName)
        obj.put("inputType", inputType)
        obj.put("inputName", inputName)
        obj.put("isBluetoothOutput", isBluetoothOutput)
        obj.put("isBluetoothScoInput", isBluetoothScoInput)
        obj.put("estimatedInputPlusDisplayMs", estimatedInputPlusDisplayMs)
        return AudioRouteMonitor.sanitizeJsonForJsEval(obj.toString())
    }
}

/**
 * Thread-safe route-change deduplicator so repeated `AudioDeviceCallback` bursts with identical
 * resolved routes do not spam the WebView.
 */
class RouteChangeDispatcher(
    private val onChanged: (AudioRouteInfo) -> Unit
) {
    private val lock = Any()
    private var lastPublishedRoute: AudioRouteInfo? = null

    /**
     * Emits [route] if it differs from the last published route.
     * @return `true` when [onChanged] was invoked, `false` when deduplicated.
     */
    fun publishIfChanged(route: AudioRouteInfo): Boolean {
        val shouldEmit = synchronized(lock) {
            if (route == lastPublishedRoute) {
                false
            } else {
                lastPublishedRoute = route
                true
            }
        }
        if (shouldEmit) {
            onChanged(route)
        }
        return shouldEmit
    }

    fun lastRoute(): AudioRouteInfo? = synchronized(lock) { lastPublishedRoute }

    fun reset() {
        synchronized(lock) { lastPublishedRoute = null }
    }
}

/**
 * Native Android Audio Route Monitor & Bluetooth A2DP / SCO Guard (minSdk 26 .. targetSdk 35).
 *
 * Responsibilities:
 * 1. Classifies active output/input hardware routes across Bluetooth A2DP, BLE Audio (API 31+),
 *    Bluetooth SCO, Wired Headsets/Headphones, USB Audio, Built-in Speaker, and Built-in Mic.
 * 2. Forces `AudioManager.MODE_NORMAL` and clears any active Bluetooth SCO / communication device
 *    pin (`clearCommunicationDevice()` on API 31+, `stopBluetoothSco()` on API 26..30) so WebView
 *    `getUserMedia()` stays on Built-in Mic + 48 kHz A2DP stereo output instead of collapsing
 *    Bluetooth earbuds into 8–16 kHz mono HFP/SCO.
 * 3. Wraps `AudioManager.AudioDeviceCallback` (`start()` / `stop()`) with deduplicated change
 *    delivery to the WebView.
 */
class AudioRouteMonitor(
    private val audioManager: AudioManager?,
    private val mainHandler: Handler? = null,
    private val onRouteChanged: (AudioRouteInfo) -> Unit = {}
) {
    constructor(
        context: Context,
        onRouteChanged: (AudioRouteInfo) -> Unit = {}
    ) : this(
        audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager,
        mainHandler = Handler(Looper.getMainLooper()),
        onRouteChanged = onRouteChanged
    )

    private val lifecycleLock = Any()
    private var deviceCallback: AudioDeviceCallback? = null

    private val dispatcher = RouteChangeDispatcher { route ->
        val handler = mainHandler
        if (handler != null) {
            handler.post { onRouteChanged(route) }
        } else {
            onRouteChanged(route)
        }
    }

    /**
     * Registers `AudioDeviceCallback` (idempotent) and checks whether the route changed since the
     * last published snapshot (e.g., earbuds connected/disconnected while paused).
     */
    fun start() {
        val mgr = audioManager ?: return
        synchronized(lifecycleLock) {
            if (deviceCallback != null) return
            val cb = object : AudioDeviceCallback() {
                override fun onAudioDevicesAdded(addedDevices: Array<AudioDeviceInfo>) {
                    refreshAndNotify()
                }

                override fun onAudioDevicesRemoved(removedDevices: Array<AudioDeviceInfo>) {
                    refreshAndNotify()
                }
            }
            deviceCallback = cb
            try {
                mgr.registerAudioDeviceCallback(cb, mainHandler)
            } catch (e: Exception) {
                Log.w(TAG, "AudioDeviceCallback registration failed: ${e.message}")
                deviceCallback = null
                return
            }
        }
        refreshAndNotify()
    }

    /**
     * Unregisters `AudioDeviceCallback`. Preserves the last published route in [dispatcher] so any
     * connect/disconnect that occurs while paused triggers a clean update on the next [start].
     */
    fun stop() {
        val mgr = audioManager
        val cb: AudioDeviceCallback?
        synchronized(lifecycleLock) {
            cb = deviceCallback
            deviceCallback = null
        }
        if (mgr != null && cb != null) {
            try {
                mgr.unregisterAudioDeviceCallback(cb)
            } catch (e: Exception) {
                Log.w(TAG, "AudioDeviceCallback unregister failed: ${e.message}")
            }
        }
    }

    /**
     * Queries Android `AudioManager` and resolves the current canonical [AudioRouteInfo].
     */
    fun currentRouteInfo(): AudioRouteInfo {
        val mgr = audioManager ?: return UNKNOWN_ROUTE
        return try {
            val activeOutputs = queryActiveMediaOutputDevices(mgr)
            val outputs = mgr.getDevices(AudioManager.GET_DEVICES_OUTPUTS).map { toSnapshot(it) }
            val inputs = mgr.getDevices(AudioManager.GET_DEVICES_INPUTS).map { toSnapshot(it) }
            val scoActive = isBluetoothScoActive(mgr)
            val activeInput = queryActiveRecordingDevice(mgr)
            resolveRoute(
                outputs = outputs,
                inputs = inputs,
                isScoActive = scoActive,
                activeInputDevice = activeInput,
                estimatedInputPlusDisplayMs = DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS,
                activeOutputDevices = activeOutputs
            )
        } catch (e: Exception) {
            Log.w(TAG, "Failed querying audio routing info: ${e.message}")
            UNKNOWN_ROUTE
        }
    }

    fun currentRouteInfoJson(): String = currentRouteInfo().toJson()

    /**
     * Forces media-playback routing (`MODE_NORMAL`, clearing any Bluetooth SCO / communication
     * device pin), refreshes the resolved route, notifies listeners if it changed, and returns the
     * updated [AudioRouteInfo].
     */
    fun ensureA2dpMediaMode(): AudioRouteInfo {
        ensureA2dpMediaMode(audioManager)
        return refreshAndNotify()
    }

    fun ensureA2dpMediaModeJson(): String = ensureA2dpMediaMode().toJson()

    /**
     * Queries the current route and notifies [onRouteChanged] only if it differs from the previous
     * published route.
     */
    fun refreshAndNotify(): AudioRouteInfo {
        val route = currentRouteInfo()
        dispatcher.publishIfChanged(route)
        return route
    }

    private fun toSnapshot(info: AudioDeviceInfo): AudioDeviceSnapshot = AudioDeviceSnapshot(
        type = info.type,
        productName = info.productName?.toString()?.trim().orEmpty(),
        isSink = info.isSink,
        isSource = info.isSource
    )

    private fun queryActiveMediaOutputDevices(mgr: AudioManager): List<AudioDeviceSnapshot> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return emptyList()
        return try {
            val mediaAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            mgr.getAudioDevicesForAttributes(mediaAttributes).map { toSnapshot(it) }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun queryActiveRecordingDevice(mgr: AudioManager): AudioDeviceSnapshot? {
        return try {
            val activeDev = mgr.activeRecordingConfigurations
                .firstOrNull { it.audioDevice != null }
                ?.audioDevice
            activeDev?.let { toSnapshot(it) }
        } catch (_: SecurityException) {
            null
        } catch (_: Exception) {
            null
        }
    }

    @SuppressLint("InlinedApi")
    private fun isBluetoothScoActive(mgr: AudioManager): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val comm = mgr.communicationDevice
                if (comm != null && comm.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                    return true
                }
                if (comm != null &&
                    comm.type == AudioDeviceInfo.TYPE_BLE_HEADSET &&
                    mgr.mode == AudioManager.MODE_IN_COMMUNICATION
                ) {
                    return true
                }
                mgr.mode == AudioManager.MODE_IN_COMMUNICATION && isLegacyBluetoothScoOn(mgr)
            } else {
                isLegacyBluetoothScoOn(mgr)
            }
        } catch (_: Exception) {
            false
        }
    }

    companion object {
        private const val TAG = "LearnMusicAudioRoute"

        /** Android WebView baseline for hardware input + display scanout latency (ms). */
        const val DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS = 60

        /** Reference desktop browser baseline (ms) — Android always reports 60 ms. */
        const val DESKTOP_INPUT_PLUS_DISPLAY_MS = 38

        const val OUTPUT_SPEAKER = "speaker"
        const val OUTPUT_WIRED = "wired"
        const val OUTPUT_USB = "usb"
        const val OUTPUT_BLUETOOTH_A2DP = "bluetooth_a2dp"
        const val OUTPUT_BLUETOOTH_LE = "bluetooth_le"
        const val OUTPUT_BLUETOOTH_SCO = "bluetooth_sco"
        const val OUTPUT_UNKNOWN = "unknown"

        const val INPUT_BUILTIN = "builtin"
        const val INPUT_WIRED = "wired"
        const val INPUT_USB = "usb"
        const val INPUT_BLUETOOTH_SCO = "bluetooth_sco"
        const val INPUT_UNKNOWN = "unknown"

        val UNKNOWN_ROUTE = AudioRouteInfo(
            outputType = OUTPUT_UNKNOWN,
            outputName = "",
            inputType = INPUT_UNKNOWN,
            inputName = "",
            isBluetoothOutput = false,
            isBluetoothScoInput = false,
            estimatedInputPlusDisplayMs = DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS
        )

        /**
         * Safely forces `AudioManager.MODE_NORMAL` when in `MODE_IN_COMMUNICATION` and releases
         * Bluetooth SCO / communication routing so WebView `getUserMedia()` stays on Built-in Mic +
         * 48 kHz A2DP stereo output without disrupting active telephony calls or ringtones.
         */
        @SuppressLint("InlinedApi")
        fun ensureA2dpMediaMode(audioManager: AudioManager?): Boolean {
            if (audioManager == null) return false
            var ok = true
            val currentMode = try {
                audioManager.mode
            } catch (e: Exception) {
                Log.w(TAG, "Failed reading AudioManager mode: ${e.message}")
                ok = false
                AudioManager.MODE_NORMAL
            }

            if (currentMode == AudioManager.MODE_IN_CALL ||
                currentMode == AudioManager.MODE_RINGTONE ||
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
                    currentMode == AudioManager.MODE_CALL_SCREENING)
            ) {
                return ok
            }

            try {
                if (currentMode == AudioManager.MODE_IN_COMMUNICATION) {
                    audioManager.mode = AudioManager.MODE_NORMAL
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed setting AudioManager.MODE_NORMAL: ${e.message}")
                ok = false
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    if (audioManager.communicationDevice != null) {
                        audioManager.clearCommunicationDevice()
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Failed clearing communication device: ${e.message}")
                    ok = false
                }
                if (isLegacyBluetoothScoOn(audioManager) && !stopLegacyBluetoothSco(audioManager)) {
                    ok = false
                }
            } else {
                if (!stopLegacyBluetoothSco(audioManager)) {
                    ok = false
                }
            }
            return ok
        }

        @Suppress("DEPRECATION")
        private fun isLegacyBluetoothScoOn(audioManager: AudioManager): Boolean =
            try {
                audioManager.isBluetoothScoOn
            } catch (_: Exception) {
                false
            }

        @Suppress("DEPRECATION")
        private fun stopLegacyBluetoothSco(audioManager: AudioManager): Boolean {
            return try {
                if (audioManager.isBluetoothScoOn) {
                    audioManager.stopBluetoothSco()
                    audioManager.isBluetoothScoOn = false
                }
                true
            } catch (e: Exception) {
                Log.w(TAG, "Failed stopping legacy Bluetooth SCO: ${e.message}")
                false
            }
        }

        /**
         * Deterministic single-device output classifier across API 26..35 device constants.
         */
        @SuppressLint("InlinedApi")
        fun classifyOutputType(deviceType: Int): String = when (deviceType) {
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP -> OUTPUT_BLUETOOTH_A2DP
            AudioDeviceInfo.TYPE_BLE_HEADSET,
            AudioDeviceInfo.TYPE_BLE_SPEAKER,
            AudioDeviceInfo.TYPE_BLE_BROADCAST,
            AudioDeviceInfo.TYPE_HEARING_AID -> OUTPUT_BLUETOOTH_LE
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> OUTPUT_BLUETOOTH_SCO
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_USB_DEVICE,
            AudioDeviceInfo.TYPE_USB_ACCESSORY -> OUTPUT_USB
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            AudioDeviceInfo.TYPE_LINE_ANALOG,
            AudioDeviceInfo.TYPE_LINE_DIGITAL,
            AudioDeviceInfo.TYPE_AUX_LINE -> OUTPUT_WIRED
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER,
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE,
            AudioDeviceInfo.TYPE_BUILTIN_EARPIECE,
            AudioDeviceInfo.TYPE_HDMI,
            AudioDeviceInfo.TYPE_HDMI_ARC,
            AudioDeviceInfo.TYPE_HDMI_EARC -> OUTPUT_SPEAKER
            else -> OUTPUT_UNKNOWN
        }

        /**
         * Deterministic single-device input classifier across API 26..35 device constants.
         */
        @SuppressLint("InlinedApi")
        fun classifyInputType(deviceType: Int): String = when (deviceType) {
            AudioDeviceInfo.TYPE_BUILTIN_MIC -> INPUT_BUILTIN
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_LINE_ANALOG,
            AudioDeviceInfo.TYPE_LINE_DIGITAL -> INPUT_WIRED
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_USB_DEVICE,
            AudioDeviceInfo.TYPE_USB_ACCESSORY -> INPUT_USB
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
            AudioDeviceInfo.TYPE_BLE_HEADSET -> INPUT_BLUETOOTH_SCO
            else -> INPUT_UNKNOWN
        }

        fun isBluetoothOutputType(outputType: String): Boolean =
            outputType == OUTPUT_BLUETOOTH_A2DP ||
                outputType == OUTPUT_BLUETOOTH_LE ||
                outputType == OUTPUT_BLUETOOTH_SCO

        /**
         * Output routing priority when multiple sinks are attached:
         * - Active Bluetooth SCO (only when [isScoActive] is true) >
         * - Bluetooth A2DP / BLE Audio >
         * - USB / Wired Headphones & Headsets >
         * - Built-in Speaker >
         * - Inactive Bluetooth SCO (fallback if no speaker/wired/A2DP exists) >
         * - Built-in Earpiece >
         * - Unknown / non-media endpoints (`0`, ignored).
         */
        @SuppressLint("InlinedApi")
        fun outputPriority(deviceType: Int, isScoActive: Boolean = false): Int = when (deviceType) {
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> if (isScoActive) 70 else 12
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP -> 60
            AudioDeviceInfo.TYPE_BLE_HEADSET -> 58
            AudioDeviceInfo.TYPE_BLE_SPEAKER -> 56
            AudioDeviceInfo.TYPE_BLE_BROADCAST -> 54
            AudioDeviceInfo.TYPE_HEARING_AID -> 52
            AudioDeviceInfo.TYPE_USB_HEADSET -> 45
            AudioDeviceInfo.TYPE_USB_DEVICE -> 43
            AudioDeviceInfo.TYPE_USB_ACCESSORY -> 41
            AudioDeviceInfo.TYPE_WIRED_HEADSET -> 38
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> 36
            AudioDeviceInfo.TYPE_LINE_DIGITAL -> 34
            AudioDeviceInfo.TYPE_LINE_ANALOG -> 32
            AudioDeviceInfo.TYPE_AUX_LINE -> 31
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> 20
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE -> 18
            AudioDeviceInfo.TYPE_HDMI_EARC,
            AudioDeviceInfo.TYPE_HDMI_ARC,
            AudioDeviceInfo.TYPE_HDMI -> 16
            AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> 5
            else -> 0
        }

        /**
         * Input routing priority when no explicit active recording configuration is available:
         * - When [isScoActive] is true, Bluetooth SCO / BLE Headset mic takes priority so the UI
         *   immediately flags the 8–16 kHz SCO warning.
         * - Otherwise (`MODE_NORMAL`), USB > Wired > Built-in Mic > inactive Bluetooth SCO so
         *   paired A2DP earbuds (which still advertise a dormant SCO input endpoint) do not cause
         *   false SCO warnings while the phone cleanly captures from its built-in mic.
         */
        @SuppressLint("InlinedApi")
        fun inputPriority(deviceType: Int, isScoActive: Boolean = false): Int = when (deviceType) {
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> if (isScoActive) 70 else 10
            AudioDeviceInfo.TYPE_BLE_HEADSET -> if (isScoActive) 65 else 10
            AudioDeviceInfo.TYPE_USB_HEADSET -> 45
            AudioDeviceInfo.TYPE_USB_DEVICE -> 43
            AudioDeviceInfo.TYPE_USB_ACCESSORY -> 41
            AudioDeviceInfo.TYPE_WIRED_HEADSET -> 38
            AudioDeviceInfo.TYPE_LINE_DIGITAL -> 34
            AudioDeviceInfo.TYPE_LINE_ANALOG -> 32
            AudioDeviceInfo.TYPE_BUILTIN_MIC -> 30
            else -> 0
        }

        /**
         * Resolves the canonical [AudioRouteInfo] from enumerated output and input device lists,
         * preferring Android 13+ [activeOutputDevices] when available and non-SCO.
         */
        fun resolveRoute(
            outputs: List<AudioDeviceSnapshot>,
            inputs: List<AudioDeviceSnapshot>,
            isScoActive: Boolean = false,
            activeInputDevice: AudioDeviceSnapshot? = null,
            estimatedInputPlusDisplayMs: Int = DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS,
            activeOutputDevices: List<AudioDeviceSnapshot> = emptyList()
        ): AudioRouteInfo {
            fun pickBestOutput(candidates: List<AudioDeviceSnapshot>): AudioDeviceSnapshot? {
                var best: AudioDeviceSnapshot? = null
                var bestPriority = 0
                for (dev in candidates) {
                    val p = outputPriority(dev.type, isScoActive)
                    if (p > bestPriority) {
                        bestPriority = p
                        best = dev
                    }
                }
                return best
            }

            val scoOutput = if (isScoActive) {
                outputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO }
            } else {
                null
            }
            val bestOutput: AudioDeviceSnapshot? =
                scoOutput
                    ?: pickBestOutput(activeOutputDevices)
                    ?: pickBestOutput(outputs)

            val outputType = bestOutput?.let { classifyOutputType(it.type) } ?: OUTPUT_UNKNOWN
            val outputName = bestOutput?.productName?.trim().orEmpty()

            val resolvedActiveInput = activeInputDevice?.takeIf {
                classifyInputType(it.type) != INPUT_UNKNOWN
            }

            val bestInput: AudioDeviceSnapshot? = if (resolvedActiveInput != null) {
                resolvedActiveInput
            } else {
                var candidate: AudioDeviceSnapshot? = null
                var bestInputPriority = 0
                for (dev in inputs) {
                    val p = inputPriority(dev.type, isScoActive)
                    if (p > bestInputPriority) {
                        bestInputPriority = p
                        candidate = dev
                    }
                }
                candidate
            }

            val inputType = when {
                bestInput != null -> classifyInputType(bestInput.type)
                isScoActive -> INPUT_BLUETOOTH_SCO
                else -> INPUT_UNKNOWN
            }
            val inputName = bestInput?.productName?.trim().orEmpty()

            return AudioRouteInfo(
                outputType = outputType,
                outputName = outputName,
                inputType = inputType,
                inputName = inputName,
                isBluetoothOutput = isBluetoothOutputType(outputType),
                isBluetoothScoInput = inputType == INPUT_BLUETOOTH_SCO,
                estimatedInputPlusDisplayMs = estimatedInputPlusDisplayMs
            )
        }

        /**
         * Convenience overload that partitions a combined device list by `isSink` / `isSource`.
         */
        fun resolveFromAllDevices(
            devices: List<AudioDeviceSnapshot>,
            isScoActive: Boolean = false,
            activeInputDevice: AudioDeviceSnapshot? = null,
            estimatedInputPlusDisplayMs: Int = DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS,
            activeOutputDevices: List<AudioDeviceSnapshot> = emptyList()
        ): AudioRouteInfo = resolveRoute(
            outputs = devices.filter { it.isSink },
            inputs = devices.filter { it.isSource },
            isScoActive = isScoActive,
            activeInputDevice = activeInputDevice,
            estimatedInputPlusDisplayMs = estimatedInputPlusDisplayMs,
            activeOutputDevices = activeOutputDevices
        )

        /**
         * Keeps serialized JSON valid under RFC 8259 while also safe to embed directly as a
         * JavaScript object literal inside `WebView.evaluateJavascript(...)`.
         */
        internal fun sanitizeJsonForJsEval(json: String): String =
            json
                .replace("\u2028", "\\u2028")
                .replace("\u2029", "\\u2029")
                .replace("</", "<\\/")
    }
}
