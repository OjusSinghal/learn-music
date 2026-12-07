package com.ojussinghal.learnmusic

import org.junit.Assert.assertEquals
import org.junit.Test

class AndroidMidiBridgeTest {

    @Test
    fun recoversFromAbortedSysExOnAnyNonRealtimeStatusByte() {
        val noteOns = mutableListOf<Pair<Int, Int>>()
        val noteOffs = mutableListOf<Int>()
        val parser = AndroidMidiBridge.MidiStreamParser(
            onNoteOn = { n, v -> noteOns.add(n to v) },
            onNoteOff = { n -> noteOffs.add(n) }
        )

        // Unterminated SysEx (0xF0 ... without 0xF7) interrupted by Note On 0x90 (in 0x80..0xF6):
        // MIDI 1.0 spec requires clearing inSysEx and immediately processing 0x90 as status.
        val abortedByNoteOn = byteArrayOf(
            0xF0.toByte(), 0x7E, 0x7F, 0x06,
            0x90.toByte(), 60, 100,
            0x80.toByte(), 60, 0
        )
        parser.feed(abortedByNoteOn, 0, abortedByNoteOn.size)
        assertEquals(listOf(60 to 100), noteOns)
        assertEquals(listOf(60), noteOffs)

        // Unterminated SysEx interrupted by System Common 0xF2 (2 data bytes) then Note On 0x91
        val abortedBySysCommon = byteArrayOf(
            0xF0.toByte(), 0x41, 0x10,
            0xF2.toByte(), 0x01, 0x02,
            0x91.toByte(), 64, 92
        )
        parser.feed(abortedBySysCommon, 0, abortedBySysCommon.size)
        assertEquals(listOf(60 to 100, 64 to 92), noteOns)

        // Realtime clock 0xF8 inside SysEx MUST NOT terminate SysEx; payload bytes stay ignored until 0xF7
        val realtimeInsideSysEx = byteArrayOf(
            0xF0.toByte(), 0x7E, 0xF8.toByte(), 60, 100, 0xF7.toByte(),
            0x90.toByte(), 67, 88
        )
        parser.feed(realtimeInsideSysEx, 0, realtimeInsideSysEx.size)
        assertEquals(listOf(60 to 100, 64 to 92, 67 to 88), noteOns)
    }

    @Test
    fun reassemblesMessagesAcrossFragmentedPacketsAndHonorsOffsetAndCount() {
        val noteOns = mutableListOf<Pair<Int, Int>>()
        val noteOffs = mutableListOf<Int>()
        val parser = AndroidMidiBridge.MidiStreamParser(
            onNoteOn = { n, v -> noteOns.add(n to v) },
            onNoteOff = { n -> noteOffs.add(n) }
        )

        // 1-byte-at-a-time fragmentation across Note On, running-status Note On, and Note Off
        val stream = byteArrayOf(
            0x90.toByte(), 60, 110,
            64, 95,
            0x80.toByte(), 60, 64
        )
        for (i in stream.indices) {
            parser.feed(stream, i, 1)
        }
        assertEquals(listOf(60 to 110, 64 to 95), noteOns)
        assertEquals(listOf(60), noteOffs)

        // 2+1 packet boundary split with non-zero offset & bounded count (surrounded by garbage)
        val padded1 = byteArrayOf(0x99.toByte(), 0x92.toByte(), 67, 0x99.toByte())
        val padded2 = byteArrayOf(0x00, 0x00, 84, 0x7F)
        parser.feed(padded1, offset = 1, count = 2) // 0x92, 67
        parser.feed(padded2, offset = 2, count = 1) // 84
        assertEquals(listOf(60 to 110, 64 to 95, 67 to 84), noteOns)

        // Out-of-bounds / negative / zero counts must be safely ignored
        parser.feed(byteArrayOf(0x90.toByte(), 72, 100), -1, 3)
        parser.feed(byteArrayOf(0x90.toByte(), 72, 100), 0, 0)
        parser.feed(byteArrayOf(0x90.toByte(), 72, 100), 10, 2)
        assertEquals(listOf(60 to 110, 64 to 95, 67 to 84), noteOns)

        // Integer-overflow count (offset + Int.MAX_VALUE) clamps safely to bytes.size and delivers [72, 100] under running status 0x92
        parser.feed(byteArrayOf(0x90.toByte(), 72, 100), 1, Int.MAX_VALUE)
        assertEquals(listOf(60 to 110, 64 to 95, 67 to 84, 72 to 100), noteOns)
    }

