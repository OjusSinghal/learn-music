package com.ojussinghal.learnmusic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File

class MidiFileParserTest {

    private fun repoRoot(): File {
        var dir = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(4) {
            if (File(dir, "samples/amazing_grace.mid").exists()) return dir
            dir = dir.parentFile ?: dir
        }
        error("Could not locate repository root from ${System.getProperty("user.dir")}")
    }

    private fun writeUInt16BE(out: ByteArrayOutputStream, v: Int) {
        out.write((v shr 8) and 0xFF)
        out.write(v and 0xFF)
    }

    private fun writeUInt32BE(out: ByteArrayOutputStream, v: Long) {
        out.write(((v shr 24) and 0xFF).toInt())
        out.write(((v shr 16) and 0xFF).toInt())
        out.write(((v shr 8) and 0xFF).toInt())
        out.write((v and 0xFF).toInt())
    }

    private fun writeVlq(out: ByteArrayOutputStream, value: Int) {
        var v = value
        val buf = IntArray(4)
        var count = 0
        buf[count++] = v and 0x7F
        v = v ushr 7
        while (v > 0 && count < 4) {
            buf[count++] = (v and 0x7F) or 0x80
            v = v ushr 7
        }
        for (i in count - 1 downTo 0) {
            out.write(buf[i])
        }
    }

