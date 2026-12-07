package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.round

/**
 * Pure-Kotlin Standard MIDI File (SMF 0 & 1) parser mirroring server.py's MidiParser.
 * Produces barline-aligned Song JSON clamped to the 61-key piano range [36 (C2), 96 (C7)].
 */
object MidiFileParser {
    private data class RawMidiNote(
        val pitch: Int,
        val tick: Long,
        val durationTicks: Long,
        val track: Int,
        val channel: Int
    )

    private class VlqCursor(var pos: Int)

    private val MAJOR_KEY_MAP = mapOf(
        -7 to "Cb", -6 to "Gb", -5 to "Db", -4 to "Ab", -3 to "Eb", -2 to "Bb", -1 to "F",
        0 to "C", 1 to "G", 2 to "D", 3 to "A", 4 to "E", 5 to "B", 6 to "F#", 7 to "C#"
    )

    private val MINOR_KEY_MAP = mapOf(
        -7 to "Abm", -6 to "Ebm", -5 to "Bbm", -4 to "Fm", -3 to "Cm", -2 to "Gm", -1 to "Dm",
        0 to "Am", 1 to "Em", 2 to "Bm", 3 to "F#m", 4 to "C#m", 5 to "G#m", 6 to "D#m", 7 to "A#m"
    )

    fun clamp61(midi: Int): Int {
        var p = midi
        while (p < 36) p += 12
        while (p > 96) p -= 12
        return p
    }

    private fun readVlq(data: ByteArray, cursor: VlqCursor): Long {
        var value = 0L
        var count = 0
        while (cursor.pos < data.size && count < 4) {
            val b = data[cursor.pos++].toInt() and 0xFF
            value = (value shl 7) or (b and 0x7F).toLong()
            count++
            if ((b and 0x80) == 0) return value
        }
        if (count == 4) return -2L // Malformed >4-byte VLQ (4th byte still has continuation bit 0x80 set)
        return -1L // Truncated at end of track
    }

