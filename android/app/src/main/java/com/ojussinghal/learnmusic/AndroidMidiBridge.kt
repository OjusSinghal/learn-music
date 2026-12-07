package com.ojussinghal.learnmusic

import android.content.Context
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiManager
import android.media.midi.MidiOutputPort
import android.media.midi.MidiReceiver
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONArray
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Native Android USB-C / OTG & Bluetooth MIDI Keyboard Bridge.
 * Uses `android.media.midi.MidiManager` to auto-connect physical MIDI keyboards and stream
 * zero-latency Note On / Note Off messages directly into `MidiInputManager` in the WebView.
 */
class AndroidMidiBridge(
    context: Context,
    private val onNoteOn: (note: Int, velocity: Int) -> Unit,
    private val onNoteOff: (note: Int) -> Unit,
    private val onDevicesChanged: (deviceNames: List<String>) -> Unit
) {
    private val midiManager: MidiManager? =
        context.getSystemService(Context.MIDI_SERVICE) as? MidiManager
    private val mainHandler = Handler(Looper.getMainLooper())

    private val stopped = AtomicBoolean(false)
    private val stateLock = Any()
    private val pendingOpenIds = HashSet<Int>()

    private val openDevices = ConcurrentHashMap<Int, MidiDevice>()
    private val openPorts = ConcurrentHashMap<Int, MutableList<MidiOutputPort>>()
    private val deviceNames = ConcurrentHashMap<Int, String>()

    private var deviceCallback: MidiManager.DeviceCallback? = null

    fun start() {
        val mgr = midiManager ?: return
        val cb = object : MidiManager.DeviceCallback() {
            override fun onDeviceAdded(device: MidiDeviceInfo) {
                connectDeviceIfSource(mgr, device)
            }

            override fun onDeviceRemoved(device: MidiDeviceInfo) {
                disconnectDevice(device.id, notify = true)
            }
        }
        synchronized(stateLock) {
            if (deviceCallback != null) return
            stopped.set(false)
            deviceCallback = cb
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                mgr.registerDeviceCallback(
                    MidiManager.TRANSPORT_MIDI_BYTE_STREAM,
                    { r -> mainHandler.post(r) },
                    cb
                )
                mgr.getDevicesForTransport(MidiManager.TRANSPORT_MIDI_BYTE_STREAM).forEach { info ->
                    connectDeviceIfSource(mgr, info)
                }
            } else {
                @Suppress("DEPRECATION")
                mgr.registerDeviceCallback(cb, mainHandler)
                @Suppress("DEPRECATION")
                mgr.devices.forEach { info ->
                    connectDeviceIfSource(mgr, info)
                }
            }
        } catch (e: Exception) {
            synchronized(stateLock) {
                if (deviceCallback === cb) {
                    deviceCallback = null
                }
            }
            Log.w(TAG, "MIDI initialization skipped: ${e.message}")
        }
    }

    fun getConnectedDeviceNames(): List<String> = deviceNames.values.distinct().sorted()

    fun getConnectedDevicesJson(): String {
        val arr = JSONArray()
        getConnectedDeviceNames().forEach { arr.put(it) }
        return arr.toString()
    }

    private fun connectDeviceIfSource(mgr: MidiManager, info: MidiDeviceInfo) {
        // An external MIDI keyboard exposes OUTPUT ports (sending MIDI out from keyboard into Android)
        if (stopped.get() || info.outputPortCount <= 0) return

        val shouldOpen = synchronized(stateLock) {
            if (stopped.get() || openDevices.containsKey(info.id) || pendingOpenIds.contains(info.id)) {
                false
            } else {
                pendingOpenIds.add(info.id)
                true
            }
        }
        if (!shouldOpen) return

        val props = info.properties
        val label = props.getString(MidiDeviceInfo.PROPERTY_NAME)
            ?: props.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
            ?: "MIDI Device #${info.id}"

        try {
            mgr.openDevice(
                info,
                { device ->
                    val stillPending = synchronized(stateLock) {
                        pendingOpenIds.remove(info.id) && !stopped.get()
                    }
                    if (device == null) return@openDevice
                    if (!stillPending) {
                        try {
                            device.close()
                        } catch (_: Exception) {
                        }
                        return@openDevice
                    }

                    val ports = mutableListOf<MidiOutputPort>()
                    for (portIdx in 0 until info.outputPortCount) {
                        val port = try {
                            device.openOutputPort(portIdx)
                        } catch (_: Exception) {
                            null
                        }
                        if (port != null) {
                            val parser = MidiStreamParser(onNoteOn, onNoteOff)
                            port.connect(object : MidiReceiver() {
                                override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
                                    if (!stopped.get()) {
                                        parser.feed(msg, offset, count)
                                    }
                                }
                            })
                            ports.add(port)
                        }
                    }

                    if (ports.isEmpty()) {
                        try {
                            device.close()
                        } catch (_: Exception) {
                        }
                        return@openDevice
                    }

                    val registered = synchronized(stateLock) {
                        if (stopped.get() || openDevices.containsKey(info.id)) {
                            false
                        } else {
                            openDevices[info.id] = device
                            openPorts[info.id] = ports
                            deviceNames[info.id] = label
                            true
                        }
                    }
                    if (!registered) {
                        ports.forEach { port ->
                            try {
                                port.close()
                            } catch (_: Exception) {
                            }
                        }
                        try {
                            device.close()
                        } catch (_: Exception) {
                        }
                        return@openDevice
                    }
                    notifyDevicesChanged()
                },
                mainHandler
            )
        } catch (e: Exception) {
            synchronized(stateLock) {
                pendingOpenIds.remove(info.id)
            }
            Log.w(TAG, "Failed opening MIDI device $label: ${e.message}")
        }
    }

    private fun disconnectDevice(deviceId: Int, notify: Boolean = true) {
        val ports: List<MidiOutputPort>?
        val dev: MidiDevice?
        val hadDevice: Boolean
        synchronized(stateLock) {
            pendingOpenIds.remove(deviceId)
            ports = openPorts.remove(deviceId)
            dev = openDevices.remove(deviceId)
            val removedName = deviceNames.remove(deviceId)
            hadDevice = ports != null || dev != null || removedName != null
        }
        ports?.forEach { port ->
            try {
                port.close()
            } catch (_: Exception) {
            }
        }
        dev?.let {
            try {
                it.close()
            } catch (_: Exception) {
            }
        }
        if (notify && hadDevice && !stopped.get()) {
            notifyDevicesChanged()
        }
    }

    private fun notifyDevicesChanged() {
        if (stopped.get()) return
        val list = getConnectedDeviceNames()
        mainHandler.post {
            if (!stopped.get()) {
                onDevicesChanged(list)
            }
        }
    }

    fun stop() {
        stopped.set(true)
        val mgr = midiManager
        val cb: MidiManager.DeviceCallback?
        val idsToClose: List<Int>
        synchronized(stateLock) {
            cb = deviceCallback
            deviceCallback = null
            pendingOpenIds.clear()
            idsToClose = openDevices.keys.toList()
        }
        if (mgr != null && cb != null) {
            try {
                mgr.unregisterDeviceCallback(cb)
            } catch (_: Exception) {
            }
        }
        for (id in idsToClose) {
            disconnectDevice(id, notify = false)
        }
    }

    /**
     * Stateful MIDI 1.0 byte-stream parser handling running status, 2/3-byte channel messages,
     * system realtime bytes, and SysEx framing cleanly.
     */
    internal class MidiStreamParser(
        private val onNoteOn: (note: Int, velocity: Int) -> Unit,
        private val onNoteOff: (note: Int) -> Unit
    ) {
        private var runningStatus = 0
        private var inSysEx = false
        private val dataBuf = IntArray(2)
        private var dataLen = 0
        private var expectedDataLen = 0

        fun feed(bytes: ByteArray, offset: Int, count: Int) {
            if (offset < 0 || count <= 0 || offset >= bytes.size) return
            val end = (offset.toLong() + count.toLong()).coerceAtMost(bytes.size.toLong()).toInt()
            for (i in offset until end) {
                val b = bytes[i].toInt() and 0xFF
                // System Realtime (0xF8..0xFF) can appear anywhere without disturbing running status or SysEx
                if (b >= 0xF8) continue

                if (b == 0xF0) {
                    inSysEx = true
                    runningStatus = 0
                    dataLen = 0
                    expectedDataLen = 0
                    continue
                }
                if (b == 0xF7) {
                    inSysEx = false
                    runningStatus = 0
                    dataLen = 0
                    expectedDataLen = 0
                    continue
                }

                if (b >= 0x80) {
                    // Per MIDI 1.0 spec, any non-realtime status byte (0x80..0xF6) terminates an
                    // unterminated SysEx message and proceeds into normal status handling.
                    inSysEx = false
                    if (b < 0xF0) {
                        runningStatus = b
                        dataLen = 0
                        expectedDataLen = expectedBytesForStatus(b)
                    } else {
                        // System common messages clear running status
                        runningStatus = 0
                        dataLen = 0
                        expectedDataLen = when (b) {
                            0xF1, 0xF3 -> 1
                            0xF2 -> 2
                            else -> 0
                        }
                    }
                    continue
                }

                if (inSysEx) continue

                if (expectedDataLen == 0) continue
                if (dataLen < dataBuf.size) {
                    dataBuf[dataLen] = b
                }
                dataLen++
                if (dataLen >= expectedDataLen) {
                    if (runningStatus != 0) {
                        dispatchChannelMessage(runningStatus, dataBuf[0], if (expectedDataLen >= 2) dataBuf[1] else 0)
                    } else {
                        expectedDataLen = 0
                    }
                    dataLen = 0
                }
            }
        }

        private fun expectedBytesForStatus(status: Int): Int = when (status and 0xF0) {
            0xC0, 0xD0 -> 1
            0x80, 0x90, 0xA0, 0xB0, 0xE0 -> 2
            else -> 0
        }

        private fun dispatchChannelMessage(status: Int, d1: Int, d2: Int) {
            when (status and 0xF0) {
                0x90 -> {
                    if (d2 > 0) onNoteOn(d1, d2) else onNoteOff(d1)
                }
                0x80 -> onNoteOff(d1)
            }
        }
    }

    companion object {
        private const val TAG = "LearnMusicMidi"
    }
}