    private fun buildChunk(id: String, payload: ByteArray, declaredLength: Long = payload.size.toLong()): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(id.toByteArray(Charsets.US_ASCII))
        writeUInt32BE(out, declaredLength)
        out.write(payload)
        return out.toByteArray()
    }

    private fun buildSmf(
        format: Int = 0,
        ticksPerBeat: Int = 480,
        chunks: List<ByteArray>,
        numTracks: Int = chunks.size
    ): ByteArray {
        val out = ByteArrayOutputStream()
        out.write("MThd".toByteArray(Charsets.US_ASCII))
        writeUInt32BE(out, 6L)
        writeUInt16BE(out, format)
        writeUInt16BE(out, numTracks)
        writeUInt16BE(out, ticksPerBeat)
        for (chunk in chunks) {
            out.write(chunk)
        }
        return out.toByteArray()
    }

    private fun trackBytes(builder: ByteArrayOutputStream.() -> Unit): ByteArray {
        val out = ByteArrayOutputStream()
        out.builder()
        // End of Track meta event
        out.write(0x00)
        out.write(0xFF)
        out.write(0x2F)
        out.write(0x00)
        return out.toByteArray()
    }

    @Test
    fun parsesAmazingGraceMidiInto61KeySong() {
        val midiFile = File(repoRoot(), "samples/amazing_grace.mid")
        assertTrue("Expected samples/amazing_grace.mid to exist", midiFile.exists())

        val parsed = MidiFileParser.parse(midiFile.readBytes())
        assertFalse("Unexpected error: ${parsed.optString("error")}", parsed.has("error"))

        val notes = parsed.getJSONArray("notes")
        assertEquals("Expected exact 51 notes matching server.py/amazing_grace.json", 51, notes.length())
        assertEquals(51, parsed.getInt("total_notes"))
        assertEquals(90.0, parsed.getDouble("bpm"), 1e-3)
        assertEquals("Amazing Grace (Imported MIDI)", parsed.getString("title"))
        assertEquals(3, parsed.getInt("beatsPerMeasure"))
        assertEquals(2, parsed.getJSONArray("timeSignature").length())
        assertEquals(3, parsed.getJSONArray("timeSignature").getInt(0))
        assertEquals(4, parsed.getJSONArray("timeSignature").getInt(1))
        assertEquals("G", parsed.getString("keySignature"))
        assertEquals(480, parsed.getInt("ticks_per_beat"))

        var prevTime = -1.0
        for (i in 0 until notes.length()) {
            val n = notes.getJSONObject(i)
            val pitch = n.getInt("pitch")
            val time = n.getDouble("time")
            val hand = n.getString("hand")
            val clef = n.getString("clef")
            assertTrue("Pitch $pitch outside 61-key [36..96]", pitch in 36..96)
            assertTrue("Duration < 0.15s: ${n.getDouble("duration")}", n.getDouble("duration") >= 0.15)
            assertTrue("Negative onset time", time >= 0.0)
            assertTrue("Expected non-decreasing onset order ($time < $prevTime)", time >= prevTime)
            assertTrue("Unexpected hand: $hand", hand == "left" || hand == "right")
            assertEquals(if (hand == "left") "bass" else "treble", clef)
            prevTime = time
        }
    }

    @Test
    fun rejectsCorruptMidiHeader() {
        val parsed = MidiFileParser.parse("NOT_A_MIDI".toByteArray())
        assertTrue(parsed.has("error"))
        assertTrue(MidiFileParser.parse(ByteArray(0)).has("error"))
    }

    @Test
    fun midiStreamParserHandlesRunningStatusSysExAndRealtime() {
        val noteOns = mutableListOf<Pair<Int, Int>>()
        val noteOffs = mutableListOf<Int>()
        val parser = AndroidMidiBridge.MidiStreamParser(
            onNoteOn = { n, v -> noteOns.add(n to v) },
            onNoteOff = { n -> noteOffs.add(n) }
        )

        // Note On C4 vel=100, running status E4 vel=90, realtime clock 0xF8 interleaved,
        // running status C4 vel=0 (note off), SysEx ignored, explicit Note Off E4
        val packet = byteArrayOf(
            0x90.toByte(), 60, 100,
            64, 0xF8.toByte(), 90,
            60, 0,
            0xF0.toByte(), 0x7E, 0x7F, 0x06, 0x01, 0xF7.toByte(),
            0x80.toByte(), 64, 0
        )
        parser.feed(packet, 0, packet.size)

        assertEquals(listOf(60 to 100, 64 to 90), noteOns)
        assertEquals(listOf(60, 64), noteOffs)
    }

    @Test
    fun rejectsHugeMalformedTrackLengthWithoutOom() {
        // 22-byte MIDI declaring trackLen = 0x7F000000 (~2.13 GB)
        val hugeTrack = buildSmf(
            format = 0,
            ticksPerBeat = 480,
            chunks = listOf(buildChunk("MTrk", ByteArray(0), declaredLength = 0x7F000000L)),
            numTracks = 1
        )
        val parsed = MidiFileParser.parse(hugeTrack)
        assertTrue("Expected error JSON instead of OOM", parsed.has("error"))
        assertTrue(parsed.getString("error").isNotBlank())

        // Also test unsigned 32-bit length > Int.MAX_VALUE (0x80000000)
        val unsignedOverflowTrack = buildSmf(
            format = 0,
            ticksPerBeat = 480,
            chunks = listOf(buildChunk("MTrk", ByteArray(0), declaredLength = 0x80000000L)),
            numTracks = 1
        )
        assertTrue(MidiFileParser.parse(unsignedOverflowTrack).has("error"))
    }

    @Test
    fun guardsZeroTempoAndDenPowShiftOverflow() {
        val trk = trackBytes {
            // Tempo = 0 (invalid; parser must ignore / guard safely)
            write(0x00); write(0xFF); write(0x51); write(0x03); write(0x00); write(0x00); write(0x00)
            // Time Signature with denPow = 31 (would overflow 1 shl 31 -> Int.MIN_VALUE without clamp)
            write(0x00); write(0xFF); write(0x58); write(0x04); write(0x04); write(31); write(24); write(8)
            // Note On C4 -> Note Off C4 after 480 ticks
            write(0x00); write(0x90); write(60); write(100)
            writeVlq(this, 480); write(0x80); write(60); write(0)
        }
        val smf = buildSmf(format = 0, ticksPerBeat = 480, chunks = listOf(buildChunk("MTrk", trk)))
        val parsed = MidiFileParser.parse(smf)

        assertFalse("Unexpected error: ${parsed.optString("error")}", parsed.has("error"))
        assertTrue("Expected finite positive BPM", parsed.getDouble("bpm").isFinite() && parsed.getDouble("bpm") > 0.0)
        assertTrue("Expected BPM clamped in [25, 220]", parsed.getDouble("bpm") in 25.0..220.0)
        val ts = parsed.getJSONArray("timeSignature")
        assertEquals(4, ts.getInt(0))
        assertEquals("denPow=31 must clamp to max power 6 (beatType=64)", 64, ts.getInt(1))
        assertEquals(1, parsed.getInt("total_notes"))
        val note = parsed.getJSONArray("notes").getJSONObject(0)
        assertTrue(note.getDouble("time").isFinite())
        assertTrue(note.getDouble("duration") >= 0.15)
    }

    @Test
    fun isolatesSimultaneousNoteOffsAcrossChannels() {
        val trk = trackBytes {
            // Tick 0: Ch 0 Note On C4 (60)
            write(0x00); write(0x90); write(60); write(100)
            // Tick 120: Ch 1 Note On C4 (60)
            writeVlq(this, 120); write(0x91); write(60); write(95)
            // Tick 240: Ch 0 Note Off C4 (duration = 240 ticks = 0.25s at 120 BPM)
            writeVlq(this, 120); write(0x80); write(60); write(0)
            // Tick 480: Ch 1 Note Off C4 via vel=0 (duration = 360 ticks = 0.375s at 120 BPM)
            writeVlq(this, 240); write(0x91); write(60); write(0)
        }
        val smf = buildSmf(format = 0, ticksPerBeat = 480, chunks = listOf(buildChunk("MTrk", trk)))
        val parsed = MidiFileParser.parse(smf)

        assertFalse("Unexpected error: ${parsed.optString("error")}", parsed.has("error"))
        assertEquals(2, parsed.getInt("total_notes"))
        val notes = parsed.getJSONArray("notes")
        val n0 = notes.getJSONObject(0)
        val n1 = notes.getJSONObject(1)
        assertEquals(0.0, n0.getDouble("time"), 1e-3)
        assertEquals(0.125, n1.getDouble("time"), 1e-3)
        // Quantized articulation subtracts 0.025s: 0.25 - 0.025 = 0.225s, 0.375 - 0.025 = 0.35s
        assertEquals(0.225, n0.getDouble("duration"), 1e-3)
        assertEquals(0.35, n1.getDouble("duration"), 1e-3)
    }

    @Test
    fun skipsUnknownNonMTrkChunksAndSysExAndSystemCommonEvents() {
        val junkChunk = buildChunk("JUNK", byteArrayOf(1, 2, 3, 4, 5, 6, 7, 8))
        val trk = trackBytes {
            // SysEx F0 (4 bytes) + escaped SysEx F7 (2 bytes) + System Common F2/F1/F3/F6 + Realtime F8
            write(0x00); write(0xF0); write(0x04); write(0x7E); write(0x7F); write(0x09); write(0xF7)
            write(0x00); write(0xF7); write(0x02); write(0x01); write(0xF7)
            write(0x00); write(0xF2); write(0x01); write(0x02)
            write(0x00); write(0xF1); write(0x10)
            write(0x00); write(0xF3); write(0x05)
            write(0x00); write(0xF6)
            write(0x00); write(0xF8)
            // Actual note following SysEx / System messages
            write(0x00); write(0x90); write(64); write(90)
            writeVlq(this, 480); write(0x80); write(64); write(0)
        }
        // numTracks = 1 even though JUNK chunk precedes MTrk
        val smf = buildSmf(
            format = 0,
            ticksPerBeat = 480,
            chunks = listOf(junkChunk, buildChunk("MTrk", trk)),
            numTracks = 1
        )
        val parsed = MidiFileParser.parse(smf)

        assertFalse("Unexpected error: ${parsed.optString("error")}", parsed.has("error"))
        assertEquals(1, parsed.getInt("total_notes"))
        assertEquals(64, parsed.getJSONArray("notes").getJSONObject(0).getInt("pitch"))
    }

    @Test
    fun parsesTempoTimeSignatures34And68KeySignaturesTrackNameHandSplitAndClamp61() {
        // 1. 3/4 Waltz in Eb major (sf=-3 = 0xFD, mi=0) at 100 BPM (600,000 us/quarter)
        val waltzTrk = trackBytes {
            val title = "Moonlight Waltz".toByteArray(Charsets.UTF_8)
            write(0x00); write(0xFF); write(0x03); write(title.size); write(title)
            // 600,000 = 0x0927C0
            write(0x00); write(0xFF); write(0x51); write(0x03); write(0x09); write(0x27); write(0xC0)
            // 3/4 -> num=3, denPow=2 (beatType=4)
            write(0x00); write(0xFF); write(0x58); write(0x04); write(3); write(2); write(24); write(8)
            // Key signature: -3 flats, major -> "Eb"
            write(0x00); write(0xFF); write(0x59); write(0x02); write(0xFD); write(0x00)
            write(0x00); write(0x90); write(63); write(90)
            writeVlq(this, 480); write(0x80); write(63); write(0)
        }
        val waltzParsed = MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", waltzTrk))))
        assertFalse(waltzParsed.has("error"))
        assertEquals("Moonlight Waltz", waltzParsed.getString("title"))
        assertEquals(100.0, waltzParsed.getDouble("bpm"), 1e-3)
        assertEquals(3, waltzParsed.getInt("beatsPerMeasure"))
        assertEquals(3, waltzParsed.getJSONArray("timeSignature").getInt(0))
        assertEquals(4, waltzParsed.getJSONArray("timeSignature").getInt(1))
        assertEquals("Eb", waltzParsed.getString("keySignature"))

        // 2. 6/8 Jig in G minor (sf=-2 = 0xFE, mi=1) at 120 quarter-BPM (500,000 us) -> raw 240.0 clamped to 220.0
        //    plus 2-track hand split (low track mean ~48, high track mean ~72 -> gap >= 6.0)
        val rhTrk = trackBytes {
            write(0x00); write(0xFF); write(0x51); write(0x03); write(0x07); write(0xA1); write(0x20) // 500,000 us
            write(0x00); write(0xFF); write(0x58); write(0x04); write(6); write(3); write(24); write(8) // 6/8
            write(0x00); write(0xFF); write(0x59); write(0x02); write(0xFE); write(0x01) // Gm
            write(0x00); write(0x90); write(72); write(90)
            writeVlq(this, 240); write(0x80); write(72); write(0)
            // Even a note below C4 (58) on the upper track stays "right" under 2-track split
            write(0x00); write(0x90); write(58); write(90)
            writeVlq(this, 240); write(0x80); write(58); write(0)
        }
        val lhTrk = trackBytes {
            write(0x00); write(0x91); write(43); write(85)
            writeVlq(this, 480); write(0x81); write(43); write(0)
        }
        val jigParsed = MidiFileParser.parse(
            buildSmf(format = 1, ticksPerBeat = 480, chunks = listOf(buildChunk("MTrk", rhTrk), buildChunk("MTrk", lhTrk)))
        )
        assertFalse(jigParsed.has("error"))
        assertEquals(220.0, jigParsed.getDouble("bpm"), 1e-3)
        assertEquals(6, jigParsed.getInt("beatsPerMeasure"))
        assertEquals(6, jigParsed.getJSONArray("timeSignature").getInt(0))
        assertEquals(8, jigParsed.getJSONArray("timeSignature").getInt(1))
        assertEquals("Gm", jigParsed.getString("keySignature"))

        val jigNotes = jigParsed.getJSONArray("notes")
        assertEquals(3, jigNotes.length())
        // Pitch 43 (low track) -> left/bass; pitches 72 and 58 (high track) -> right/treble
        val byPitch = (0 until jigNotes.length()).associate { i ->
            val n = jigNotes.getJSONObject(i)
            n.getInt("pitch") to Pair(n.getString("hand"), n.getString("clef"))
        }
        assertEquals("left" to "bass", byPitch[43])
        assertEquals("right" to "treble", byPitch[72])
        assertEquals("right" to "treble", byPitch[58])

        // 3. clamp61 octave folding boundaries [36..96]
        assertEquals(36, MidiFileParser.clamp61(24))
        assertEquals(47, MidiFileParser.clamp61(35))
        assertEquals(36, MidiFileParser.clamp61(36))
        assertEquals(60, MidiFileParser.clamp61(60))
        assertEquals(96, MidiFileParser.clamp61(96))
        assertEquals(85, MidiFileParser.clamp61(97))
        assertEquals(96, MidiFileParser.clamp61(108))
    }

    @Test
    fun integratesMultiTempoPiecewiseAndPreservesInitialMetadata() {
        // Track 0 (tempo/timesig map): tick 0 = 120 BPM (500,000 us), 3/4; tick 480 = 60 BPM (1,000,000 us), 4/4
        val metaTrk = trackBytes {
            write(0x00); write(0xFF); write(0x51); write(0x03); write(0x07); write(0xA1); write(0x20) // 120 BPM
            write(0x00); write(0xFF); write(0x58); write(0x04); write(3); write(2); write(24); write(8) // 3/4
            writeVlq(this, 480)
            write(0xFF); write(0x51); write(0x03); write(0x0F); write(0x42); write(0x40) // 60 BPM at tick 480
            write(0x00); write(0xFF); write(0x58); write(0x04); write(4); write(2); write(24); write(8) // later 4/4
        }
        // Track 1 (notes):
        // - C4: tick 0..480 (0.0s .. 0.5s at 120 BPM -> articulated 0.475s)
        // - D4: tick 240..720 (spans tempo change: 0.25s .. 0.5 + 0.5 = 1.0s -> raw 0.75s -> articulated 0.725s)
        // - E4: tick 480..960 (0.5s .. 1.5s at 60 BPM -> raw 1.0s -> articulated 0.975s)
        val noteTrk = trackBytes {
            write(0x00); write(0x90); write(60); write(100) // tick 0: C4 on
            writeVlq(this, 240); write(0x90); write(62); write(100) // tick 240: D4 on
            writeVlq(this, 240); write(0x80); write(60); write(0)   // tick 480: C4 off
            write(0x00); write(0x90); write(64); write(100)         // tick 480: E4 on
            writeVlq(this, 240); write(0x80); write(62); write(0)   // tick 720: D4 off
            writeVlq(this, 240); write(0x80); write(64); write(0)   // tick 960: E4 off
        }
        val smf = buildSmf(
            format = 1,
            ticksPerBeat = 480,
            chunks = listOf(buildChunk("MTrk", metaTrk), buildChunk("MTrk", noteTrk))
        )
        val parsed = MidiFileParser.parse(smf)
        assertFalse("Unexpected error: ${parsed.optString("error")}", parsed.has("error"))

        // Initial metadata must remain 120 BPM and 3/4 (not overwritten by later 60 BPM / 4/4)
        assertEquals(120.0, parsed.getDouble("bpm"), 1e-3)
        assertEquals(3, parsed.getInt("beatsPerMeasure"))
        assertEquals(3, parsed.getJSONArray("timeSignature").getInt(0))
        assertEquals(4, parsed.getJSONArray("timeSignature").getInt(1))

        val notes = parsed.getJSONArray("notes")
        assertEquals(3, notes.length())
        assertEquals(60, notes.getJSONObject(0).getInt("pitch"))
        assertEquals(0.0, notes.getJSONObject(0).getDouble("time"), 1e-3)
        assertEquals(0.475, notes.getJSONObject(0).getDouble("duration"), 1e-3)

        assertEquals(62, notes.getJSONObject(1).getInt("pitch"))
        assertEquals(0.25, notes.getJSONObject(1).getDouble("time"), 1e-3)
        assertEquals(0.725, notes.getJSONObject(1).getDouble("duration"), 1e-3)

        assertEquals(64, notes.getJSONObject(2).getInt("pitch"))
        assertEquals(0.5, notes.getJSONObject(2).getDouble("time"), 1e-3)
        assertEquals(0.975, notes.getJSONObject(2).getDouble("duration"), 1e-3)
    }

    @Test
    fun excludesGmDrumChannel10UnlessDrumOnly() {
        // Mixed GM MIDI: ch 9 (drums) + ch 0 (piano) -> ch 9 must be excluded
        val mixedTrk = trackBytes {
            write(0x00); write(0x99); write(36); write(100) // Drum kick on ch 9
            write(0x00); write(0x90); write(60); write(100) // Piano C4 on ch 0
            writeVlq(this, 480); write(0x89); write(36); write(0)
            write(0x00); write(0x80); write(60); write(0)
        }
        val mixedParsed = MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", mixedTrk))))
        assertFalse(mixedParsed.has("error"))
        assertEquals(1, mixedParsed.getInt("total_notes"))
        assertEquals(60, mixedParsed.getJSONArray("notes").getJSONObject(0).getInt("pitch"))

        // Drum-only MIDI: ONLY ch 9 notes -> fallback preserves ch 9 notes
        val drumOnlyTrk = trackBytes {
            write(0x00); write(0x99); write(38); write(100)
            writeVlq(this, 480); write(0x89); write(38); write(0)
        }
        val drumOnlyParsed = MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", drumOnlyTrk))))
        assertFalse(drumOnlyParsed.has("error"))
        assertEquals(1, drumOnlyParsed.getInt("total_notes"))
        assertEquals(38, drumOnlyParsed.getJSONArray("notes").getJSONObject(0).getInt("pitch"))
    }

    @Test
    fun closesOverlappingSamePitchNotesFlushesUnclosedAndIgnoresPostEotGarbage() {
        val rawTrk = ByteArrayOutputStream().apply {
            // Tick 0: C4 on
            write(0x00); write(0x90); write(60); write(100)
            // Tick 240: C4 re-triggered on SAME channel while still active -> closes first C4 (0..240)
            writeVlq(this, 240); write(0x90); write(60); write(95)
            // Tick 480: End-of-Track while second C4 is STILL unclosed -> must flush second C4 (240..480)
            writeVlq(this, 240); write(0xFF); write(0x2F); write(0x00)
            // Trailing garbage note AFTER EOT -> MUST be ignored!
            write(0x00); write(0x90); write(76); write(100)
            writeVlq(this, 480); write(0x80); write(76); write(0)
        }.toByteArray()

        val parsed = MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", rawTrk))))
        assertFalse("Unexpected error: ${parsed.optString("error")}", parsed.has("error"))
        assertEquals(2, parsed.getInt("total_notes"))
        val notes = parsed.getJSONArray("notes")
        assertEquals(60, notes.getJSONObject(0).getInt("pitch"))
        assertEquals(0.0, notes.getJSONObject(0).getDouble("time"), 1e-3)
        assertEquals(0.225, notes.getJSONObject(0).getDouble("duration"), 1e-3)
        assertEquals(60, notes.getJSONObject(1).getInt("pitch"))
        assertEquals(0.25, notes.getJSONObject(1).getDouble("time"), 1e-3)
        assertEquals(0.225, notes.getJSONObject(1).getDouble("duration"), 1e-3)
    }

    @Test
    fun rejectsMalformedFiveByteVlqAndClearsRunningStatusOnMeta() {
        // 1. 5-byte delta VLQ (4th byte still has 0x80 continuation bit set) must fail cleanly
        val badDeltaTrk = ByteArrayOutputStream().apply {
            write(0x81); write(0x81); write(0x81); write(0x81); write(0x00)
            write(0x90); write(60); write(100)
            write(0x00); write(0xFF); write(0x2F); write(0x00)
        }.toByteArray()
        assertTrue(
            "Expected error on malformed 5-byte delta VLQ",
            MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", badDeltaTrk)))).has("error")
        )

        // 2. 5-byte Meta length VLQ must fail cleanly
        val badMetaVlqTrk = ByteArrayOutputStream().apply {
            write(0x00); write(0xFF); write(0x01)
            write(0x81); write(0x81); write(0x81); write(0x81); write(0x00)
        }.toByteArray()
        assertTrue(
            "Expected error on malformed 5-byte meta VLQ",
            MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", badMetaVlqTrk)))).has("error")
        )

        // 3. Running status must be cleared by Meta 0xFF (subsequent bare data bytes must NOT reuse stale 0x90)
        val metaResetTrk = trackBytes {
            write(0x00); write(0x90); write(60); write(100)
            writeVlq(this, 480); write(0x80); write(60); write(0)
            // Meta text event clears running status
            write(0x00); write(0xFF); write(0x01); write(0x02); write('o'.code); write('k'.code)
            // Bare data bytes without status byte after Meta 0xFF must terminate track safely instead of firing a bogus note
            write(0x00); write(64); write(100)
        }
        val parsed = MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", metaResetTrk))))
        assertFalse(parsed.has("error"))
        assertEquals(1, parsed.getInt("total_notes"))
        assertEquals(60, parsed.getJSONArray("notes").getJSONObject(0).getInt("pitch"))
    }

    @Test
    fun supportsSmpteNegativeDivisionAndClampsExtremeBpmAndHandlesZeroNoteAndMultiTrackSplit() {
        // 1. SMPTE -25 fps (0xE7) x 40 ticks/frame = 1000 ticks/sec
        val smpte25Trk = trackBytes {
            write(0x00); write(0x90); write(60); write(100)
            writeVlq(this, 1000); write(0x80); write(60); write(0)
        }
        val smpte25Parsed = MidiFileParser.parse(
            buildSmf(format = 0, ticksPerBeat = 0xE728, chunks = listOf(buildChunk("MTrk", smpte25Trk)))
        )
        assertFalse("Unexpected error: ${smpte25Parsed.optString("error")}", smpte25Parsed.has("error"))
        assertEquals(1, smpte25Parsed.getInt("total_notes"))
        // 1000 ticks at 1000 ticks/sec = 1.0s raw (0.975s quantized articulation)
        assertEquals(0.975, smpte25Parsed.getJSONArray("notes").getJSONObject(0).getDouble("duration"), 0.03)

        // 2. SMPTE -29 (NTSC 29.97 fps, 0xE3) x 40 ticks/frame = 1198.8 ticks/sec
        val smpte29Trk = trackBytes {
            write(0x00); write(0x90); write(64); write(100)
            writeVlq(this, 1199); write(0x80); write(64); write(0)
        }
        val smpte29Parsed = MidiFileParser.parse(
            buildSmf(format = 0, ticksPerBeat = 0xE328, chunks = listOf(buildChunk("MTrk", smpte29Trk)))
        )
        assertFalse(smpte29Parsed.has("error"))
        assertEquals(1.0, smpte29Parsed.getJSONArray("notes").getJSONObject(0).getDouble("duration"), 0.035)

        // 3. Extreme BPM clamping [25, 220]
        val fastTrk = trackBytes {
            write(0x00); write(0xFF); write(0x51); write(0x03); write(0x00); write(0x00); write(0x01) // tempo=1us -> 60M BPM
            write(0x00); write(0x90); write(60); write(100)
            writeVlq(this, 480); write(0x80); write(60); write(0)
        }
        assertEquals(220.0, MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", fastTrk)))).getDouble("bpm"), 1e-3)

        val slowTrk = trackBytes {
            write(0x00); write(0xFF); write(0x51); write(0x03); write(0x5B); write(0x8D); write(0x80) // 6,000,000us -> 10 BPM
            write(0x00); write(0x90); write(60); write(100)
            writeVlq(this, 480); write(0x80); write(60); write(0)
        }
        assertEquals(25.0, MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", slowTrk)))).getDouble("bpm"), 1e-3)

        // 4. 0-note MIDI returns clean empty notes array
        val emptyTrk = trackBytes { }
        val emptyParsed = MidiFileParser.parse(buildSmf(chunks = listOf(buildChunk("MTrk", emptyTrk))))
        assertFalse(emptyParsed.has("error"))
        assertEquals(0, emptyParsed.getInt("total_notes"))
        assertEquals(0, emptyParsed.getJSONArray("notes").length())

        // 5. >2-track MIDI falls back to pitch < 60 left / >= 60 right hand split
        val t0 = trackBytes { write(0x00); write(0x90); write(48); write(90); writeVlq(this, 480); write(0x80); write(48); write(0) }
        val t1 = trackBytes { write(0x00); write(0x91); write(60); write(90); writeVlq(this, 480); write(0x81); write(60); write(0) }
        val t2 = trackBytes { write(0x00); write(0x92); write(72); write(90); writeVlq(this, 480); write(0x82); write(72); write(0) }
        val threeTrk = MidiFileParser.parse(
            buildSmf(format = 1, chunks = listOf(buildChunk("MTrk", t0), buildChunk("MTrk", t1), buildChunk("MTrk", t2)))
        )
        assertFalse(threeTrk.has("error"))
        assertEquals(3, threeTrk.getInt("total_notes"))
        val splitMap = (0 until 3).associate { i ->
            val n = threeTrk.getJSONArray("notes").getJSONObject(i)
            n.getInt("pitch") to n.getString("hand")
        }
        assertEquals("left", splitMap[48])
        assertEquals("right", splitMap[60])
        assertEquals("right", splitMap[72])
    }
}