    fun parse(midiBytes: ByteArray): JSONObject {
        return try {
            if (midiBytes.size < 14) {
                return JSONObject().put("error", "Invalid MIDI file (header too short)")
            }
            val stream = ByteArrayInputStream(midiBytes)
            val headerChunk = readBytes(stream, 4)
            if (headerChunk.size < 4 || headerChunk.decodeToString() != "MThd") {
                return JSONObject().put("error", "Invalid MIDI file (header mismatch)")
            }

            val headerLength = readUInt32(stream)
            if (headerLength < 6L || headerLength > stream.available().toLong()) {
                return JSONObject().put("error", "Invalid MIDI header length: $headerLength")
            }
            val format = readUInt16(stream)
            val numTracks = readUInt16(stream)
            val division = readUInt16(stream)
            if (format < 0 || numTracks < 0 || division < 0) {
                return JSONObject().put("error", "Truncated MIDI header")
            }
            if (headerLength > 6L && !skipFully(stream, headerLength - 6L)) {
                return JSONObject().put("error", "Truncated MIDI header extension")
            }

            val isSmpte = (division and 0x8000) != 0
            val smpteTicksPerSec: Double
            val ticksPerBeat: Int
            if (isSmpte) {
                val rawFpsByte = (division ushr 8) and 0xFF
                val signedFps = if (rawFpsByte >= 128) rawFpsByte - 256 else rawFpsByte
                val negFrames = max(1, -signedFps)
                val smpteFps = if (negFrames == 29) 29.97 else negFrames.toDouble()
                val ticksPerFrame = max(1, division and 0xFF)
                smpteTicksPerSec = smpteFps * ticksPerFrame.toDouble()
                ticksPerBeat = max(1, round(smpteTicksPerSec * 0.5).toInt())
            } else {
                smpteTicksPerSec = 0.0
                ticksPerBeat = max(1, division)
            }
            val minDurTicks = max(1L, (ticksPerBeat / 8).toLong())

            val allNotes = mutableListOf<RawMidiNote>()
            val tempoByTick = LinkedHashMap<Long, Int>()
            val timeSigByTick = LinkedHashMap<Long, Pair<Int, Int>>()
            val keySigByTick = LinkedHashMap<Long, String>()
            var songTitle = "Imported MIDI Song"

            var parsedTracks = 0
            while (parsedTracks < numTracks && stream.available() > 0) {
                if (stream.available() < 8) {
                    return JSONObject().put("error", "Truncated MIDI chunk header")
                }
                val chunkIdBytes = readBytes(stream, 4)
                if (chunkIdBytes.size < 4) {
                    return JSONObject().put("error", "Truncated MIDI chunk header")
                }
                val chunkId = chunkIdBytes.decodeToString()
                val chunkLen = readUInt32(stream)
                if (chunkLen < 0L || chunkLen > stream.available().toLong()) {
                    return JSONObject().put("error", "Invalid or truncated MIDI chunk length: $chunkLen")
                }
                if (chunkId != "MTrk") {
                    if (!skipFully(stream, chunkLen)) {
                        return JSONObject().put("error", "Truncated MIDI chunk: $chunkId")
                    }
                    continue
                }

                val trackIdx = parsedTracks++
                val trackData = readBytes(stream, chunkLen.toInt())
                val cursor = VlqCursor(0)
                var currentTick = 0L
                var runningStatus = 0
                val activeNotes = LinkedHashMap<Int, Long>() // ((channel shl 8) or noteNum) -> startTick

                while (cursor.pos < trackData.size) {
                    val delta = readVlq(trackData, cursor)
                    if (delta == -2L) {
                        return JSONObject().put("error", "Malformed MIDI variable-length quantity (>4 bytes)")
                    }
                    if (delta < 0L) break
                    currentTick += delta
                    if (cursor.pos >= trackData.size) break

                    val firstByte = trackData[cursor.pos].toInt() and 0xFF
                    val status = if (firstByte >= 0x80) {
                        cursor.pos++
                        if (firstByte < 0xF0) {
                            runningStatus = firstByte
                        } else if (firstByte <= 0xF7 || firstByte == 0xFF) {
                            runningStatus = 0
                        }
                        firstByte
                    } else {
                        runningStatus
                    }
                    if (status < 0x80) break

                    if (status == 0xFF) {
                        if (cursor.pos >= trackData.size) break
                        val metaType = trackData[cursor.pos++].toInt() and 0xFF
                        val mLen = readVlq(trackData, cursor)
                        if (mLen == -2L) {
                            return JSONObject().put("error", "Malformed MIDI meta VLQ (>4 bytes)")
                        }
                        if (mLen < 0L) break
                        val endPos = (cursor.pos.toLong() + mLen).coerceAtMost(trackData.size.toLong()).toInt()
                        val mData = trackData.copyOfRange(cursor.pos, endPos)
                        cursor.pos = endPos

                        if (metaType == 0x2F) {
                            // End of Track: stop immediately so trailing garbage bytes are ignored
                            break
                        }

                        when {
                            metaType == 0x51 && mData.size == 3 -> {
                                val parsedTempo = ((mData[0].toInt() and 0xFF) shl 16) or
                                    ((mData[1].toInt() and 0xFF) shl 8) or
                                    (mData[2].toInt() and 0xFF)
                                if (parsedTempo > 0) {
                                    tempoByTick[currentTick] = parsedTempo
                                }
                            }
                            metaType == 0x58 && mData.size >= 2 -> {
                                val num = mData[0].toInt() and 0xFF
                                val denPow = (mData[1].toInt() and 0xFF).coerceIn(0, 6)
                                if (num > 0) {
                                    timeSigByTick[currentTick] = num to (1 shl denPow)
                                }
                            }
                            metaType == 0x59 && mData.size >= 2 -> {
                                val rawSf = mData[0].toInt() and 0xFF
                                val sf = if (rawSf > 127) rawSf - 256 else rawSf
                                val mi = mData[1].toInt() and 0xFF
                                val kMap = if (mi == 1) MINOR_KEY_MAP else MAJOR_KEY_MAP
                                kMap[sf]?.let { keySigByTick[currentTick] = it }
                            }
                            metaType == 0x03 -> {
                                val txt = mData.toString(Charsets.UTF_8).trim()
                                if (txt.isNotEmpty() && songTitle == "Imported MIDI Song") {
                                    songTitle = txt
                                }
                            }
                        }
                    } else if (status == 0xF0 || status == 0xF7) {
                        val sLen = readVlq(trackData, cursor)
                        if (sLen == -2L) {
                            return JSONObject().put("error", "Malformed MIDI SysEx VLQ (>4 bytes)")
                        }
                        if (sLen < 0L) break
                        cursor.pos = (cursor.pos.toLong() + sLen).coerceAtMost(trackData.size.toLong()).toInt()
                    } else if (status == 0xF2) {
                        // Song Position Pointer (2 data bytes)
                        cursor.pos = (cursor.pos + 2).coerceAtMost(trackData.size)
                    } else if (status == 0xF1 || status == 0xF3) {
                        // MTC Quarter Frame / Song Select (1 data byte)
                        cursor.pos = (cursor.pos + 1).coerceAtMost(trackData.size)
                    } else if (status in 0xF4..0xF6 || status in 0xF8..0xFE) {
                        // Tune Request / Undefined System Common / System Real-Time (0 data bytes)
                    } else {
                        val channel = status and 0x0F
                        when (status and 0xF0) {
                            0x90 -> {
                                if (cursor.pos + 1 >= trackData.size) break
                                val noteNum = trackData[cursor.pos++].toInt() and 0xFF
                                val vel = trackData[cursor.pos++].toInt() and 0xFF
                                val noteKey = (channel shl 8) or noteNum
                                if (vel > 0) {
                                    // Close any already-active overlapping same-pitch note instead of dropping it
                                    activeNotes.remove(noteKey)?.let { prevStart ->
                                        val dur = max(currentTick - prevStart, minDurTicks)
                                        allNotes.add(RawMidiNote(noteNum, prevStart, dur, trackIdx, channel))
                                    }
                                    activeNotes[noteKey] = currentTick
                                } else {
                                    activeNotes.remove(noteKey)?.let { startTick ->
                                        val dur = max(currentTick - startTick, minDurTicks)
                                        allNotes.add(RawMidiNote(noteNum, startTick, dur, trackIdx, channel))
                                    }
                                }
                            }
                            0x80 -> {
                                if (cursor.pos + 1 >= trackData.size) break
                                val noteNum = trackData[cursor.pos++].toInt() and 0xFF
                                cursor.pos++ // release vel
                                val noteKey = (channel shl 8) or noteNum
                                activeNotes.remove(noteKey)?.let { startTick ->
                                    val dur = max(currentTick - startTick, minDurTicks)
                                    allNotes.add(RawMidiNote(noteNum, startTick, dur, trackIdx, channel))
                                }
                            }
                            0xA0, 0xB0, 0xE0 -> cursor.pos = (cursor.pos + 2).coerceAtMost(trackData.size)
                            0xC0, 0xD0 -> cursor.pos = (cursor.pos + 1).coerceAtMost(trackData.size)
                        }
                    }
                }

                // Flush any unclosed notes still active at End-of-Track / EOF
                for ((noteKey, startTick) in activeNotes) {
                    val ch = (noteKey ushr 8) and 0x0F
                    val pitch = noteKey and 0xFF
                    val dur = max(currentTick - startTick, minDurTicks)
                    allNotes.add(RawMidiNote(pitch, startTick, dur, trackIdx, ch))
                }
                activeNotes.clear()
            }

            // Build sorted piecewise tempo map (always starting at tick 0 with default 500,000 us = 120 BPM)
            val sortedTempos = tempoByTick.entries.sortedBy { it.key }.map { it.key to max(1, it.value) }
            val tempoMap = mutableListOf<Pair<Long, Int>>()
            if (sortedTempos.isEmpty() || sortedTempos[0].first > 0L) {
                tempoMap.add(0L to 500_000)
            }
            tempoMap.addAll(sortedTempos)

            val initialTempo = tempoMap[0].second
            val initialTimeSig = timeSigByTick.entries.minByOrNull { it.key }?.value ?: (4 to 4)
            val beatsPerMeasure = initialTimeSig.first
            val beatType = initialTimeSig.second
            val keySignature = keySigByTick.entries.minByOrNull { it.key }?.value ?: "C"

            fun tickToSeconds(targetTick: Long): Double {
                if (targetTick <= 0L) return 0.0
                if (isSmpte) return targetTick.toDouble() / smpteTicksPerSec
                var secs = 0.0
                var prevTick = 0L
                var curTempoUs = tempoMap[0].second
                for (i in 1 until tempoMap.size) {
                    val (evTick, evTempo) = tempoMap[i]
                    if (evTick >= targetTick) break
                    secs += ((evTick - prevTick).toDouble() * curTempoUs) / (1_000_000.0 * ticksPerBeat)
                    prevTick = evTick
                    curTempoUs = evTempo
                }
                secs += ((targetTick - prevTick).toDouble() * curTempoUs) / (1_000_000.0 * ticksPerBeat)
                return secs
            }

            val quarterBpm = 60_000_000.0 / max(1, initialTempo)
            val rawEffectiveBpm = round((quarterBpm * (beatType / 4.0)) * 10000.0) / 10000.0
            val effectiveBpm = rawEffectiveBpm.coerceIn(25.0, 220.0)

            // Exclude GM Drum Channel 10 (channel == 9) unless the MIDI contains ONLY channel 9 notes
            val melodicNotes = allNotes.filter { it.channel != 9 }
            val selectedNotes = if (melodicNotes.isNotEmpty()) melodicNotes else allNotes

            val ordered = selectedNotes.sortedWith(compareBy<RawMidiNote> { it.tick }.thenBy { it.pitch })
            val ticksPerMeasure = max(1L, round(ticksPerBeat * beatsPerMeasure * (4.0 / beatType)).toLong())
            val firstTick = ordered.firstOrNull()?.tick ?: 0L
            val baseTick = (firstTick / ticksPerMeasure) * ticksPerMeasure
            val baseSec = tickToSeconds(baseTick)
            val sixteenthTicks = max(1.0, ticksPerBeat / 4.0)

            val trackMeans = ordered.groupBy { it.track }.mapValues { (_, list) ->
                list.map { clamp61(it.pitch) }.average()
            }
            val maxMean = trackMeans.values.maxOrNull() ?: 0.0
            val minMean = trackMeans.values.minOrNull() ?: 0.0
            val splitTrackHands = trackMeans.size == 2 && abs(maxMean - minMean) >= 6.0
            val lowTrack = if (splitTrackHands) trackMeans.minByOrNull { it.value }?.key else null

            val notesArray = JSONArray()
            for (n in ordered) {
                val startSec = tickToSeconds(n.tick)
                val endSec = tickToSeconds(n.tick + n.durationTicks)
                val timeSec = round(max(0.0, startSec - baseSec) * 10000.0) / 10000.0
                val rawDurSec = max(0.0, endSec - startSec)
                val quantizedNearest = round(n.durationTicks / sixteenthTicks) * sixteenthTicks
                val isQuantized = abs(n.durationTicks - quantizedNearest) <= 2.0
                val artDur = if (isQuantized) max(0.15, rawDurSec - 0.025) else max(0.15, rawDurSec)
                val roundedDur = round(artDur * 10000.0) / 10000.0
                val clampedPitch = clamp61(n.pitch)
                val hand = when {
                    splitTrackHands -> if (n.track == lowTrack) "left" else "right"
                    clampedPitch < 60 -> "left"
                    else -> "right"
                }
                val clef = if (hand == "left") "bass" else "treble"
                notesArray.put(
                    JSONObject()
                        .put("pitch", clampedPitch)
                        .put("time", timeSec)
                        .put("duration", roundedDur)
                        .put("hand", hand)
                        .put("clef", clef)
                )
            }

            JSONObject()
                .put("title", songTitle)
                .put("bpm", effectiveBpm)
                .put("beatsPerMeasure", beatsPerMeasure)
                .put("timeSignature", JSONArray().put(beatsPerMeasure).put(beatType))
                .put("keySignature", keySignature)
                .put("ticks_per_beat", ticksPerBeat)
                .put("total_notes", notesArray.length())
                .put("notes", notesArray)
        } catch (e: Exception) {
            JSONObject().put("error", "Error parsing MIDI: ${e.message ?: "Unknown error"}")
        }
    }

