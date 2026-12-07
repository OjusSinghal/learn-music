package com.ojussinghal.learnmusic

import android.annotation.SuppressLint
import android.media.AudioDeviceInfo
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@SuppressLint("InlinedApi")
class AudioRouteMonitorTest {

    @Test
    fun classifiesAllOutputDeviceTypesDeterministically() {
        assertEquals("bluetooth_a2dp", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP))
        assertEquals("bluetooth_le", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BLE_HEADSET))
        assertEquals("bluetooth_le", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BLE_SPEAKER))
        assertEquals("bluetooth_le", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BLE_BROADCAST))
        assertEquals("bluetooth_le", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_HEARING_AID))
        assertEquals("bluetooth_sco", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BLUETOOTH_SCO))
        assertEquals("wired", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_WIRED_HEADSET))
        assertEquals("wired", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_WIRED_HEADPHONES))
        assertEquals("wired", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_LINE_ANALOG))
        assertEquals("wired", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_LINE_DIGITAL))
        assertEquals("wired", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_AUX_LINE))
        assertEquals("usb", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_USB_HEADSET))
        assertEquals("usb", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_USB_DEVICE))
        assertEquals("usb", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_USB_ACCESSORY))
        assertEquals("speaker", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER))
        assertEquals("speaker", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE))
        assertEquals("speaker", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_BUILTIN_EARPIECE))
        assertEquals("speaker", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_HDMI))
        assertEquals("speaker", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_HDMI_ARC))
        assertEquals("speaker", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_HDMI_EARC))
        assertEquals("unknown", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_TELEPHONY))
        assertEquals("unknown", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_REMOTE_SUBMIX))
        assertEquals("unknown", AudioRouteMonitor.classifyOutputType(AudioDeviceInfo.TYPE_UNKNOWN))
        assertEquals("unknown", AudioRouteMonitor.classifyOutputType(-1))
    }

    @Test
    fun classifiesAllInputDeviceTypesDeterministically() {
        assertEquals("builtin", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_BUILTIN_MIC))
        assertEquals("wired", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_WIRED_HEADSET))
        assertEquals("wired", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_LINE_ANALOG))
        assertEquals("wired", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_LINE_DIGITAL))
        assertEquals("usb", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_USB_HEADSET))
        assertEquals("usb", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_USB_DEVICE))
        assertEquals("usb", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_USB_ACCESSORY))
        assertEquals("bluetooth_sco", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_BLUETOOTH_SCO))
        assertEquals("bluetooth_sco", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_BLE_HEADSET))
        assertEquals("unknown", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_TELEPHONY))
        assertEquals("unknown", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER))
        assertEquals("unknown", AudioRouteMonitor.classifyInputType(AudioDeviceInfo.TYPE_UNKNOWN))
    }

    @Test
    fun resolvesBuiltInSpeakerAndBuiltInMicBaseline() {
        val route = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_EARPIECE, "Pixel 9 Earpiece", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "  Pixel 9 Speaker  ", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_TELEPHONY, "Telephony", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_TELEPHONY, "Telephony", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Pixel 9 Mic", isSource = true)
            )
        )

        assertEquals("speaker", route.outputType)
        assertEquals("Pixel 9 Speaker", route.outputName)
        assertEquals("builtin", route.inputType)
        assertEquals("Pixel 9 Mic", route.inputName)
        assertFalse(route.isBluetoothOutput)
        assertFalse(route.isBluetoothScoInput)
        assertEquals(AudioRouteMonitor.DEFAULT_ANDROID_INPUT_PLUS_DISPLAY_MS, route.estimatedInputPlusDisplayMs)
        assertEquals(60, route.estimatedInputPlusDisplayMs)
        assertEquals(38, AudioRouteMonitor.DESKTOP_INPUT_PLUS_DISPLAY_MS)
    }

    @Test
    fun enforcesOutputPriorityBluetoothOverWiredUsbOverSpeaker() {
        // Bluetooth A2DP > Wired/USB > Built-in Speaker
        val btWins = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_WIRED_HEADPHONES, "Studio Headphones", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_USB_HEADSET, "USB-C DAC", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, "AirPods Pro", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Built-in Mic", isSource = true)
            )
        )
        assertEquals("bluetooth_a2dp", btWins.outputType)
        assertEquals("AirPods Pro", btWins.outputName)
        assertTrue(btWins.isBluetoothOutput)
        assertFalse(btWins.isBluetoothScoInput)

        // USB Audio > Built-in Speaker
        val usbWins = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_USB_DEVICE, "Focusrite USB", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Built-in Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_USB_DEVICE, "Focusrite USB", isSource = true)
            )
        )
        assertEquals("usb", usbWins.outputType)
        assertEquals("Focusrite USB", usbWins.outputName)
        assertEquals("usb", usbWins.inputType)
        assertEquals("Focusrite USB", usbWins.inputName)
        assertFalse(usbWins.isBluetoothOutput)
        assertFalse(usbWins.isBluetoothScoInput)

        // Wired Headset > Built-in Speaker
        val wiredWins = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_WIRED_HEADSET, "3.5mm Headset", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Built-in Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_WIRED_HEADSET, "3.5mm Headset", isSource = true)
            )
        )
        assertEquals("wired", wiredWins.outputType)
        assertEquals("3.5mm Headset", wiredWins.outputName)
        assertEquals("wired", wiredWins.inputType)
        assertFalse(wiredWins.isBluetoothOutput)
        assertFalse(wiredWins.isBluetoothScoInput)

        // Explicit priority ordering assertions
        assertTrue(
            AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) >
                AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_USB_HEADSET)
        )
        assertTrue(
            AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BLE_HEADSET) >
                AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_USB_HEADSET)
        )
        assertTrue(
            AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BLE_SPEAKER) >
                AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_WIRED_HEADSET)
        )
        assertTrue(
            AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_WIRED_HEADSET) >
                AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)
        )
        assertTrue(
            AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_WIRED_HEADPHONES) >
                AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)
        )
        assertTrue(
            AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) >
                AudioRouteMonitor.outputPriority(AudioDeviceInfo.TYPE_BUILTIN_EARPIECE)
        )
    }

    @Test
    fun resolvesBleAudioHeadsetAndSpeakerOutputs() {
        val bleHeadset = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_WIRED_HEADPHONES, "Wired", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLE_HEADSET, "Pixel Buds Pro 2", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Built-in Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLE_HEADSET, "Pixel Buds Pro 2", isSource = true)
            ),
            isScoActive = false
        )
        assertEquals("bluetooth_le", bleHeadset.outputType)
        assertEquals("Pixel Buds Pro 2", bleHeadset.outputName)
        assertEquals("builtin", bleHeadset.inputType)
        assertTrue(bleHeadset.isBluetoothOutput)
        assertFalse(bleHeadset.isBluetoothScoInput)

        val bleSpeaker = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLE_SPEAKER, "JBL LE Speaker", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Built-in Mic", isSource = true)
            )
        )
        assertEquals("bluetooth_le", bleSpeaker.outputType)
        assertEquals("JBL LE Speaker", bleSpeaker.outputName)
        assertTrue(bleSpeaker.isBluetoothOutput)
        assertFalse(bleSpeaker.isBluetoothScoInput)
    }

    @Test
    fun avoidsFalseScoWarningWhenA2dpEarbudsAdvertiseDormantScoInput() {
        val route = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Phone Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Galaxy Buds", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, "Galaxy Buds", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Galaxy Buds", isSource = true)
            ),
            isScoActive = false
        )

        assertEquals("bluetooth_a2dp", route.outputType)
        assertEquals("Galaxy Buds", route.outputName)
        assertEquals("builtin", route.inputType)
        assertEquals("Phone Mic", route.inputName)
        assertTrue(route.isBluetoothOutput)
        assertFalse(route.isBluetoothScoInput)
    }

    @Test
    fun detectsBluetoothScoCollapseViaFlagActiveRecordingOrFallback() {
        // 1. Active SCO flag overrides A2DP + Built-in Mic
        val scoActiveRoute = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Phone Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, "AirPods", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "AirPods HFP", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "AirPods HFP", isSource = true)
            ),
            isScoActive = true
        )
        assertEquals("bluetooth_sco", scoActiveRoute.outputType)
        assertEquals("AirPods HFP", scoActiveRoute.outputName)
        assertEquals("bluetooth_sco", scoActiveRoute.inputType)
        assertEquals("AirPods HFP", scoActiveRoute.inputName)
        assertTrue(scoActiveRoute.isBluetoothOutput)
        assertTrue(scoActiveRoute.isBluetoothScoInput)

        // 2. Active recording configuration directly reporting SCO input
        val activeRecSco = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, "Sony WF-1000XM5", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Sony WF-1000XM5", isSource = true)
            ),
            isScoActive = false,
            activeInputDevice = AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Sony WF-1000XM5", isSource = true)
        )
        assertEquals("bluetooth_a2dp", activeRecSco.outputType)
        assertEquals("bluetooth_sco", activeRecSco.inputType)
        assertEquals("Sony WF-1000XM5", activeRecSco.inputName)
        assertTrue(activeRecSco.isBluetoothOutput)
        assertTrue(activeRecSco.isBluetoothScoInput)

        // 3. SCO-only endpoint fallback when no other output/input exists
        val scoOnly = AudioRouteMonitor.resolveRoute(
            outputs = listOf(AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Mono BT", isSink = true)),
            inputs = listOf(AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Mono BT", isSource = true)),
            isScoActive = false
        )
        assertEquals("bluetooth_sco", scoOnly.outputType)
        assertEquals("bluetooth_sco", scoOnly.inputType)
        assertTrue(scoOnly.isBluetoothOutput)
        assertTrue(scoOnly.isBluetoothScoInput)

        // 4. Calls-only BT SCO paired while media plays on Speaker (isScoActive = false)
        val callsOnlyBt = AudioRouteMonitor.resolveRoute(
            outputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Phone Speaker", isSink = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Car HandsFree", isSink = true)
            ),
            inputs = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "Car HandsFree", isSource = true)
            ),
            isScoActive = false
        )
        assertEquals("speaker", callsOnlyBt.outputType)
        assertFalse(callsOnlyBt.isBluetoothOutput)
        assertEquals("builtin", callsOnlyBt.inputType)
        assertFalse(callsOnlyBt.isBluetoothScoInput)
    }

    @Test
    fun resolvesCombinedDeviceListAndHandlesEmptyOrUnknownEndpoints() {
        val combined = AudioRouteMonitor.resolveFromAllDevices(
            listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true, isSource = false),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_USB_HEADSET, "USB-C Earbuds", isSink = true, isSource = true),
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSink = false, isSource = true)
            )
        )
        assertEquals("usb", combined.outputType)
        assertEquals("USB-C Earbuds", combined.outputName)
        assertEquals("usb", combined.inputType)
        assertEquals("USB-C Earbuds", combined.inputName)
        assertFalse(combined.isBluetoothOutput)
        assertFalse(combined.isBluetoothScoInput)

        val empty = AudioRouteMonitor.resolveRoute(emptyList(), emptyList())
        assertEquals(AudioRouteMonitor.UNKNOWN_ROUTE, empty)
        assertEquals("unknown", empty.outputType)
        assertEquals("unknown", empty.inputType)
        assertFalse(empty.isBluetoothOutput)
        assertFalse(empty.isBluetoothScoInput)
        assertEquals(60, empty.estimatedInputPlusDisplayMs)
    }

    @Test
    fun serializesCanonicalJsonAndEscapesAdversarialDeviceNames() {
        val trickyOut = "Ojus's AirPods \"Pro\" \\ </script>\nLine2\u2028Sep\u2029End"
        val trickyIn = "Studio\tMic \"Main\" \\ 1"
        val route = AudioRouteInfo(
            outputType = "bluetooth_a2dp",
            outputName = trickyOut,
            inputType = "builtin",
            inputName = trickyIn,
            isBluetoothOutput = true,
            isBluetoothScoInput = false,
            estimatedInputPlusDisplayMs = 60
        )

        val jsonStr = route.toJson()
        // Safe for direct embedding in WebView.evaluateJavascript(...)
        assertFalse("Raw U+2028 must be escaped", jsonStr.contains("\u2028"))
        assertFalse("Raw U+2029 must be escaped", jsonStr.contains("\u2029"))
        assertFalse("Raw </ sequence must be escaped", jsonStr.contains("</"))

        // Exact RFC 8259 JSON round-trip with all 7 required schema fields
        val parsed = JSONObject(jsonStr)
        assertEquals(7, parsed.length())
        assertEquals("bluetooth_a2dp", parsed.getString("outputType"))
        assertEquals(trickyOut, parsed.getString("outputName"))
        assertEquals("builtin", parsed.getString("inputType"))
        assertEquals(trickyIn, parsed.getString("inputName"))
        assertTrue(parsed.getBoolean("isBluetoothOutput"))
        assertFalse(parsed.getBoolean("isBluetoothScoInput"))
        assertEquals(60, parsed.getInt("estimatedInputPlusDisplayMs"))
    }

    @Test
    fun deduplicatesIdenticalRoutesAndEmitsGenuineTransitions() {
        val emitted = mutableListOf<AudioRouteInfo>()
        val dispatcher = RouteChangeDispatcher { emitted.add(it) }

        val speaker = AudioRouteInfo("speaker", "Speaker", "builtin", "Mic", false, false, 60)
        val speakerCopy = AudioRouteInfo("speaker", "Speaker", "builtin", "Mic", false, false, 60)
        val btA2dp = AudioRouteInfo("bluetooth_a2dp", "AirPods Pro", "builtin", "Mic", true, false, 60)
        val wired = AudioRouteInfo("wired", "Headphones", "wired", "Headphones", false, false, 60)

        assertNull(dispatcher.lastRoute())
        assertTrue(dispatcher.publishIfChanged(speaker))
        assertFalse(dispatcher.publishIfChanged(speaker))
        assertFalse(dispatcher.publishIfChanged(speakerCopy))
        assertEquals(1, emitted.size)
        assertEquals(speaker, dispatcher.lastRoute())

        assertTrue(dispatcher.publishIfChanged(btA2dp))
        assertFalse(dispatcher.publishIfChanged(btA2dp))
        assertTrue(dispatcher.publishIfChanged(wired))
        assertTrue(dispatcher.publishIfChanged(btA2dp))
        assertEquals(listOf(speaker, btA2dp, wired, btA2dp), emitted)

        // Reset allows the same route to emit again
        dispatcher.reset()
        assertNull(dispatcher.lastRoute())
        assertTrue(dispatcher.publishIfChanged(btA2dp))
        assertEquals(5, emitted.size)
    }

    @Test
    fun handlesNullAudioManagerAndJsBridgeDelegationCleanly() {
        assertFalse(AudioRouteMonitor.ensureA2dpMediaMode(null))

        val events = mutableListOf<AudioRouteInfo>()
        val monitor = AudioRouteMonitor(audioManager = null, mainHandler = null) { events.add(it) }
        monitor.start()
        assertEquals(AudioRouteMonitor.UNKNOWN_ROUTE, monitor.currentRouteInfo())
        assertEquals(AudioRouteMonitor.UNKNOWN_ROUTE, monitor.ensureA2dpMediaMode())
        assertEquals(1, events.size)
        // Second call with identical UNKNOWN_ROUTE is deduplicated
        monitor.ensureA2dpMediaModeJson()
        assertEquals(1, events.size)
        monitor.stop()

        var ensuredCount = 0
        val btJson = AudioRouteInfo("bluetooth_a2dp", "Buds", "builtin", "Mic", true, false, 60).toJson()
        val bridge = AndroidJsBridge(
            onSetKeepScreenOn = {},
            onDownloadDatasetZip = {},
            onExportManifestJson = { _, _ -> },
            onGetConnectedMidiDevices = { "[]" },
            onGetAudioRoutingInfo = { btJson },
            onEnsureA2dpMediaMode = {
                ensuredCount++
                btJson
            }
        )
        assertEquals(btJson, bridge.getAudioRoutingInfo())
        assertEquals(btJson, bridge.ensureA2dpMediaMode())
        assertEquals(1, ensuredCount)
    }

    @Test
    fun prefersApi33ActiveOutputDevicesOverPairedButInactiveBluetoothA2dp() {
        val pairedOutputs = listOf(
            AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Phone Speaker", isSink = true),
            AudioDeviceSnapshot(AudioDeviceInfo.TYPE_WIRED_HEADPHONES, "Studio Headphones", isSink = true),
            AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, "AirPods Pro", isSink = true)
        )
        val inputs = listOf(
            AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSource = true)
        )

        // 1. User switched Media Output to Built-in Speaker while AirPods remain paired
        val speakerActive = AudioRouteMonitor.resolveRoute(
            outputs = pairedOutputs,
            inputs = inputs,
            isScoActive = false,
            activeOutputDevices = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Phone Speaker", isSink = true)
            )
        )
        assertEquals("speaker", speakerActive.outputType)
        assertEquals("Phone Speaker", speakerActive.outputName)
        assertFalse(speakerActive.isBluetoothOutput)

        // 2. User switched Media Output to Wired Headphones while AirPods remain paired
        val wiredActive = AudioRouteMonitor.resolveFromAllDevices(
            devices = pairedOutputs + inputs,
            isScoActive = false,
            activeOutputDevices = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_WIRED_HEADPHONES, "Studio Headphones", isSink = true)
            )
        )
        assertEquals("wired", wiredActive.outputType)
        assertEquals("Studio Headphones", wiredActive.outputName)
        assertFalse(wiredActive.isBluetoothOutput)

        // 3. Non-media activeOutputDevices (e.g., TYPE_TELEPHONY) falls back cleanly to outputs
        val fallbackToOutputs = AudioRouteMonitor.resolveRoute(
            outputs = pairedOutputs,
            inputs = inputs,
            isScoActive = false,
            activeOutputDevices = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_TELEPHONY, "Telephony", isSink = true)
            )
        )
        assertEquals("bluetooth_a2dp", fallbackToOutputs.outputType)
        assertTrue(fallbackToOutputs.isBluetoothOutput)

        // 4. Active Bluetooth SCO still overrides activeOutputDevices when SCO sink is present
        val scoOverride = AudioRouteMonitor.resolveRoute(
            outputs = pairedOutputs + AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "AirPods HFP", isSink = true),
            inputs = inputs + AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, "AirPods HFP", isSource = true),
            isScoActive = true,
            activeOutputDevices = listOf(
                AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Phone Speaker", isSink = true)
            )
        )
        assertEquals("bluetooth_sco", scoOverride.outputType)
        assertEquals("bluetooth_sco", scoOverride.inputType)
        assertTrue(scoOverride.isBluetoothOutput)
        assertTrue(scoOverride.isBluetoothScoInput)
    }

    @Test
    fun handlesSanitizeJsonForJsEvalAndActiveInputAndScoEdgeCases() {
        // 1. Direct sanitizeJsonForJsEval escaping for WebView evaluateJavascript safety (incl. MIDI JSON arrays)
        val rawArrayJson = "[\"Ojus's </script>\\nKeyboard\u2028Line\u2029End\"]"
        val sanitized = AudioRouteMonitor.sanitizeJsonForJsEval(rawArrayJson)
        assertFalse(sanitized.contains("</"))
        assertFalse(sanitized.contains("\u2028"))
        assertFalse(sanitized.contains("\u2029"))
        assertTrue(sanitized.contains("<\\/script>"))
        assertTrue(sanitized.contains("\\u2028"))
        assertTrue(sanitized.contains("\\u2029"))
        val roundTripped = org.json.JSONArray(sanitized)
        assertEquals("Ojus's </script>\nKeyboard\u2028Line\u2029End", roundTripped.getString(0))

        // 2. activeInputDevice with INPUT_UNKNOWN type falls back to best device in inputs
        val unknownActiveFallback = AudioRouteMonitor.resolveRoute(
            outputs = listOf(AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true)),
            inputs = listOf(AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Internal Mic", isSource = true)),
            isScoActive = false,
            activeInputDevice = AudioDeviceSnapshot(AudioDeviceInfo.TYPE_TELEPHONY, "Telephony", isSource = true)
        )
        assertEquals("builtin", unknownActiveFallback.inputType)
        assertEquals("Internal Mic", unknownActiveFallback.inputName)
        assertFalse(unknownActiveFallback.isBluetoothScoInput)

        // 3. isScoActive=true with empty inputs still flags bluetooth_sco input warning
        val scoNoInputs = AudioRouteMonitor.resolveRoute(
            outputs = listOf(AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, "Speaker", isSink = true)),
            inputs = emptyList(),
            isScoActive = true
        )
        assertEquals("bluetooth_sco", scoNoInputs.inputType)
        assertTrue(scoNoInputs.isBluetoothScoInput)

        // 4. BLE Headset input loses to Built-in Mic when isScoActive=false, wins when isScoActive=true
        val bleInputs = listOf(
            AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BUILTIN_MIC, "Phone Mic", isSource = true),
            AudioDeviceSnapshot(AudioDeviceInfo.TYPE_BLE_HEADSET, "LE Buds Mic", isSource = true)
        )
        val bleInactive = AudioRouteMonitor.resolveRoute(emptyList(), bleInputs, isScoActive = false)
        assertEquals("builtin", bleInactive.inputType)
        assertFalse(bleInactive.isBluetoothScoInput)

        val bleActive = AudioRouteMonitor.resolveRoute(emptyList(), bleInputs, isScoActive = true)
        assertEquals("bluetooth_sco", bleActive.inputType)
        assertEquals("LE Buds Mic", bleActive.inputName)
        assertTrue(bleActive.isBluetoothScoInput)

        // 5. Explicit inputPriority ordering invariants
        assertTrue(
            AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_USB_HEADSET, false) >
                AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_WIRED_HEADSET, false)
        )
        assertTrue(
            AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_WIRED_HEADSET, false) >
                AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_BUILTIN_MIC, false)
        )
        assertTrue(
            AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_BUILTIN_MIC, false) >
                AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, false)
        )
        assertTrue(
            AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, true) >
                AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_BLE_HEADSET, true)
        )
        assertTrue(
            AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_BLE_HEADSET, true) >
                AudioRouteMonitor.inputPriority(AudioDeviceInfo.TYPE_USB_HEADSET, true)
        )
    }
}
