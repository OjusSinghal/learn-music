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
        assertTrue("Expected parsed notes > 40, got ${notes.length()}", notes.length() > 40)
        assertEquals(notes.length(), parsed.getInt("total_notes"))
        assertTrue("Expected positive BPM", parsed.getDouble("bpm") > 40.0)
        assertTrue("Expected non-blank title", parsed.getString("title").isNotBlank())
        assertTrue("Expected positive beatsPerMeasure", parsed.getInt("beatsPerMeasure") > 0)
        assertEquals(2, parsed.getJSONArray("timeSignature").length())
        assertTrue("Expected non-blank keySignature", parsed.getString("keySignature").isNotBlank())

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

        // 2. 6/8 Jig in G minor (sf=-2 = 0xFE, mi=1) at 120 quarter-BPM (500,000 us) -> effectiveBpm = 240.0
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
        assertEquals(240.0, jigParsed.getDouble("bpm"), 1e-3)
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
}