    private fun readBytes(stream: ByteArrayInputStream, count: Int): ByteArray {
        val safeCount = count.coerceAtMost(stream.available())
        if (safeCount <= 0) return ByteArray(0)
        val out = ByteArray(safeCount)
        var read = 0
        while (read < safeCount) {
            val n = stream.read(out, read, safeCount - read)
            if (n <= 0) return out.copyOf(read)
            read += n
        }
        return out
    }

    private fun skipFully(stream: ByteArrayInputStream, count: Long): Boolean {
        var remaining = count
        while (remaining > 0L) {
            val skipped = stream.skip(remaining)
            if (skipped <= 0L) return false
            remaining -= skipped
        }
        return true
    }

    private fun readUInt16(stream: ByteArrayInputStream): Int {
        val b0 = stream.read()
        val b1 = stream.read()
        if (b0 < 0 || b1 < 0) return -1
        return (b0 shl 8) or b1
    }

    private fun readUInt32(stream: ByteArrayInputStream): Long {
        val b0 = stream.read()
        val b1 = stream.read()
        val b2 = stream.read()
        val b3 = stream.read()
        if (b0 < 0 || b1 < 0 || b2 < 0 || b3 < 0) return -1L
        return ((b0.toLong() and 0xFFL) shl 24) or
            ((b1.toLong() and 0xFFL) shl 16) or
            ((b2.toLong() and 0xFFL) shl 8) or
            (b3.toLong() and 0xFFL)
    }
}
