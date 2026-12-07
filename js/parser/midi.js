/**
 * Client-Side Binary MIDI (.mid / .midi) Parser
 * Reads Standard MIDI Files (SMF 0 and 1) directly in the browser via ArrayBuffer.
 * Converts MIDI tracks into Music Learner note events with Bimanual Hand Splitting
 * and Ergonomic Finger Color Coding.
 */

import { PianoFingeringEngine } from "../engine/fingering.js";

export class MidiFileParser {
    static _readVlq(data, cursor, limit) {
        let value = 0;
        let count = 0;
        while (cursor.offset < limit && count < 4) {
            const b = data.getUint8(cursor.offset++);
            value = (value << 7) | (b & 0x7F);
            count++;
            if ((b & 0x80) === 0) {
                return { status: "ok", value };
            }
        }
        if (count === 4) {
            return { status: "overflow", value: 0 };
        }
        return { status: "eof", value: 0 };
    }

    static parse(arrayBuffer) {
        try {
            const data = new DataView(arrayBuffer);
            if (data.byteLength < 14) {
                throw new Error("Invalid MIDI file: header too short.");
            }
            let offset = 0;

            // 1. Read Header Chunk "MThd"
            const headerId = String.fromCharCode(
                data.getUint8(offset++),
                data.getUint8(offset++),
                data.getUint8(offset++),
                data.getUint8(offset++)
            );

            if (headerId !== "MThd") {
                throw new Error("Invalid MIDI file: Missing 'MThd' header.");
            }

            const headerLength = data.getUint32(offset);
            offset += 4;
            if (headerLength < 6 || offset + headerLength > data.byteLength) {
                throw new Error(`Invalid MIDI header length: ${headerLength}`);
            }
            const format = data.getUint16(offset);
            offset += 2;
            const numTracks = data.getUint16(offset);
            offset += 2;
            const timeDivision = data.getUint16(offset);
            offset += 2;
            void format;

            // Skip any header padding
            if (headerLength > 6) {
                offset += (headerLength - 6);
            }

            const isSmpte = (timeDivision & 0x8000) !== 0;
            let smpteTicksPerSec = 0;
            let ticksPerBeat;
            if (isSmpte) {
                const rawFpsByte = (timeDivision >> 8) & 0xFF;
                const signedFps = rawFpsByte >= 128 ? rawFpsByte - 256 : rawFpsByte;
                const negFrames = Math.max(1, -signedFps);
                const smpteFps = negFrames === 29 ? 29.97 : negFrames;
                const ticksPerFrame = Math.max(1, timeDivision & 0xFF);
                smpteTicksPerSec = smpteFps * ticksPerFrame;
                ticksPerBeat = Math.max(1, Math.round(smpteTicksPerSec * 0.5));
            } else {
                ticksPerBeat = Math.max(1, timeDivision);
            }
            const minDurTicks = Math.max(1, Math.floor(ticksPerBeat / 8));

            const allNotes = [];
            const tempoByTick = new Map();
            const timeSigByTick = new Map();
            const keySigByTick = new Map();
            let songTitle = "Imported MIDI Song";

            const majorMap = {
                "-7": "Cb", "-6": "Gb", "-5": "Db", "-4": "Ab", "-3": "Eb", "-2": "Bb", "-1": "F",
                "0": "C", "1": "G", "2": "D", "3": "A", "4": "E", "5": "B", "6": "F#", "7": "C#"
            };
            const minorMap = {
                "-7": "Abm", "-6": "Ebm", "-5": "Bbm", "-4": "Fm", "-3": "Cm", "-2": "Gm", "-1": "Dm",
                "0": "Am", "1": "Em", "2": "Bm", "3": "F#m", "4": "C#m", "5": "G#m", "6": "D#m", "7": "A#m"
            };

            // 2. Parse Tracks
            let parsedTracks = 0;
            while (parsedTracks < numTracks && offset + 8 <= data.byteLength) {
                const chunkId = String.fromCharCode(
                    data.getUint8(offset++),
                    data.getUint8(offset++),
                    data.getUint8(offset++),
                    data.getUint8(offset++)
                );
                const chunkLength = data.getUint32(offset);
                offset += 4;
                const chunkEnd = Math.min(data.byteLength, offset + chunkLength);

                if (chunkId !== "MTrk") {
                    offset = chunkEnd;
                    continue;
                }

                const trackIdx = parsedTracks++;
                const cursor = { offset };
                let currentTick = 0;
                let runningStatus = 0;
                const activeNotes = new Map(); // ((channel << 8) | noteNum) -> { startTick, velocity }

                while (cursor.offset < chunkEnd) {
                    const deltaRes = MidiFileParser._readVlq(data, cursor, chunkEnd);
                    if (deltaRes.status === "overflow") {
                        throw new Error("Malformed MIDI variable-length quantity (>4 bytes).");
                    }
                    if (deltaRes.status !== "ok") break;
                    currentTick += deltaRes.value;
                    if (cursor.offset >= chunkEnd) break;

                    let statusByte = data.getUint8(cursor.offset);
                    if (statusByte >= 0x80) {
                        cursor.offset++;
                        if (statusByte < 0xF0) {
                            runningStatus = statusByte;
                        } else if (statusByte <= 0xF7 || statusByte === 0xFF) {
                            runningStatus = 0;
                        }
                    } else {
                        statusByte = runningStatus;
                    }
                    if (statusByte < 0x80) break;

                    // Meta Event
                    if (statusByte === 0xFF) {
                        if (cursor.offset >= chunkEnd) break;
                        const metaType = data.getUint8(cursor.offset++);
                        const metaLenRes = MidiFileParser._readVlq(data, cursor, chunkEnd);
                        if (metaLenRes.status === "overflow") {
                            throw new Error("Malformed MIDI meta VLQ (>4 bytes).");
                        }
                        if (metaLenRes.status !== "ok") break;
                        const metaStart = cursor.offset;
                        const metaEnd = Math.min(chunkEnd, metaStart + metaLenRes.value);
                        const availMetaLen = metaEnd - metaStart;
                        cursor.offset = metaEnd;

                        if (metaType === 0x2F) {
                            // End of Track: ignore any trailing garbage bytes in this track chunk
                            break;
                        }

                        // Meta: Set Tempo (0x51)
                        if (metaType === 0x51 && availMetaLen === 3) {
                            const parsedTempo = (data.getUint8(metaStart) << 16) |
                                (data.getUint8(metaStart + 1) << 8) |
                                data.getUint8(metaStart + 2);
                            if (parsedTempo > 0) {
                                tempoByTick.set(currentTick, parsedTempo);
                            }
                        }
                        // Meta: Time Signature (0x58)
                        else if (metaType === 0x58 && availMetaLen >= 2) {
                            const num = data.getUint8(metaStart);
                            const denomPow = Math.min(6, data.getUint8(metaStart + 1));
                            if (num > 0) {
                                timeSigByTick.set(currentTick, [num, 1 << denomPow]);
                            }
                        }
                        // Meta: Key Signature (0x59)
                        else if (metaType === 0x59 && availMetaLen >= 2) {
                            const rawSf = data.getUint8(metaStart);
                            const sf = rawSf > 127 ? rawSf - 256 : rawSf;
                            const mi = data.getUint8(metaStart + 1);
                            const mapToUse = mi === 1 ? minorMap : majorMap;
                            if (mapToUse[String(sf)]) {
                                keySigByTick.set(currentTick, mapToUse[String(sf)]);
                            }
                        }
                        // Meta: Track/Song Name (0x03)
                        else if (metaType === 0x03) {
                            let str = "";
                            for (let i = 0; i < availMetaLen; i++) {
                                str += String.fromCharCode(data.getUint8(metaStart + i));
                            }
                            if (str.trim().length > 0 && songTitle === "Imported MIDI Song") {
                                songTitle = str.trim();
                            }
                        }
                    }
                    // SysEx
                    else if (statusByte === 0xF0 || statusByte === 0xF7) {
                        const sysExLenRes = MidiFileParser._readVlq(data, cursor, chunkEnd);
                        if (sysExLenRes.status === "overflow") {
                            throw new Error("Malformed MIDI SysEx VLQ (>4 bytes).");
                        }
                        if (sysExLenRes.status !== "ok") break;
                        cursor.offset = Math.min(chunkEnd, cursor.offset + sysExLenRes.value);
                    }
                    // Song Position Pointer (2 data bytes)
                    else if (statusByte === 0xF2) {
                        cursor.offset = Math.min(chunkEnd, cursor.offset + 2);
                    }
                    // MTC Quarter Frame / Song Select (1 data byte)
                    else if (statusByte === 0xF1 || statusByte === 0xF3) {
                        cursor.offset = Math.min(chunkEnd, cursor.offset + 1);
                    }
                    // Tune Request / Undefined System Common / System Real-Time (0 data bytes)
                    else if ((statusByte >= 0xF4 && statusByte <= 0xF6) || (statusByte >= 0xF8 && statusByte <= 0xFE)) {
                        // no data bytes
                    } else {
                        const messageType = statusByte >> 4;
                        const channel = statusByte & 0x0F;

                        // Note Off (0x8)
                        if (messageType === 0x8) {
                            if (cursor.offset + 1 >= chunkEnd) break;
                            const noteNum = data.getUint8(cursor.offset++);
                            cursor.offset++; // skip release velocity
                            const noteKey = (channel << 8) | noteNum;
                            if (activeNotes.has(noteKey)) {
                                const noteInfo = activeNotes.get(noteKey);
                                activeNotes.delete(noteKey);
                                const durTicks = currentTick - noteInfo.startTick;
                                allNotes.push({
                                    pitch: noteNum,
                                    startTick: noteInfo.startTick,
                                    durationTicks: Math.max(durTicks, minDurTicks),
                                    track: trackIdx,
                                    channel
                                });
                            }
                        }
                        // Note On (0x9)
                        else if (messageType === 0x9) {
                            if (cursor.offset + 1 >= chunkEnd) break;
                            const noteNum = data.getUint8(cursor.offset++);
                            const velocity = data.getUint8(cursor.offset++);
                            const noteKey = (channel << 8) | noteNum;
                            if (velocity > 0) {
                                // Close any already-active overlapping same-pitch note instead of dropping it
                                if (activeNotes.has(noteKey)) {
                                    const prevInfo = activeNotes.get(noteKey);
                                    activeNotes.delete(noteKey);
                                    const durTicks = currentTick - prevInfo.startTick;
                                    allNotes.push({
                                        pitch: noteNum,
                                        startTick: prevInfo.startTick,
                                        durationTicks: Math.max(durTicks, minDurTicks),
                                        track: trackIdx,
                                        channel
                                    });
                                }
                                activeNotes.set(noteKey, { startTick: currentTick, velocity });
                            } else if (activeNotes.has(noteKey)) {
                                const noteInfo = activeNotes.get(noteKey);
                                activeNotes.delete(noteKey);
                                const durTicks = currentTick - noteInfo.startTick;
                                allNotes.push({
                                    pitch: noteNum,
                                    startTick: noteInfo.startTick,
                                    durationTicks: Math.max(durTicks, minDurTicks),
                                    track: trackIdx,
                                    channel
                                });
                            }
                        }
                        // 2-byte messages (Poly Pressure, Control Change, Pitch Bend)
                        else if (messageType === 0xA || messageType === 0xB || messageType === 0xE) {
                            cursor.offset = Math.min(chunkEnd, cursor.offset + 2);
                        }
                        // 1-byte messages (Program Change, Channel Pressure)
                        else if (messageType === 0xC || messageType === 0xD) {
                            cursor.offset = Math.min(chunkEnd, cursor.offset + 1);
                        }
                    }
                }

                // Flush any unclosed notes still active at End-of-Track / EOF
                for (const [noteKey, noteInfo] of activeNotes.entries()) {
                    const ch = (noteKey >> 8) & 0x0F;
                    const pitch = noteKey & 0xFF;
                    const durTicks = currentTick - noteInfo.startTick;
                    allNotes.push({
                        pitch,
                        startTick: noteInfo.startTick,
                        durationTicks: Math.max(durTicks, minDurTicks),
                        track: trackIdx,
                        channel: ch
                    });
                }
                activeNotes.clear();

                // Always advance outer chunk offset to exact chunkEnd even after early EOT break
                offset = chunkEnd;
            }

            // Build sorted piecewise tempo map (always starting at tick 0 with default 500,000 us = 120 BPM)
            const sortedTempos = Array.from(tempoByTick.entries())
                .sort((a, b) => a[0] - b[0])
                .map(([tk, us]) => [tk, Math.max(1, us)]);
            const tempoMap = [];
            if (sortedTempos.length === 0 || sortedTempos[0][0] > 0) {
                tempoMap.push([0, 500000]);
            }
            for (const item of sortedTempos) {
                tempoMap.push(item);
            }

            const initialTempo = tempoMap[0][1];
            const sortedTimeSigs = Array.from(timeSigByTick.entries()).sort((a, b) => a[0] - b[0]);
            const [beatsPerMeasure, beatType] = sortedTimeSigs.length > 0 ? sortedTimeSigs[0][1] : [4, 4];
            const sortedKeySigs = Array.from(keySigByTick.entries()).sort((a, b) => a[0] - b[0]);
            const keySignature = sortedKeySigs.length > 0 ? sortedKeySigs[0][1] : "C";

            const tickToSeconds = (targetTick) => {
                if (targetTick <= 0) return 0;
                if (isSmpte) return targetTick / smpteTicksPerSec;
                let secs = 0;
                let prevTick = 0;
                let curTempoUs = tempoMap[0][1];
                for (let i = 1; i < tempoMap.length; i++) {
                    const [evTick, evTempo] = tempoMap[i];
                    if (evTick >= targetTick) break;
                    secs += ((evTick - prevTick) * curTempoUs) / (1000000 * ticksPerBeat);
                    prevTick = evTick;
                    curTempoUs = evTempo;
                }
                secs += ((targetTick - prevTick) * curTempoUs) / (1000000 * ticksPerBeat);
                return secs;
            };

            // Convert ticks to seconds aligned to barlines (preserving intra-measure anacrusis/pickup)
            const quarterBpm = 60000000 / Math.max(1, initialTempo);
            const effectiveBpm = Math.round((quarterBpm * (beatType / 4)) * 10000) / 10000;

            // Exclude GM Drum Channel 10 (channel === 9) unless the MIDI contains ONLY channel 9 notes
            const melodicNotes = allNotes.filter((n) => n.channel !== 9);
            const selectedNotes = melodicNotes.length > 0 ? melodicNotes : allNotes;

            // Sort chronologically
            selectedNotes.sort((a, b) => (a.startTick - b.startTick) || (a.pitch - b.pitch));

            // Strip only whole leading empty measures so intra-measure pickups remain barline-aligned
            const ticksPerMeasure = Math.max(1, Math.round(ticksPerBeat * beatsPerMeasure * (4 / beatType)));
            const firstTick = selectedNotes.length > 0 ? selectedNotes[0].startTick : 0;
            const baseTick = Math.floor(firstTick / ticksPerMeasure) * ticksPerMeasure;
            const baseSec = tickToSeconds(baseTick);
            const sixteenthTicks = Math.max(1, ticksPerBeat / 4);

            const parsedNotes = selectedNotes.map((n) => {
                const startSec = tickToSeconds(n.startTick);
                const endSec = tickToSeconds(n.startTick + n.durationTicks);
                const time = Math.max(0, startSec - baseSec);
                const rawDur = Math.max(0, endSec - startSec);
                const isGridQuantized = Math.abs(n.durationTicks - Math.round(n.durationTicks / sixteenthTicks) * sixteenthTicks) <= 2;
                const articulatedDur = isGridQuantized ? Math.max(0.15, rawDur - 0.025) : Math.max(0.15, rawDur);
                const pitch = PianoFingeringEngine.clamp61(n.pitch);

                return {
                    pitch,
                    time: Math.round(time * 10000) / 10000,
                    duration: Math.round(articulatedDur * 10000) / 10000,
                    track: n.track
                };
            });

            // Smart bimanual hand partitioning + global ergonomic finger color assignment
            PianoFingeringEngine.partitionMidiHands(parsedNotes);
            parsedNotes.forEach((n) => {
                delete n.track;
            });

            const song = {
                title: songTitle,
                bpm: Math.min(220, Math.max(25, effectiveBpm)),
                beatsPerMeasure,
                timeSignature: [beatsPerMeasure, beatType],
                keySignature,
                notes: parsedNotes
            };
            return PianoFingeringEngine.assignSongFingering(song);
        } catch (err) {
            console.error("MIDI parse error:", err);
            throw new Error(`Failed to parse MIDI file: ${err.message}`);
        }
    }
}
