package com.ojussinghal.learnmusic

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicBoolean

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

    fun clearIfMatches(route: AudioRouteInfo) {
        synchronized(lock) {
            if (lastPublishedRoute == route) {
                lastPublishedRoute = null
            }
        }
    }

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
 * 3. Wraps `AudioManager.AudioDeviceCallback` plus dynamic SCO/communication/mode listeners
 *    (`OnCommunicationDeviceChangedListener` & `OnModeChangedListener` on API 31+;
 *    `ACTION_SCO_AUDIO_STATE_UPDATED` BroadcastReceiver on API 26..30) with deduplicated,
 *    stop-guarded delivery to the WebView.
 */
class AudioRouteMonitor(
    private val audioManager: AudioManager?,
    private val mainHandler: Handler? = null,
    private val appContext: Context? = null,
    private val onRouteChanged: (AudioRouteInfo) -> Unit = {}
) {
    constructor(
        context: Context,
        onRouteChanged: (AudioRouteInfo) -> Unit = {}
    ) : this(
        audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager,
        mainHandler = Handler(Looper.getMainLooper()),
        appContext = context.applicationContext ?: context,
        onRouteChanged = onRouteChanged
    )

    internal var dispatchPoster: ((Runnable) -> Unit)? = null

    private val lifecycleLock = Any()
    private val active = AtomicBoolean(false)
    private var deviceCallback: AudioDeviceCallback? = null
    private var commDeviceListener: Any? = null
    private var modeChangedListener: Any? = null
    private var scoStateReceiver: BroadcastReceiver? = null

    private val dispatcher = RouteChangeDispatcher(::dispatchRoute)

    private fun dispatchRoute(route: AudioRouteInfo) {
        if (!active.get()) {
            dispatcher.clearIfMatches(route)
            return
        }
        val task = Runnable {
            if (active.get()) {
                onRouteChanged(route)
            } else {
                dispatcher.clearIfMatches(route)
            }
        }
        val poster = dispatchPoster
        val handler = mainHandler
        when {
            poster != null -> poster(task)
            handler != null -> handler.post(task)
            else -> task.run()
        }
    }

    private fun callbackExecutor(): Executor = Executor { runnable ->
        val poster = dispatchPoster
        val handler = mainHandler
        when {
            poster != null -> poster(runnable)
            handler != null -> handler.post(runnable)
            else -> runnable.run()
        }
    }

    /**
     * Registers `AudioDeviceCallback` and dynamic SCO/communication/mode listeners (idempotent),
     * and checks whether the route changed since the last published snapshot (e.g., earbuds
     * connected/disconnected while paused).
     */
    fun start() {
        val mgr = audioManager
        if (mgr == null) {
            active.set(true)
            return
        }
        synchronized(lifecycleLock) {
            active.set(true)
            if (deviceCallback != null) return
            val cb = object : AudioDeviceCallback() {
                override fun onAudioDevicesAdded(addedDevices: Array<AudioDeviceInfo>) {
                    if (active.get()) refreshAndNotify()
                }

                override fun onAudioDevicesRemoved(removedDevices: Array<AudioDeviceInfo>) {
                    if (active.get()) refreshAndNotify()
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

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val exec = callbackExecutor()
                commDeviceListener = Api31Listeners.registerCommunicationDeviceListener(mgr, exec) {
                    if (active.get()) refreshAndNotify()
                }
                modeChangedListener = Api31Listeners.registerModeChangedListener(mgr, exec) {
                    if (active.get()) refreshAndNotify()
                }
            } else {
                val ctx = appContext
                if (ctx != null) {
                    val receiver = object : BroadcastReceiver() {
                        override fun onReceive(context: Context?, intent: Intent?) {
                            if (active.get()) refreshAndNotify()
                        }
                    }
                    try {
                        ContextCompat.registerReceiver(
                            ctx,
                            receiver,
                            IntentFilter(AudioManager.ACTION_SCO_AUDIO_STATE_UPDATED),
                            ContextCompat.RECEIVER_NOT_EXPORTED
                        )
                        scoStateReceiver = receiver
                    } catch (e: Exception) {
                        Log.w(TAG, "SCO BroadcastReceiver registration failed: ${e.message}")
                    }
                }
            }
        }
        if (active.get()) {
            refreshAndNotify()
        }
    }

    /**
     * Unregisters all audio-route callbacks and suppresses any in-flight or queued route
     * dispatches. Preserves the last delivered route in [dispatcher] so any connect/disconnect
     * while paused triggers a clean update on the next [start].
     */
    fun stop() {
        val mgr = audioManager
        val ctx = appContext
        val cb: AudioDeviceCallback?
        val commListener: Any?
        val modeListener: Any?
        val receiver: BroadcastReceiver?
        synchronized(lifecycleLock) {
            active.set(false)
            cb = deviceCallback
            deviceCallback = null
            commListener = commDeviceListener
            commDeviceListener = null
            modeListener = modeChangedListener
            modeChangedListener = null
            receiver = scoStateReceiver
            scoStateReceiver = null
        }
        if (mgr != null && cb != null) {
            try {
                mgr.unregisterAudioDeviceCallback(cb)
            } catch (e: Exception) {
                Log.w(TAG, "AudioDeviceCallback unregister failed: ${e.message}")
            }
        }
        if (mgr != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (commListener != null) {
                Api31Listeners.unregisterCommunicationDeviceListener(mgr, commListener)
            }
            if (modeListener != null) {
                Api31Listeners.unregisterModeChangedListener(mgr, modeListener)
            }
        }
        if (ctx != null && receiver != null) {
            try {
                ctx.unregisterReceiver(receiver)
            } catch (e: Exception) {
                Log.w(TAG, "SCO BroadcastReceiver unregister failed: ${e.message}")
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
            val activeInput = queryActiveRecordingDevice(mgr)
            val scoActive = isBluetoothScoActive(mgr, activeInput)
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
     * Queries the current route and notifies [onRouteChanged] only when active and when it differs
     * from the previous published route.
     */
    fun refreshAndNotify(): AudioRouteInfo {
        val route = currentRouteInfo()
        if (active.get()) {
            dispatcher.publishIfChanged(route)
        }
        return route
    }

    private fun toSnapshot(info: AudioDeviceInfo): AudioDeviceSnapshot = AudioDeviceSnapshot(
        type = info.type,
        productName = normalizeHardwareProductName(info.type, info.productName?.toString()),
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
    private fun isBluetoothScoActive(
        mgr: AudioManager,
        activeInput: AudioDeviceSnapshot? = null
    ): Boolean {
        return try {
            val commType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                mgr.communicationDevice?.type
            } else {
                null
            }
            val mode = mgr.mode
            val legacySco = isLegacyBluetoothScoOn(mgr)
            evaluateBluetoothScoActive(
                sdkInt = Build.VERSION.SDK_INT,
                audioMode = mode,
                communicationDeviceType = commType,
                isLegacyScoOn = legacySco,
                activeRecordingDeviceType = activeInput?.type
            )
        } catch (_: Exception) {
            false
        }
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private object Api31Listeners {
        fun registerCommunicationDeviceListener(
            mgr: AudioManager,
            executor: Executor,
            onChanged: () -> Unit
        ): Any? {
            val listener = AudioManager.OnCommunicationDeviceChangedListener { _ -> onChanged() }
            return try {
                mgr.addOnCommunicationDeviceChangedListener(executor, listener)
                listener
            } catch (e: Exception) {
                Log.w(TAG, "OnCommunicationDeviceChangedListener registration failed: ${e.message}")
                null
            }
        }

        fun unregisterCommunicationDeviceListener(mgr: AudioManager, listener: Any) {
            val typed = listener as? AudioManager.OnCommunicationDeviceChangedListener ?: return
            try {
                mgr.removeOnCommunicationDeviceChangedListener(typed)
            } catch (e: Exception) {
                Log.w(TAG, "OnCommunicationDeviceChangedListener unregister failed: ${e.message}")
            }
        }

        fun registerModeChangedListener(
            mgr: AudioManager,
            executor: Executor,
            onChanged: () -> Unit
        ): Any? {
            val listener = AudioManager.OnModeChangedListener { _ -> onChanged() }
            return try {
                mgr.addOnModeChangedListener(executor, listener)
                listener
            } catch (e: Exception) {
                Log.w(TAG, "OnModeChangedListener registration failed: ${e.message}")
                null
            }
        }

        fun unregisterModeChangedListener(mgr: AudioManager, listener: Any) {
            val typed = listener as? AudioManager.OnModeChangedListener ?: return
            try {
                mgr.removeOnModeChangedListener(typed)
            } catch (e: Exception) {
                Log.w(TAG, "OnModeChangedListener unregister failed: ${e.message}")
            }
        }
    }

    internal interface AudioModeOps {
        fun getMode(): Int
        fun setMode(mode: Int)
        fun hasCommunicationDevice(): Boolean
        fun clearCommunicationDevice()
        fun isLegacyBluetoothScoOn(): Boolean
        fun stopLegacyBluetoothSco(): Boolean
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

        const val BUILTIN_SPEAKER_LABEL = "Built-in Speaker"
        const val BUILTIN_EARPIECE_LABEL = "Built-in Earpiece"
        const val BUILTIN_MIC_LABEL = "Built-in Mic"

        private val HARDWARE_MODEL_CODE_REGEX =
            Regex("^[A-Za-z0-9][A-Za-z0-9._-]*[0-9][A-Za-z0-9._-]*$")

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
         * Pure-Kotlin evaluation of whether Bluetooth HFP/SCO is actively engaged.
         *
         * On Android 12+ (API 31+), `AudioManager.communicationDevice` often reports the system's
         * default communication device (`TYPE_BLUETOOTH_SCO`) whenever BT earbuds are paired —
         * even in `MODE_NORMAL` while 48 kHz A2DP stereo media playback is active. We therefore
         * require a voice/communication audio mode (`MODE_IN_COMMUNICATION`, `MODE_IN_CALL`, or
         * API 33+ `MODE_COMMUNICATION_REDIRECT`), an explicit legacy SCO flag, or an active
         * recording configuration on `TYPE_BLUETOOTH_SCO` before reporting active SCO.
         */
        @SuppressLint("InlinedApi")
        internal fun evaluateBluetoothScoActive(
            sdkInt: Int,
            audioMode: Int,
            communicationDeviceType: Int?,
            isLegacyScoOn: Boolean,
            activeRecordingDeviceType: Int? = null
        ): Boolean {
            if (activeRecordingDeviceType == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                return true
            }
            val inVoiceMode = audioMode == AudioManager.MODE_IN_COMMUNICATION ||
                audioMode == AudioManager.MODE_IN_CALL ||
                (sdkInt >= Build.VERSION_CODES.TIRAMISU &&
                    audioMode == AudioManager.MODE_COMMUNICATION_REDIRECT)
            if (activeRecordingDeviceType == AudioDeviceInfo.TYPE_BLE_HEADSET && inVoiceMode) {
                return true
            }
            if (sdkInt >= Build.VERSION_CODES.S) {
                if (communicationDeviceType == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                    return inVoiceMode || isLegacyScoOn
                }
                if (communicationDeviceType == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                    return inVoiceMode
                }
                return inVoiceMode && isLegacyScoOn
            }
            return isLegacyScoOn
        }

        /**
         * Returns `true` when [mode] represents an active telephony/call/ringtone/call-redirect
         * session whose routing must never be disturbed by [ensureA2dpMediaMode].
         */
        @SuppressLint("InlinedApi")
        internal fun isProtectedCallMode(
            mode: Int,
            sdkInt: Int = Build.VERSION.SDK_INT
        ): Boolean =
            mode == AudioManager.MODE_IN_CALL ||
                mode == AudioManager.MODE_RINGTONE ||
                (sdkInt >= Build.VERSION_CODES.R && mode == AudioManager.MODE_CALL_SCREENING) ||
                (sdkInt >= Build.VERSION_CODES.TIRAMISU &&
                    (mode == AudioManager.MODE_CALL_REDIRECT ||
                        mode == AudioManager.MODE_COMMUNICATION_REDIRECT))

        /**
         * Maps raw Android `AudioDeviceInfo.productName` values to human-friendly labels for
         * built-in endpoints (which Android otherwise populates with raw hardware model codes like
         * `SM-S928B` or `CPH2581`), while preserving trimmed names for external devices.
         */
        @SuppressLint("InlinedApi")
        internal fun normalizeHardwareProductName(
            deviceType: Int,
            rawProductName: String?
        ): String = when (deviceType) {
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER,
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE -> BUILTIN_SPEAKER_LABEL
            AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> BUILTIN_EARPIECE_LABEL
            AudioDeviceInfo.TYPE_BUILTIN_MIC -> BUILTIN_MIC_LABEL
            else -> rawProductName?.trim().orEmpty()
        }

        @SuppressLint("InlinedApi")
        private fun cleanResolvedOutputName(device: AudioDeviceSnapshot?): String {
            if (device == null) return ""
            val trimmed = device.productName.trim()
            if (device.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER ||
                device.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE
            ) {
                if (trimmed.isEmpty() || isLikelyRawHardwareModelCode(trimmed)) {
                    return BUILTIN_SPEAKER_LABEL
                }
            } else if (device.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                if (trimmed.isEmpty() || isLikelyRawHardwareModelCode(trimmed)) {
                    return BUILTIN_EARPIECE_LABEL
                }
            }
            return trimmed
        }

        private fun cleanResolvedInputName(device: AudioDeviceSnapshot?): String {
            if (device == null) return ""
            val trimmed = device.productName.trim()
            if (device.type == AudioDeviceInfo.TYPE_BUILTIN_MIC &&
                (trimmed.isEmpty() || isLikelyRawHardwareModelCode(trimmed))
            ) {
                return BUILTIN_MIC_LABEL
            }
            return trimmed
        }

        private fun isLikelyRawHardwareModelCode(name: String): Boolean {
            if (name.contains("speaker", ignoreCase = true) ||
                name.contains("mic", ignoreCase = true) ||
                name.contains("earpiece", ignoreCase = true)
            ) {
                return false
            }
            val model = Build.MODEL?.trim().orEmpty()
            if (model.isNotEmpty() && name.equals(model, ignoreCase = true)) {
                return true
            }
            return HARDWARE_MODEL_CODE_REGEX.matches(name)
        }

        /**
         * Safely forces `AudioManager.MODE_NORMAL` when in `MODE_IN_COMMUNICATION` and releases
         * Bluetooth SCO / communication routing so WebView `getUserMedia()` stays on Built-in Mic +
         * 48 kHz A2DP stereo output without disrupting active telephony calls, ringtones, or
         * call-redirect sessions.
         */
        @SuppressLint("InlinedApi")
        fun ensureA2dpMediaMode(audioManager: AudioManager?): Boolean {
            if (audioManager == null) return false
            val ops = object : AudioModeOps {
                override fun getMode(): Int = audioManager.mode
                override fun setMode(mode: Int) {
                    audioManager.mode = mode
                }

                override fun hasCommunicationDevice(): Boolean =
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                        audioManager.communicationDevice != null

                override fun clearCommunicationDevice() {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        audioManager.clearCommunicationDevice()
                    }
                }

                override fun isLegacyBluetoothScoOn(): Boolean =
                    isLegacyBluetoothScoOn(audioManager)

                override fun stopLegacyBluetoothSco(): Boolean =
                    stopLegacyBluetoothSco(audioManager)
            }
            return ensureA2dpMediaMode(ops, Build.VERSION.SDK_INT)
        }

        @SuppressLint("InlinedApi")
        internal fun ensureA2dpMediaMode(
            ops: AudioModeOps,
            sdkInt: Int = Build.VERSION.SDK_INT
        ): Boolean {
            var ok = true
            val currentMode = try {
                ops.getMode()
            } catch (e: Exception) {
                Log.w(TAG, "Failed reading AudioManager mode: ${e.message}")
                ok = false
                AudioManager.MODE_NORMAL
            }

            if (isProtectedCallMode(currentMode, sdkInt)) {
                return ok
            }

            try {
                if (currentMode == AudioManager.MODE_IN_COMMUNICATION) {
                    ops.setMode(AudioManager.MODE_NORMAL)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed setting AudioManager.MODE_NORMAL: ${e.message}")
                ok = false
            }

            if (sdkInt >= Build.VERSION_CODES.S) {
                try {
                    if (ops.hasCommunicationDevice()) {
                        ops.clearCommunicationDevice()
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Failed clearing communication device: ${e.message}")
                    ok = false
                }
                if (ops.isLegacyBluetoothScoOn() && !ops.stopLegacyBluetoothSco()) {
                    ok = false
                }
            } else {
                if (!ops.stopLegacyBluetoothSco()) {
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
            val outputName = cleanResolvedOutputName(bestOutput)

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
            val inputName = cleanResolvedInputName(bestInput)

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