    @Test
    fun handlesRunningStatusTwoByteChannelMessagesAndMultiChannelNotes() {
        val noteOns = mutableListOf<Pair<Int, Int>>()
        val noteOffs = mutableListOf<Int>()
        val parser = AndroidMidiBridge.MidiStreamParser(
            onNoteOn = { n, v -> noteOns.add(n to v) },
            onNoteOff = { n -> noteOffs.add(n) }
        )

        val packet = byteArrayOf(
            // Ch 3 Note On with running status + velocity-0 Note Off + interleaved realtime 0xFE
            0x93.toByte(), 60, 100,
            62, 0xFE.toByte(), 90,
            60, 0,
            // 2-byte Program Change (0xC0) & Channel Pressure (0xD1) with running status
            0xC0.toByte(), 5, 6,
            0xD1.toByte(), 40,
            // 3-byte Control Change (0xB0) & Pitch Bend (0xE0)
            0xB0.toByte(), 64, 127,
            0xE0.toByte(), 0x00, 0x40,
            // Ch 15 Note On + Ch 15 Note Off
            0x9F.toByte(), 72, 120,
            0x8F.toByte(), 72, 64
        )
        parser.feed(packet, 0, packet.size)

        assertEquals(listOf(60 to 100, 62 to 90, 72 to 120), noteOns)
        assertEquals(listOf(60, 72), noteOffs)
    }

    @Test
    fun systemCommonMessagesClearRunningStatusAndIndependentParsersStayIsolated() {
        val noteOns = mutableListOf<Pair<Int, Int>>()
        val noteOffs = mutableListOf<Int>()
        val parser = AndroidMidiBridge.MidiStreamParser(
            onNoteOn = { n, v -> noteOns.add(n to v) },
            onNoteOff = { n -> noteOffs.add(n) }
        )

        // Establish running status 0x90, then verify each System Common byte (0xF1/0xF2/0xF3/0xF6) clears it
        val sysCommonTests = listOf(
            byteArrayOf(0x90.toByte(), 60, 100, 0xF1.toByte(), 0x10, 62, 100),
            byteArrayOf(0x90.toByte(), 64, 100, 0xF2.toByte(), 0x01, 0x02, 65, 100),
            byteArrayOf(0x90.toByte(), 67, 100, 0xF3.toByte(), 0x05, 69, 100),
            byteArrayOf(0x90.toByte(), 71, 100, 0xF6.toByte(), 72, 100)
        )
        for (pkt in sysCommonTests) {
            parser.feed(pkt, 0, pkt.size)
        }
        // Only the notes BEFORE each System Common message should fire; stray data bytes after must be ignored
        assertEquals(listOf(60 to 100, 64 to 100, 67 to 100, 71 to 100), noteOns)
        assertEquals(emptyList<Int>(), noteOffs)

        // Subsequent explicit status byte works normally
        val recovery = byteArrayOf(0x90.toByte(), 76, 99)
        parser.feed(recovery, 0, recovery.size)
        assertEquals(listOf(60 to 100, 64 to 100, 67 to 100, 71 to 100, 76 to 99), noteOns)

        // Two separate per-port MidiStreamParser instances remain completely isolated
        val portANotes = mutableListOf<Pair<Int, Int>>()
        val portBNotes = mutableListOf<Pair<Int, Int>>()
        val portA = AndroidMidiBridge.MidiStreamParser({ n, v -> portANotes.add(n to v) }, {})
        val portB = AndroidMidiBridge.MidiStreamParser({ n, v -> portBNotes.add(n to v) }, {})

        // Port A enters SysEx; Port B sends running-status notes unaffected by Port A's SysEx
        portA.feed(byteArrayOf(0xF0.toByte(), 0x7E), 0, 2)
        portB.feed(byteArrayOf(0x90.toByte(), 60, 80, 64, 85), 0, 5)
        portA.feed(byteArrayOf(0xF7.toByte(), 0x90.toByte(), 72, 90), 0, 4)

        assertEquals(listOf(72 to 90), portANotes)
        assertEquals(listOf(60 to 80, 64 to 85), portBNotes)
    }
}
