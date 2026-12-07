package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

class AcousticCalibratorTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun repoRoot(): File {
        var dir = File(System.getProperty("user.dir") ?: ".").absoluteFile
        repeat(4) {
            if (File(dir, "audio_dataset/samples/step_01_silence.wav").exists()) return dir
            dir = dir.parentFile ?: dir
        }
        error("Could not locate repository root from ${System.getProperty("user.dir")}")
    }

    private fun synthesizeWavFile(file: File, sampleRate: Int, durationSec: Double, midi: Int?) {
        val numSamples = (sampleRate * durationSec).toInt()
        val pcm = ShortArray(numSamples)
        if (midi == null) {
            // Very low room floor noise
            var seed = 42L
            for (i in 0 until numSamples) {
                seed = (seed * 1103515245L + 12345L) and 0x7FFFFFFFL
                val noise = ((seed.toDouble() / 0x7FFFFFFFL) * 2.0 - 1.0) * 0.0015
                pcm[i] = (noise * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
            }
        } else {
            val f0 = 440.0 * 2.0.pow((midi - 69.0) / 12.0)
            for (i in 0 until numSamples) {
                val t = i.toDouble() / sampleRate
                val env = (t / 0.008).coerceAtMost(1.0) * exp(-t * 1.4)
                val v = env * (
                    0.35 * sin(2.0 * PI * f0 * t) +
                        0.15 * sin(2.0 * PI * 2.0 * f0 * t) +
                        0.06 * sin(2.0 * PI * 3.0 * f0 * t) +
                        0.025 * sin(2.0 * PI * 4.0 * f0 * t)
                    )
                pcm[i] = (v * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
            }
        }

        val dataBytes = numSamples * 2
        val baos = ByteArrayOutputStream(44 + dataBytes)
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        header.put("RIFF".toByteArray(Charsets.US_ASCII))
        header.putInt(36 + dataBytes)
        header.put("WAVE".toByteArray(Charsets.US_ASCII))
        header.put("fmt ".toByteArray(Charsets.US_ASCII))
        header.putInt(16)
        header.putShort(1) // PCM
        header.putShort(1) // Mono
        header.putInt(sampleRate)
        header.putInt(sampleRate * 2)
        header.putShort(2)
        header.putShort(16)
        header.put("data".toByteArray(Charsets.US_ASCII))
        header.putInt(dataBytes)
        baos.write(header.array())

        val sampleBuf = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        for (s in pcm) sampleBuf.putShort(s)
        baos.write(sampleBuf.array())
        file.writeBytes(baos.toByteArray())
    }

    @Test
    fun calibrates61KeyPianoFromRealRepoWavs() {
        val repoSamples = File(repoRoot(), "audio_dataset/samples")
        val workDir = tempFolder.newFolder("piano_samples")

        val sampleSpecs = listOf(
            Triple("step_01_silence.wav", "silence", emptyList<Int>()),
            Triple("step_02_c2.wav", "anchor", listOf(36)),
            Triple("step_09_c4.wav", "anchor", listOf(60)),
            Triple("step_14_a4.wav", "anchor", listOf(69)),
            Triple("step_20_c7.wav", "anchor", listOf(96))
        )

        val manifestSamples = JSONArray()
        for ((fname, cat, midis) in sampleSpecs) {
            val src = File(repoSamples, fname)
            assertTrue("Expected real repo sample $fname", src.exists())
            src.copyTo(File(workDir, fname), overwrite = true)
            manifestSamples.put(
                JSONObject()
                    .put("id", fname.removeSuffix(".wav"))
                    .put("filename", fname)
                    .put("category", cat)
                    .put("expectedMidis", JSONArray(midis))
            )
        }

        val manifest = JSONObject().put("samples", manifestSamples)
        val profile = AcousticCalibrator.calibratePiano(workDir, manifest)

        assertTrue(profile.getBoolean("calibrated"))
        val silence = profile.getJSONObject("silenceProfile")
        assertEquals(400, silence.getJSONArray("noiseBands").length())
        assertTrue(silence.getDouble("recommendedRmsGate") >= 0.0065)

        val templates = profile.getJSONObject("templates")
        val inharm = profile.getJSONObject("inharmonicity")
        assertEquals(61, templates.length())
        assertEquals(61, inharm.length())

        for (midi in 36..96) {
            val tArr = templates.getJSONArray(midi.toString())
            assertEquals(10, tArr.length())
            var normSq = 0.0
            for (h in 0 until 10) {
                val w = tArr.getDouble(h)
                normSq += w * w
            }
            assertEquals("Expected unit L2 norm for MIDI $midi", 1.0, sqrt(normSq), 0.02)
        }
        assertEquals(4, profile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
    }

    @Test
    fun calibratesUkuleleFromRecordedWavs() {
        val workDir = tempFolder.newFolder("uku_samples")
        val specs = listOf(
            Triple("uku_step_01_silence.wav", "silence", null),
            Triple("uku_step_02_open_g4.wav", "open_strings", 67),
            Triple("uku_step_03_open_c4.wav", "open_strings", 60),
            Triple("uku_step_04_open_e4.wav", "open_strings", 64),
            Triple("uku_step_05_open_a4.wav", "open_strings", 69),
            Triple("uku_step_15_fret_a5.wav", "fretboard_anchors", 81)
        )

        val manifestSamples = JSONArray()
        for ((fname, cat, midi) in specs) {
            synthesizeWavFile(File(workDir, fname), 48000, 1.0, midi)
            val exp = if (midi != null) listOf(midi) else emptyList()
            manifestSamples.put(
                JSONObject()
                    .put("id", fname.removeSuffix(".wav"))
                    .put("filename", fname)
                    .put("category", cat)
                    .put("expectedMidis", JSONArray(exp))
            )
        }

        val profile = AcousticCalibrator.calibrateUkulele(workDir, JSONObject().put("samples", manifestSamples))
        assertTrue(profile.getBoolean("calibrated"))
        assertEquals("ukulele", profile.getJSONObject("instrument").getString("type"))
        assertEquals(30, profile.getJSONObject("templates").length())
        assertEquals(30, profile.getJSONObject("inharmonicity").length())
        assertEquals(8, profile.getJSONObject("templates").getJSONArray("69").length())
        assertEquals(5, profile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
    }

    @Test(expected = IllegalStateException::class)
    fun ukuleleCalibrationFailsCleanlyWithZeroWavs() {
        val emptyDir = tempFolder.newFolder("empty_uku")
        AcousticCalibrator.calibrateUkulele(emptyDir, JSONObject().put("samples", JSONArray()))
    }

    private fun synthesizeGuitarWavFile(
        file: File,
        sampleRate: Int,
        durationSec: Double,
        midi: Int?,
        weakFundamental: Boolean = false,
        inharmonicityB: Double = 0.00008,
        amplitudeScale: Double = 1.0
    ) {
        val numSamples = (sampleRate * durationSec).toInt()
        val pcm = ShortArray(numSamples)
        if (midi == null) {
            var seed = 88L
            for (i in 0 until numSamples) {
                seed = (seed * 1103515245L + 12345L) and 0x7FFFFFFFL
                val noise = ((seed.toDouble() / 0x7FFFFFFFL) * 2.0 - 1.0) * 0.0014
                pcm[i] = (noise * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
            }
        } else {
            val f0 = 440.0 * 2.0.pow((midi - 69.0) / 12.0)
            val harms = if (weakFundamental) {
                doubleArrayOf(0.05, 0.36, 0.28, 0.18, 0.12, 0.08, 0.05, 0.03)
            } else {
                doubleArrayOf(0.30, 0.22, 0.15, 0.10, 0.06, 0.04, 0.025, 0.015)
            }
            for (i in 0 until numSamples) {
                val t = i.toDouble() / sampleRate
                val env = (t / 0.008).coerceAtMost(1.0) * exp(-t * 1.1)
                var v = 0.0
                for (hIdx in harms.indices) {
                    val h = hIdx + 1
                    val fh = h * f0 * sqrt(1.0 + inharmonicityB * h * h)
                    if (fh >= sampleRate * 0.42) break
                    v += harms[hIdx] * sin(2.0 * PI * fh * t)
                }
                pcm[i] = (v * env * amplitudeScale * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
            }
        }

        val dataBytes = numSamples * 2
        val baos = ByteArrayOutputStream(44 + dataBytes)
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        header.put("RIFF".toByteArray(Charsets.US_ASCII))
        header.putInt(36 + dataBytes)
        header.put("WAVE".toByteArray(Charsets.US_ASCII))
        header.put("fmt ".toByteArray(Charsets.US_ASCII))
        header.putInt(16)
        header.putShort(1) // PCM
        header.putShort(1) // Mono
        header.putInt(sampleRate)
        header.putInt(sampleRate * 2)
        header.putShort(2)
        header.putShort(16)
        header.put("data".toByteArray(Charsets.US_ASCII))
        header.putInt(dataBytes)
        baos.write(header.array())

        val sampleBuf = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        for (s in pcm) sampleBuf.putShort(s)
        baos.write(sampleBuf.array())
        file.writeBytes(baos.toByteArray())
    }

    @Test
    fun calibratesSteelStringGuitarFromRecordedWavs() {
        val workDir = tempFolder.newFolder("gtr_samples")
        val manifestSamples = JSONArray()

        fun addStep(
            fname: String,
            cat: String,
            midi: Int?,
            weakH1: Boolean = false,
            bVal: Double = 0.00008,
            ampScale: Double = 1.0
        ) {
            synthesizeGuitarWavFile(File(workDir, fname), 48000, 1.0, midi, weakH1, bVal, ampScale)
            val exp = if (midi != null) listOf(midi) else emptyList()
            manifestSamples.put(
                JSONObject()
                    .put("id", fname.removeSuffix(".wav"))
                    .put("filename", fname)
                    .put("category", cat)
                    .put("expectedMidis", JSONArray(exp))
            )
        }

        addStep("gtr_step_01_silence.wav", "silence", null)
        addStep("gtr_step_02_open_e2.wav", "open_strings", 40, weakH1 = true, bVal = 0.000045)
        addStep("gtr_step_03_open_a2.wav", "open_strings", 45, weakH1 = true, bVal = 0.000050)
        addStep("gtr_step_04_open_d3.wav", "open_strings", 50, bVal = 0.000065)
        addStep("gtr_step_05_open_g3.wav", "open_strings", 55, bVal = 0.000090)
        addStep("gtr_step_06_open_b3.wav", "open_strings", 59, bVal = 0.000085)
        addStep("gtr_step_07_open_e4.wav", "open_strings", 64, bVal = 0.000105)
        addStep("gtr_step_18_fret_e5.wav", "fretboard_anchors", 76, bVal = 0.000420)
        addStep("gtr_step_19_dyn_soft.wav", "dynamics_noise", 45, ampScale = 0.25)
        addStep("gtr_step_35_g3_fret4_b3.wav", "string_positions", 59, bVal = 0.000215)

        val profile = AcousticCalibrator.calibrateGuitar(workDir, JSONObject().put("samples", manifestSamples))

        assertTrue(profile.getBoolean("calibrated"))
        val inst = profile.getJSONObject("instrument")
        assertEquals("guitar", inst.getString("type"))
        assertEquals(38, inst.getInt("minMidi"))
        assertEquals(79, inst.getInt("maxMidi"))
        assertEquals(42, inst.getInt("numPitches"))
        assertEquals(6, inst.getInt("numStrings"))
        assertEquals(6, inst.getJSONObject("tunings").length())

        val dsp = profile.getJSONObject("dsp")
        assertEquals(4096, dsp.getInt("windowSize"))
        assertEquals(8192, dsp.getInt("fftSize"))
        assertEquals(1024, dsp.getInt("hopSize"))
        assertEquals(12, dsp.getInt("numHarmonics"))
        assertEquals(145, dsp.getInt("strumWindowMs"))
        assertEquals(0.46, dsp.getDouble("pluckFlatnessGate"), 1e-6)
        assertEquals(0.08, dsp.getDouble("lowBandRatioGate"), 1e-6)
        assertEquals(0.08, dsp.getDouble("squeakLowBandRatioMin"), 1e-6)
        assertEquals(0.70, dsp.getDouble("windowEdgeRatioGate"), 1e-6)
        assertEquals(58.0, dsp.getDouble("hpfHzStandard"), 1e-6)
        assertEquals(48.0, dsp.getDouble("hpfHzDropD"), 1e-6)

        val silence = profile.getJSONObject("silenceProfile")
        assertEquals(400, silence.getJSONArray("noiseBands").length())
        assertTrue(silence.getDouble("recommendedRmsGate") >= 0.0045)

        val templates = profile.getJSONObject("templates")
        val inharm = profile.getJSONObject("inharmonicity")
        assertEquals(42, templates.length())
        assertEquals(42, inharm.length())
        for (midi in 38..79) {
            val tArr = templates.getJSONArray(midi.toString())
            assertEquals(12, tArr.length())
            var normSq = 0.0
            for (h in 0 until 12) {
                val w = tArr.getDouble(h)
                normSq += w * w
            }
            assertEquals("Expected unit L2 norm for guitar MIDI $midi", 1.0, sqrt(normSq), 0.02)
        }

        // Only the 7 open/fretboard anchor steps should be in anchors (not silence, dynamics, or string_positions)
        assertEquals(7, profile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
        assertEquals(7, profile.getJSONObject("anchors").length())

        // Verify all 5 canonical same-pitch stringProfiles exist and pair 59 (B3·O vs G3·f4) is calibrated
        val sp = profile.getJSONObject("stringProfiles")
        assertEquals(5, sp.length())
        for (k in listOf("45", "50", "55", "59", "64")) {
            assertTrue("Missing guitar stringProfile for MIDI $k", sp.has(k))
            assertEquals(2, sp.getJSONObject(k).getJSONArray("positions").length())
        }
        assertTrue(sp.getJSONObject("59").getBoolean("calibrated"))
    }

    @Test(expected = IllegalStateException::class)
    fun guitarCalibrationFailsCleanlyWithZeroWavs() {
        val emptyDir = tempFolder.newFolder("empty_gtr")
        AcousticCalibrator.calibrateGuitar(emptyDir, JSONObject().put("samples", JSONArray()))
    }

    private fun synthesizeVocalWavFile(
        file: File,
        sampleRate: Int,
        durationSec: Double,
        midi: Double?,
        weakFundamental: Boolean = false,
        pureHeadVoice: Boolean = false,
        vibratoHz: Double = 0.0,
        vibratoCents: Double = 0.0
    ) {
        val numSamples = (sampleRate * durationSec).toInt()
        val pcm = ShortArray(numSamples)
        if (midi == null) {
            var seed = 2026L
            for (i in 0 until numSamples) {
                seed = (seed * 1103515245L + 12345L) and 0x7FFFFFFFL
                val noise = ((seed.toDouble() / 0x7FFFFFFFL) * 2.0 - 1.0) * 0.0014
                pcm[i] = (noise * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
            }
        } else {
            val baseF0 = 440.0 * 2.0.pow((midi - 69.0) / 12.0)
            val harms = when {
                weakFundamental -> doubleArrayOf(0.14, 1.0, 0.18, 0.70, 0.10, 0.25)
                pureHeadVoice -> doubleArrayOf(1.0, 0.12, 0.03)
                else -> doubleArrayOf(0.85, 1.0, 0.65, 0.42, 0.25, 0.14)
            }
            var phase = 0.0
            val invSr = 1.0 / sampleRate
            for (i in 0 until numSamples) {
                val t = i * invSr
                val instF0 = if (vibratoHz > 0.0) {
                    baseF0 * 2.0.pow((vibratoCents * sin(2.0 * PI * vibratoHz * t)) / 1200.0)
                } else {
                    baseF0
                }
                phase += 2.0 * PI * instF0 * invSr
                var s = 0.0
                for (hIdx in harms.indices) {
                    val h = hIdx + 1
                    if (h * instF0 >= sampleRate * 0.42) break
                    s += harms[hIdx] * sin(h * phase)
                }
                val env = (t / 0.025).coerceAtMost(1.0) * ((durationSec - t) / 0.030).coerceIn(0.0, 1.0)
                pcm[i] = (s * env * 0.18 * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
            }
        }

        val dataBytes = numSamples * 2
        val baos = ByteArrayOutputStream(44 + dataBytes)
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        header.put("RIFF".toByteArray(Charsets.US_ASCII))
        header.putInt(36 + dataBytes)
        header.put("WAVE".toByteArray(Charsets.US_ASCII))
        header.put("fmt ".toByteArray(Charsets.US_ASCII))
        header.putInt(16)
        header.putShort(1) // PCM
        header.putShort(1) // Mono
        header.putInt(sampleRate)
        header.putInt(sampleRate * 2)
        header.putShort(2)
        header.putShort(16)
        header.put("data".toByteArray(Charsets.US_ASCII))
        header.putInt(dataBytes)
        baos.write(header.array())

        val sampleBuf = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        for (s in pcm) sampleBuf.putShort(s)
        baos.write(sampleBuf.array())
        file.writeBytes(baos.toByteArray())
    }

    @Test
    fun calibratesMaleAndFemaleVocalProfilesFromSyntheticWavs() {
        // 1. Male Hindustani voice (L=G#2=44, R=C#3=49, H=E4=64 -> Male, Sa=C#3=49 Kali 1)
        val maleDir = tempFolder.newFolder("vocal_male_samples")
        synthesizeVocalWavFile(File(maleDir, "voc_step_01_silence.wav"), 48000, 0.55, null)
        synthesizeVocalWavFile(File(maleDir, "voc_step_02_range_rest.wav"), 48000, 0.65, 49.0)
        synthesizeVocalWavFile(File(maleDir, "voc_step_03_range_low.wav"), 48000, 0.65, 44.0, weakFundamental = true)
        synthesizeVocalWavFile(File(maleDir, "voc_step_04_range_high.wav"), 48000, 0.65, 64.0)
        synthesizeVocalWavFile(File(maleDir, "voc_step_05_swara_sa.wav"), 48000, 0.65, 49.0, weakFundamental = true)
        synthesizeVocalWavFile(
            File(maleDir, "voc_step_17_vibrato_andolan.wav"),
            48000,
            1.10,
            56.0,
            vibratoHz = 5.5,
            vibratoCents = 30.0
        )

        val maleManifest = JSONObject().put(
            "samples",
            JSONArray()
                .put(JSONObject().put("id", "voc_step_01_silence").put("filename", "voc_step_01_silence.wav").put("category", "silence"))
                .put(JSONObject().put("id", "voc_step_02_range_rest").put("filename", "voc_step_02_range_rest.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_03_range_low").put("filename", "voc_step_03_range_low.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_04_range_high").put("filename", "voc_step_04_range_high.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_05_swara_sa").put("filename", "voc_step_05_swara_sa.wav").put("category", "shuddha_swaras").put("expectedMidis", JSONArray(listOf(49))).put("swaraIndex", 0))
                .put(JSONObject().put("id", "voc_step_17_vibrato_andolan").put("filename", "voc_step_17_vibrato_andolan.wav").put("category", "expression").put("expectedMidis", JSONArray(listOf(56))).put("swaraIndex", 7))
        )

        val maleProfile = AcousticCalibrator.calibrateVocal(maleDir, maleManifest)
        assertTrue(maleProfile.getBoolean("calibrated"))
        assertEquals("vocal", maleProfile.getJSONObject("instrument").getString("type"))
        assertEquals(4096, maleProfile.getJSONObject("dsp").getInt("windowSize"))
        assertEquals(8192, maleProfile.getJSONObject("dsp").getInt("fftSize"))
        assertEquals(1024, maleProfile.getJSONObject("dsp").getInt("hopSize"))
        assertEquals(400, maleProfile.getJSONObject("silenceProfile").getJSONArray("noiseBands").length())
        assertTrue(maleProfile.getJSONObject("silenceProfile").getDouble("recommendedRmsGate") >= 0.0055)

        val maleVp = maleProfile.getJSONObject("voiceProfile")
        assertEquals("male", maleVp.getString("voiceType"))
        assertEquals("male", maleVp.getString("detectedVoiceType"))
        assertEquals(49, maleVp.getInt("recommendedSaMidi"))
        assertEquals(49, maleProfile.getInt("tonicSaMidi"))
        assertEquals("C#3", maleVp.getString("recommendedSaName"))
        assertTrue(maleVp.getDouble("vibratoRateHz") in 3.5..7.5)
        assertTrue(maleVp.getDouble("vibratoExtentCents") in 15.0..50.0)

        // 2. Female Hindustani voice (L=D#3=51, R=G#3=56, H=A#4=70 pure head voice -> Female, Sa=G#3=56 Kali 4)
        val femDir = tempFolder.newFolder("vocal_female_samples")
        synthesizeVocalWavFile(File(femDir, "voc_step_01_silence.wav"), 48000, 0.55, null)
        synthesizeVocalWavFile(File(femDir, "voc_step_02_range_rest.wav"), 48000, 0.65, 56.0)
        synthesizeVocalWavFile(File(femDir, "voc_step_03_range_low.wav"), 48000, 0.65, 51.0)
        synthesizeVocalWavFile(File(femDir, "voc_step_04_range_high.wav"), 48000, 0.65, 70.0, pureHeadVoice = true)

        val femManifest = JSONObject().put(
            "samples",
            JSONArray()
                .put(JSONObject().put("id", "voc_step_01_silence").put("filename", "voc_step_01_silence.wav").put("category", "silence"))
                .put(JSONObject().put("id", "voc_step_02_range_rest").put("filename", "voc_step_02_range_rest.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_03_range_low").put("filename", "voc_step_03_range_low.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_04_range_high").put("filename", "voc_step_04_range_high.wav").put("category", "voice_range"))
        )

        val femProfile = AcousticCalibrator.calibrateVocal(femDir, femManifest)
        assertTrue(femProfile.getBoolean("calibrated"))
        val femVp = femProfile.getJSONObject("voiceProfile")
        assertEquals("female", femVp.getString("voiceType"))
        assertEquals("female", femVp.getString("detectedVoiceType"))
        assertEquals(56, femVp.getInt("recommendedSaMidi"))
        assertEquals(56, femProfile.getInt("tonicSaMidi"))
        assertEquals("G#3", femVp.getString("recommendedSaName"))
        assertEquals(120.0, femVp.getDouble("hpfHz"), 0.1)
    }

    @Test(expected = IllegalStateException::class)
    fun vocalCalibrationFailsCleanlyWithZeroWavs() {
        val emptyDir = tempFolder.newFolder("empty_vocal")
        AcousticCalibrator.calibrateVocal(emptyDir, JSONObject().put("samples", JSONArray()))
    }

    @Test(expected = IllegalStateException::class)
    fun pianoCalibrationFailsCleanlyWithZeroWavs() {
        val emptyDir = tempFolder.newFolder("empty_piano")
        AcousticCalibrator.calibratePiano(emptyDir, JSONObject().put("samples", JSONArray()))
    }

    @Test
    fun readWavMonoRejectsNonPcmAndOverflowChunkSizesAndParsesOddChunksAndStereo() {
        fun writeCustomWav(
            file: File,
            audioFormat: Short = 1,
            channels: Short = 1,
            sampleRate: Int = 48000,
            bitsPerSample: Short = 16,
            extraChunkId: String? = null,
            extraChunkDeclaredSize: Int = 0,
            extraChunkActualBytes: ByteArray = ByteArray(0),
            pcmShorts: ShortArray = shortArrayOf(1000, -1000, 2000, -2000)
        ) {
            val dataBytes = pcmShorts.size * 2
            val baos = ByteArrayOutputStream()
            val riffHdr = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN)
            riffHdr.put("RIFF".toByteArray(Charsets.US_ASCII))
            riffHdr.putInt(36 + dataBytes + extraChunkActualBytes.size)
            riffHdr.put("WAVE".toByteArray(Charsets.US_ASCII))
            baos.write(riffHdr.array())

            if (extraChunkId != null) {
                val extraHdr = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                extraHdr.put(extraChunkId.toByteArray(Charsets.US_ASCII))
                extraHdr.putInt(extraChunkDeclaredSize)
                baos.write(extraHdr.array())
                baos.write(extraChunkActualBytes)
            }

            val fmtHdr = ByteBuffer.allocate(24).order(ByteOrder.LITTLE_ENDIAN)
            fmtHdr.put("fmt ".toByteArray(Charsets.US_ASCII))
            fmtHdr.putInt(16)
            fmtHdr.putShort(audioFormat)
            fmtHdr.putShort(channels)
            fmtHdr.putInt(sampleRate)
            fmtHdr.putInt(sampleRate * channels * (bitsPerSample / 8))
            fmtHdr.putShort((channels * (bitsPerSample / 8)).toShort())
            fmtHdr.putShort(bitsPerSample)
            baos.write(fmtHdr.array())

            val dataHdr = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
            dataHdr.put("data".toByteArray(Charsets.US_ASCII))
            dataHdr.putInt(dataBytes)
            baos.write(dataHdr.array())

            val sampleBuf = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
            for (s in pcmShorts) sampleBuf.putShort(s)
            baos.write(sampleBuf.array())
            file.writeBytes(baos.toByteArray())
        }

        fun assertReadFailsWithIllegalArgument(file: File, label: String) {
            var threw = false
            try {
                AcousticCalibrator.readWavMono(file)
            } catch (_: IllegalArgumentException) {
                threw = true
            }
            assertTrue("Expected IllegalArgumentException for $label", threw)
        }

        // 1. Invalid formats & invalid bitsPerSample must fail cleanly
        val badFloatBitsWav = File(tempFolder.root, "ieee_float_16bit.wav")
        writeCustomWav(badFloatBitsWav, audioFormat = 3, bitsPerSample = 16)
        assertReadFailsWithIllegalArgument(badFloatBitsWav, "16-bit IEEE float")

        val alawWav = File(tempFolder.root, "alaw.wav")
        writeCustomWav(alawWav, audioFormat = 6)
        assertReadFailsWithIllegalArgument(alawWav, "A-Law audioFormat=6")

        val bit12Wav = File(tempFolder.root, "pcm12.wav")
        writeCustomWav(bit12Wav, bitsPerSample = 12)
        assertReadFailsWithIllegalArgument(bit12Wav, "12-bit PCM")

        // 2. Invalid sampleRate, invalid channels, and 0-sample data chunk must fail cleanly
        val zeroSrWav = File(tempFolder.root, "zero_sr.wav")
        writeCustomWav(zeroSrWav, sampleRate = 0)
        assertReadFailsWithIllegalArgument(zeroSrWav, "sampleRate=0")

        val hugeSrWav = File(tempFolder.root, "huge_sr.wav")
        writeCustomWav(hugeSrWav, sampleRate = 500000)
        assertReadFailsWithIllegalArgument(hugeSrWav, "sampleRate=500000")

        val zeroChWav = File(tempFolder.root, "zero_ch.wav")
        writeCustomWav(zeroChWav, channels = 0)
        assertReadFailsWithIllegalArgument(zeroChWav, "channels=0")

        val tooManyChWav = File(tempFolder.root, "ch16.wav")
        writeCustomWav(tooManyChWav, channels = 16)
        assertReadFailsWithIllegalArgument(tooManyChWav, "channels=16")

        val emptyDataWav = File(tempFolder.root, "empty_data.wav")
        writeCustomWav(emptyDataWav, pcmShorts = shortArrayOf())
        assertReadFailsWithIllegalArgument(emptyDataWav, "0-sample data chunk")

        // 3. Corrupt / overflow chunkSize (0x7FFFFFFF and 0xFFFFFFFF = -1 signed), tiny file, and oversized WAV must fail safely without OOM/loop
        val hugeChunkWav = File(tempFolder.root, "huge_chunk.wav")
        writeCustomWav(hugeChunkWav, extraChunkId = "JUNK", extraChunkDeclaredSize = 0x7FFFFFFF)
        assertReadFailsWithIllegalArgument(hugeChunkWav, "0x7FFFFFFF chunkSize")

        val negChunkWav = File(tempFolder.root, "unsigned_max_chunk.wav")
        writeCustomWav(negChunkWav, extraChunkId = "JUNK", extraChunkDeclaredSize = -1)
        assertReadFailsWithIllegalArgument(negChunkWav, "0xFFFFFFFF unsigned chunkSize")

        val tooSmallWav = File(tempFolder.root, "tiny.wav").apply { writeBytes("RIFF1234".toByteArray()) }
        assertReadFailsWithIllegalArgument(tooSmallWav, "tiny < 44 byte file")

        val oversizedWav = File(tempFolder.root, "oversized_sparse.wav")
        RandomAccessFile(oversizedWav, "rw").use { raf ->
            raf.setLength(AcousticCalibrator.MAX_WAV_BYTES.toLong() + 1024L)
        }
        assertReadFailsWithIllegalArgument(oversizedWav, "oversized > MAX_WAV_BYTES WAV")
        oversizedWav.delete()

        // 4. Valid odd-sized chunk (size=5, padded to 6 bytes) + stereo 2-channel downmix (averages Ch0 & Ch1)
        val oddStereoWav = File(tempFolder.root, "odd_chunk_stereo.wav")
        writeCustomWav(
            oddStereoWav,
            audioFormat = 1,
            channels = 2,
            sampleRate = 44100,
            bitsPerSample = 16,
            extraChunkId = "LIST",
            extraChunkDeclaredSize = 5,
            extraChunkActualBytes = byteArrayOf(1, 2, 3, 4, 5, 0), // 5 bytes + 1 pad byte
            pcmShorts = shortArrayOf(16384, -8192, -16384, 8192)
        )
        val parsed = AcousticCalibrator.readWavMono(oddStereoWav)
        assertEquals(44100, parsed.sampleRate)
        assertEquals(2, parsed.samples.size)
        // Frame 0: (0.5 + (-0.25)) / 2 = 0.125; Frame 1: (-0.5 + 0.25) / 2 = -0.125
        assertEquals(0.125, parsed.samples[0], 1e-4)
        assertEquals(-0.125, parsed.samples[1], 1e-4)

        // 5. `data` chunk appearing BEFORE `fmt ` chunk must parse cleanly
        val dataBeforeFmtWav = File(tempFolder.root, "data_before_fmt.wav")
        run {
            val baos = ByteArrayOutputStream()
            val riff = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN)
            riff.put("RIFF".toByteArray(Charsets.US_ASCII))
            riff.putInt(4 + 8 + 4 + 8 + 16)
            riff.put("WAVE".toByteArray(Charsets.US_ASCII))
            baos.write(riff.array())
            val dataHdr = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN)
            dataHdr.put("data".toByteArray(Charsets.US_ASCII))
            dataHdr.putInt(4)
            dataHdr.putShort(16384)
            dataHdr.putShort(-16384)
            baos.write(dataHdr.array())
            val fmt = ByteBuffer.allocate(24).order(ByteOrder.LITTLE_ENDIAN)
            fmt.put("fmt ".toByteArray(Charsets.US_ASCII))
            fmt.putInt(16)
            fmt.putShort(1); fmt.putShort(1); fmt.putInt(48000); fmt.putInt(96000); fmt.putShort(2); fmt.putShort(16)
            baos.write(fmt.array())
            dataBeforeFmtWav.writeBytes(baos.toByteArray())
        }
        val dbfParsed = AcousticCalibrator.readWavMono(dataBeforeFmtWav)
        assertEquals(48000, dbfParsed.sampleRate)
        assertEquals(2, dbfParsed.samples.size)
        assertEquals(0.5, dbfParsed.samples[0], 1e-4)
        assertEquals(-0.5, dbfParsed.samples[1], 1e-4)

        // 6. 24-bit PCM, 32-bit IEEE Float, 8-bit PCM, and WAVE_FORMAT_EXTENSIBLE (0xFFFE)
        val pcm24Wav = File(tempFolder.root, "valid_pcm24.wav")
        run {
            val payload = byteArrayOf(
                0x00, 0x00, 0x40, // +4194304 / 8388608 = +0.5
                0x00, 0x00, 0xC0.toByte() // -4194304 / 8388608 = -0.5
            )
            val bb = ByteBuffer.allocate(44 + payload.size).order(ByteOrder.LITTLE_ENDIAN)
            bb.put("RIFF".toByteArray(Charsets.US_ASCII)); bb.putInt(36 + payload.size); bb.put("WAVE".toByteArray(Charsets.US_ASCII))
            bb.put("fmt ".toByteArray(Charsets.US_ASCII)); bb.putInt(16); bb.putShort(1); bb.putShort(1)
            bb.putInt(48000); bb.putInt(48000 * 3); bb.putShort(3); bb.putShort(24)
            bb.put("data".toByteArray(Charsets.US_ASCII)); bb.putInt(payload.size); bb.put(payload)
            pcm24Wav.writeBytes(bb.array())
        }
        val parsed24 = AcousticCalibrator.readWavMono(pcm24Wav)
        assertEquals(2, parsed24.samples.size)
        assertEquals(0.5, parsed24.samples[0], 1e-4)
        assertEquals(-0.5, parsed24.samples[1], 1e-4)

        val float32Wav = File(tempFolder.root, "valid_float32.wav")
        run {
            val bb = ByteBuffer.allocate(44 + 8).order(ByteOrder.LITTLE_ENDIAN)
            bb.put("RIFF".toByteArray(Charsets.US_ASCII)); bb.putInt(36 + 8); bb.put("WAVE".toByteArray(Charsets.US_ASCII))
            bb.put("fmt ".toByteArray(Charsets.US_ASCII)); bb.putInt(16); bb.putShort(3); bb.putShort(1)
            bb.putInt(44100); bb.putInt(44100 * 4); bb.putShort(4); bb.putShort(32)
            bb.put("data".toByteArray(Charsets.US_ASCII)); bb.putInt(8)
            bb.putFloat(0.25f); bb.putFloat(-0.75f)
            float32Wav.writeBytes(bb.array())
        }
        val parsedF32 = AcousticCalibrator.readWavMono(float32Wav)
        assertEquals(44100, parsedF32.sampleRate)
        assertEquals(2, parsedF32.samples.size)
        assertEquals(0.25, parsedF32.samples[0], 1e-5)
        assertEquals(-0.75, parsedF32.samples[1], 1e-5)

        val extWav = File(tempFolder.root, "valid_extensible_float32.wav")
        run {
            val bb = ByteBuffer.allocate(12 + 8 + 40 + 8 + 8).order(ByteOrder.LITTLE_ENDIAN)
            bb.put("RIFF".toByteArray(Charsets.US_ASCII)); bb.putInt(4 + 48 + 16); bb.put("WAVE".toByteArray(Charsets.US_ASCII))
            bb.put("fmt ".toByteArray(Charsets.US_ASCII)); bb.putInt(40)
            bb.putShort(0xFFFE.toShort()); bb.putShort(1); bb.putInt(48000); bb.putInt(48000 * 4); bb.putShort(4); bb.putShort(32)
            bb.putShort(22); bb.putShort(32); bb.putInt(0x04) // cbSize=22, validBits=32, channelMask=FC
            bb.putShort(3) // SubFormat = IEEE Float (3)
            bb.put(ByteArray(14))
            bb.put("data".toByteArray(Charsets.US_ASCII)); bb.putInt(8)
            bb.putFloat(0.6f); bb.putFloat(-0.4f)
            extWav.writeBytes(bb.array())
        }
        val parsedExt = AcousticCalibrator.readWavMono(extWav)
        assertEquals(2, parsedExt.samples.size)
        assertEquals(0.6, parsedExt.samples[0], 1e-4)
        assertEquals(-0.4, parsedExt.samples[1], 1e-4)
    }

    @Test
    fun calibratesPianoUsingTargetNotesManifestSchema() {
        // Exercises AcousticCalibrator.extractExpectedMidis() targetNotes fallback (real audio_dataset/manifest.json schema)
        val repoSamples = File(repoRoot(), "audio_dataset/samples")
        val workDir = tempFolder.newFolder("piano_target_notes")

        val realManifest = JSONObject(File(repoRoot(), "audio_dataset/manifest.json").readText(Charsets.UTF_8))
        val targetStepIds = setOf("step_01_silence", "step_02_c2", "step_09_c4", "step_14_a4", "step_20_c7")
        val filteredSamples = JSONArray()
        val allSamples = realManifest.getJSONArray("samples")
        for (i in 0 until allSamples.length()) {
            val s = allSamples.getJSONObject(i)
            val id = s.getString("id")
            if (id !in targetStepIds) continue
            // Confirm this fixture uses targetNotes without expectedMidis
            assertTrue("Expected real manifest entry $id to omit expectedMidis", !s.has("expectedMidis"))
            val fname = s.getString("filename")
            File(repoSamples, fname).copyTo(File(workDir, fname), overwrite = true)
            filteredSamples.put(s)
        }
        assertEquals(5, filteredSamples.length())

        val profile = AcousticCalibrator.calibratePiano(workDir, JSONObject().put("samples", filteredSamples))
        assertTrue(profile.getBoolean("calibrated"))
        assertEquals(61, profile.getJSONObject("templates").length())
        assertEquals(4, profile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
        val inharm = profile.getJSONObject("inharmonicity")
        for (midi in 36..96) {
            val b = inharm.getDouble(midi.toString())
            assertTrue("Expected finite plausible piano B for MIDI $midi, got $b", b.isFinite() && b in 0.0..0.001)
        }
    }

    @Test
    fun estimatesVocalPitchBelow133HzAt96kHzSampleRate() {
        // At 96 kHz, G2 (MIDI 43 = 98.0 Hz) has period tau = 980 samples and A2 (MIDI 45 = 110.0 Hz) has tau = 873 samples;
        // both exceed the old hardcoded tauMax=720 cap (which cut off all pitches below 133.3 Hz).
        val dir96k = tempFolder.newFolder("vocal_96k_low_male")
        synthesizeVocalWavFile(File(dir96k, "voc_step_01_silence.wav"), 96000, 0.40, null)
        synthesizeVocalWavFile(File(dir96k, "voc_step_02_range_rest.wav"), 96000, 0.55, 45.0) // A2 = 110 Hz (tau ~873)
        synthesizeVocalWavFile(File(dir96k, "voc_step_03_range_low.wav"), 96000, 0.55, 43.0)  // G2 = 98 Hz (tau ~980)
        synthesizeVocalWavFile(File(dir96k, "voc_step_04_range_high.wav"), 96000, 0.55, 62.0) // D4 = 293.7 Hz

        val manifest96k = JSONObject().put(
            "samples",
            JSONArray()
                .put(JSONObject().put("id", "voc_step_01_silence").put("filename", "voc_step_01_silence.wav").put("category", "silence"))
                .put(JSONObject().put("id", "voc_step_02_range_rest").put("filename", "voc_step_02_range_rest.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_03_range_low").put("filename", "voc_step_03_range_low.wav").put("category", "voice_range"))
                .put(JSONObject().put("id", "voc_step_04_range_high").put("filename", "voc_step_04_range_high.wav").put("category", "voice_range"))
        )

        val profile = AcousticCalibrator.calibrateVocal(dir96k, manifest96k)
        assertTrue(profile.getBoolean("calibrated"))
        assertEquals(96000, profile.getJSONObject("dsp").getInt("calibrationSampleRate"))

        val vp = profile.getJSONObject("voiceProfile")
        assertEquals("male", vp.getString("voiceType"))
        assertEquals("Expected low pitch near G2 (43) at 96 kHz", 43.0, vp.getDouble("comfortableLowMidi"), 1.5)
        assertEquals("Expected resting pitch near A2 (45) at 96 kHz", 45.0, vp.getDouble("restingPitchMidi"), 1.5)
        assertTrue("Expected low Hz < 115 Hz, got ${vp.getDouble("comfortableLowHz")}", vp.getDouble("comfortableLowHz") < 115.0)
        assertTrue("Expected resting Hz < 125 Hz, got ${vp.getDouble("restingPitchHz")}", vp.getDouble("restingPitchHz") < 125.0)
    }

    @Test
    fun generatesUkuleleStringProfilesMeasuredAndPhysicsExtrapolated() {
        // 1. Measured stringProfiles via steps 29, 30, 31 (using real repo ukulele WAVs)
        val repoUkuSamples = File(repoRoot(), "audio_dataset/ukulele/samples")
        val measuredDir = tempFolder.newFolder("uku_string_profiles_measured")
        val measuredSpecs = listOf(
            Triple("uku_step_01_silence.wav", "silence", emptyList<Int>()),
            Triple("uku_step_02_open_g4.wav", "open_strings", listOf(67)),
            Triple("uku_step_03_open_c4.wav", "open_strings", listOf(60)),
            Triple("uku_step_04_open_e4.wav", "open_strings", listOf(64)),
            Triple("uku_step_05_open_a4.wav", "open_strings", listOf(69)),
            Triple("uku_step_29_e_fret3_g4.wav", "string_positions", listOf(67)),
            Triple("uku_step_30_g_fret2_a4.wav", "string_positions", listOf(69)),
            Triple("uku_step_31_c_fret4_e4.wav", "string_positions", listOf(64))
        )
        val measuredManifest = JSONArray()
        for ((fname, cat, midis) in measuredSpecs) {
            File(repoUkuSamples, fname).copyTo(File(measuredDir, fname), overwrite = true)
            measuredManifest.put(
                JSONObject()
                    .put("id", fname.removeSuffix(".wav"))
                    .put("filename", fname)
                    .put("category", cat)
                    .put("expectedMidis", JSONArray(midis))
            )
        }

        val measuredProfile = AcousticCalibrator.calibrateUkulele(measuredDir, JSONObject().put("samples", measuredManifest))
        assertTrue(measuredProfile.getBoolean("calibrated"))
        val dsp = measuredProfile.getJSONObject("dsp")
        assertEquals(122, dsp.getInt("strumWindowMs"))
        assertEquals(0.44, dsp.getDouble("pluckFlatnessGate"), 1e-6)
        assertEquals(0.70, dsp.getDouble("windowEdgeRatioGate"), 1e-6)

        // Verify all 30 ukulele templates are unit L2-normalized and inharmonicity is finite/plausible
        val templates = measuredProfile.getJSONObject("templates")
        val inharm = measuredProfile.getJSONObject("inharmonicity")
        assertEquals(30, templates.length())
        for (midi in 55..84) {
            val arr = templates.getJSONArray(midi.toString())
            assertEquals(8, arr.length())
            var normSq = 0.0
            for (h in 0 until 8) {
                val w = arr.getDouble(h)
                normSq += w * w
            }
            assertEquals("Expected unit L2 norm for ukulele MIDI $midi", 1.0, sqrt(normSq), 0.02)
            val b = inharm.getDouble(midi.toString())
            assertTrue("Expected finite plausible ukulele B for MIDI $midi, got $b", b.isFinite() && b in 0.0..0.001)
        }

        val spMeasured = measuredProfile.getJSONObject("stringProfiles")
        assertEquals(3, spMeasured.length())
        for (midiKey in listOf("67", "69", "64")) {
            val pair = spMeasured.getJSONObject(midiKey)
            assertTrue("Expected stringProfile $midiKey to be measured/calibrated", pair.getBoolean("calibrated"))
            val positions = pair.getJSONArray("positions")
            assertEquals(2, positions.length())
            assertEquals("measured", positions.getJSONObject(0).getString("source"))
            assertEquals("measured", positions.getJSONObject(1).getString("source"))
        }

        // 2. Physics-extrapolated stringProfiles when steps 29/30/31 are absent but neighbor fret steps exist
        val extrapDir = tempFolder.newFolder("uku_string_profiles_extrapolated")
        val extrapSpecs = listOf(
            Triple("uku_step_01_silence.wav", "silence", null),
            Triple("uku_step_02_open_g4.wav", "open_strings", 67),
            Triple("uku_step_04_open_e4.wav", "open_strings", 64),
            Triple("uku_step_05_open_a4.wav", "open_strings", 69),
            Triple("uku_step_06_fret_d4.wav", "fretboard_anchors", 62),
            Triple("uku_step_07_fret_f4.wav", "fretboard_anchors", 65),
            Triple("uku_step_08_fret_fs4.wav", "fretboard_anchors", 66),
            Triple("uku_step_09_fret_bb4.wav", "fretboard_anchors", 70)
        )
        val extrapManifest = JSONArray()
        for ((fname, cat, midi) in extrapSpecs) {
            synthesizeWavFile(File(extrapDir, fname), 48000, 0.85, midi)
            val exp = if (midi != null) listOf(midi) else emptyList()
            extrapManifest.put(
                JSONObject()
                    .put("id", fname.removeSuffix(".wav"))
                    .put("filename", fname)
                    .put("category", cat)
                    .put("expectedMidis", JSONArray(exp))
            )
        }
        val extrapProfile = AcousticCalibrator.calibrateUkulele(extrapDir, JSONObject().put("samples", extrapManifest))
        val spExtrap = extrapProfile.getJSONObject("stringProfiles")
        assertEquals(3, spExtrap.length())
        for (midiKey in listOf("67", "69", "64")) {
            val pair = spExtrap.getJSONObject(midiKey)
            assertTrue("Expected extrapolated stringProfile $midiKey to have calibrated=false", !pair.getBoolean("calibrated"))
            val positions = pair.getJSONArray("positions")
            assertEquals(2, positions.length())
            assertEquals("measured", positions.getJSONObject(0).getString("source"))
            assertEquals("physics_extrapolated", positions.getJSONObject(1).getString("source"))
        }
    }

    private fun synthesizePureToneWav(file: File, sampleRate: Int, durationSec: Double, freqHz: Double, amp: Double = 0.25) {
        val n = (sampleRate * durationSec).toInt()
        val pcm = ShortArray(n)
        for (i in 0 until n) {
            val t = i.toDouble() / sampleRate
            val env = (t / 0.01).coerceAtMost(1.0) * ((durationSec - t) / 0.02).coerceIn(0.0, 1.0)
            val s = amp * env * sin(2.0 * PI * freqHz * t)
            pcm[i] = (s * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
        }
        writePcm16MonoWav(file, sampleRate, pcm)
    }

    private fun writePcm16MonoWav(file: File, sampleRate: Int, pcm: ShortArray) {
        val dataBytes = pcm.size * 2
        val bb = ByteBuffer.allocate(44 + dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        bb.put("RIFF".toByteArray(Charsets.US_ASCII))
        bb.putInt(36 + dataBytes)
        bb.put("WAVE".toByteArray(Charsets.US_ASCII))
        bb.put("fmt ".toByteArray(Charsets.US_ASCII))
        bb.putInt(16); bb.putShort(1); bb.putShort(1)
        bb.putInt(sampleRate); bb.putInt(sampleRate * 2); bb.putShort(2); bb.putShort(16)
        bb.put("data".toByteArray(Charsets.US_ASCII))
        bb.putInt(dataBytes)
        for (s in pcm) bb.putShort(s)
        file.writeBytes(bb.array())
    }

    @Test
    fun reportsHonestZeroAnchorCalibrationAndRejectsZeroEnergyAnchorsAcrossAllInstruments() {
        // 1. Piano with silence-only + a zero-energy/off-pitch anchor (1900 Hz pure sine labeled as C2 MIDI 36)
        val pianoDir = tempFolder.newFolder("zero_anchor_piano")
        synthesizeWavFile(File(pianoDir, "step_01_silence.wav"), 48000, 0.5, null)
        synthesizePureToneWav(File(pianoDir, "step_02_c2.wav"), 48000, 0.5, 1900.0)
        val pianoManifest = JSONObject().put(
            "samples",
            JSONArray()
                .put(JSONObject().put("id", "step_01_silence").put("filename", "step_01_silence.wav").put("category", "silence"))
                .put(JSONObject().put("id", "step_02_c2").put("filename", "step_02_c2.wav").put("category", "single_bass").put("expectedMidis", JSONArray(listOf(36))))
        )
        val pianoProfile = AcousticCalibrator.calibratePiano(pianoDir, pianoManifest)
        assertFalse("Zero-anchor Piano must report calibrated=false", pianoProfile.getBoolean("calibrated"))
        assertEquals(0, pianoProfile.getJSONObject("benchmarkSummary").getInt("anchorsExtracted"))
        assertEquals(0, pianoProfile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
        assertEquals(
            0.0,
            pianoProfile.getJSONObject("benchmarkSummary").getJSONObject("polyphonicSubset").getJSONObject("calibratedPolyZeroShot").getDouble("f1"),
            1e-6
        )
        assertTrue(pianoProfile.optString("warning").isNotBlank())
        // Fallback template for MIDI 36 must NOT be all-zero
        val c2Weights = pianoProfile.getJSONObject("templates").getJSONArray("36")
        var c2NormSq = 0.0
        for (h in 0 until c2Weights.length()) { val w = c2Weights.getDouble(h); c2NormSq += w * w }
        assertEquals("Zero-energy anchor must fall back to unit-norm default template", 1.0, sqrt(c2NormSq), 0.02)

        // 2. Ukulele with silence-only WAV
        val ukuDir = tempFolder.newFolder("zero_anchor_uku")
        synthesizeWavFile(File(ukuDir, "uku_step_01_silence.wav"), 48000, 0.5, null)
        val ukuProfile = AcousticCalibrator.calibrateUkulele(
            ukuDir,
            JSONObject().put("samples", JSONArray().put(JSONObject().put("id", "uku_step_01_silence").put("filename", "uku_step_01_silence.wav").put("category", "silence")))
        )
        assertFalse("Zero-anchor Ukulele must report calibrated=false", ukuProfile.getBoolean("calibrated"))
        assertEquals(0, ukuProfile.getJSONObject("benchmarkSummary").getInt("anchorsExtracted"))
        assertEquals(0.0, ukuProfile.getJSONObject("benchmarkSummary").getJSONObject("strummedChordsZeroShot").getDouble("f1"), 1e-6)
        assertTrue(ukuProfile.optString("warning").isNotBlank())

        // 3. Guitar with silence-only WAV -> exercises defaultGuitarPhysics weak-h1 attenuation
        val gtrDir = tempFolder.newFolder("zero_anchor_gtr")
        synthesizeWavFile(File(gtrDir, "gtr_step_01_silence.wav"), 48000, 0.5, null)
        val gtrProfile = AcousticCalibrator.calibrateGuitar(
            gtrDir,
            JSONObject().put("samples", JSONArray().put(JSONObject().put("id", "gtr_step_01_silence").put("filename", "gtr_step_01_silence.wav").put("category", "silence")))
        )
        assertFalse("Zero-anchor Guitar must report calibrated=false", gtrProfile.getBoolean("calibrated"))
        assertEquals(0, gtrProfile.getJSONObject("benchmarkSummary").getInt("anchorsExtracted"))
        assertEquals(0.0, gtrProfile.getJSONObject("benchmarkSummary").getJSONObject("strummedChordsZeroShot").getDouble("f1"), 1e-6)
        assertTrue(gtrProfile.optString("warning").isNotBlank())
        val gtrTemplates = gtrProfile.getJSONObject("templates")
        assertTrue(
            "Expected defaultGuitarPhysics weak-h1 attenuation on Drop-D D2 (38) vs A2 (45)",
            gtrTemplates.getJSONArray("38").getDouble(0) < gtrTemplates.getJSONArray("45").getDouble(0)
        )

        // 4. Vocal with silence-only WAV
        val vocDir = tempFolder.newFolder("zero_voiced_vocal")
        synthesizeVocalWavFile(File(vocDir, "voc_step_01_silence.wav"), 48000, 0.5, null)
        val vocProfile = AcousticCalibrator.calibrateVocal(
            vocDir,
            JSONObject().put("samples", JSONArray().put(JSONObject().put("id", "voc_step_01_silence").put("filename", "voc_step_01_silence.wav").put("category", "silence")))
        )
        assertFalse("Zero-voiced Vocal must report calibrated=false", vocProfile.getBoolean("calibrated"))
        assertEquals(0, vocProfile.getJSONObject("benchmarkSummary").getInt("voicedFrames"))
        assertEquals(0.0, vocProfile.getJSONObject("benchmarkSummary").getDouble("rpa50"), 1e-6)
        assertTrue(vocProfile.optString("warning").isNotBlank())
    }

    @Test
    fun pianoAndUkuleleDoNotOverwriteCleanAnchorsWithDynamicsOrUnison() {
        // 1. Piano: clean C4 (rich harmonics) + dynamics C4 (pure sine, h2 = 0)
        val pianoDir = tempFolder.newFolder("piano_no_dyn_overwrite")
        synthesizeWavFile(File(pianoDir, "step_01_silence.wav"), 48000, 0.5, null)
        synthesizeWavFile(File(pianoDir, "step_09_c4.wav"), 48000, 0.7, 60) // rich harmonics (h2=0.65)
        synthesizePureToneWav(File(pianoDir, "step_21_dyn_soft.wav"), 48000, 0.7, 261.63, amp = 0.08) // pure sine (h2=0)
        synthesizePureToneWav(File(pianoDir, "step_22_dyn_loud.wav"), 48000, 0.7, 261.63, amp = 0.35) // pure sine (h2=0)
        val pianoManifest = JSONObject().put(
            "samples",
            JSONArray()
                .put(JSONObject().put("id", "step_01_silence").put("filename", "step_01_silence.wav").put("category", "silence"))
                .put(JSONObject().put("id", "step_09_c4").put("filename", "step_09_c4.wav").put("category", "single_treble").put("expectedMidis", JSONArray(listOf(60))))
                .put(JSONObject().put("id", "step_21_dyn_soft").put("filename", "step_21_dyn_soft.wav").put("category", "dynamics").put("expectedMidis", JSONArray(listOf(60))))
                .put(JSONObject().put("id", "step_22_dyn_loud").put("filename", "step_22_dyn_loud.wav").put("category", "dynamics").put("expectedMidis", JSONArray(listOf(60))))
        )
        val pianoProfile = AcousticCalibrator.calibratePiano(pianoDir, pianoManifest)
        assertTrue(pianoProfile.getBoolean("calibrated"))
        assertEquals(1, pianoProfile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
        val c4H2 = pianoProfile.getJSONObject("templates").getJSONArray("60").getDouble(1)
        assertTrue("Clean C4 anchor h2 ($c4H2) must not be overwritten by pure-sine dynamics step", c4H2 > 0.35)

        // 2. Ukulele: clean open C4 & A4 + dynamics C4 + unison A4 (intervals)
        val ukuDir = tempFolder.newFolder("uku_no_dyn_unison_overwrite")
        synthesizeWavFile(File(ukuDir, "uku_step_01_silence.wav"), 48000, 0.5, null)
        synthesizeWavFile(File(ukuDir, "uku_step_03_open_c4.wav"), 48000, 0.7, 60)
        synthesizeWavFile(File(ukuDir, "uku_step_05_open_a4.wav"), 48000, 0.7, 69)
        synthesizePureToneWav(File(ukuDir, "uku_step_16_dyn_soft.wav"), 48000, 0.7, 261.63, amp = 0.08)
        synthesizePureToneWav(File(ukuDir, "uku_step_20_unison_a4.wav"), 48000, 0.7, 440.0, amp = 0.25)
        val ukuManifest = JSONObject().put(
            "samples",
            JSONArray()
                .put(JSONObject().put("id", "uku_step_01_silence").put("filename", "uku_step_01_silence.wav").put("category", "silence"))
                .put(JSONObject().put("id", "uku_step_03_open_c4").put("filename", "uku_step_03_open_c4.wav").put("category", "open_strings").put("expectedMidis", JSONArray(listOf(60))))
                .put(JSONObject().put("id", "uku_step_05_open_a4").put("filename", "uku_step_05_open_a4.wav").put("category", "open_strings").put("expectedMidis", JSONArray(listOf(69))))
                .put(JSONObject().put("id", "uku_step_16_dyn_soft").put("filename", "uku_step_16_dyn_soft.wav").put("category", "dynamics").put("expectedMidis", JSONArray(listOf(60))))
                .put(JSONObject().put("id", "uku_step_20_unison_a4").put("filename", "uku_step_20_unison_a4.wav").put("category", "intervals").put("expectedMidis", JSONArray(listOf(69))))
        )
        val ukuProfile = AcousticCalibrator.calibrateUkulele(ukuDir, ukuManifest)
        assertTrue(ukuProfile.getBoolean("calibrated"))
        assertEquals(2, ukuProfile.getJSONObject("benchmarkSummary").getInt("anchorsCalibrated"))
        assertTrue("Clean Ukulele C4 h2 must not be overwritten by dynamics", ukuProfile.getJSONObject("templates").getJSONArray("60").getDouble(1) > 0.35)
        assertTrue("Clean Ukulele A4 h2 must not be overwritten by unison interval", ukuProfile.getJSONObject("templates").getJSONArray("69").getDouble(1) > 0.35)
    }

    @Test
    fun guitarCalibratesWoundPlainBoundaryRelativeDispersionExtrapolatedProfilesAndNoiseMetrics() {
        val dir = tempFolder.newFolder("gtr_dsp_parity")
        synthesizeGuitarWavFile(File(dir, "gtr_step_01_silence.wav"), 48000, 0.50, null)
        // Wound anchors (<= 58) with low B=0.00006; Plain anchors (>= 59) with distinct higher B=0.00024
        synthesizeGuitarWavFile(File(dir, "gtr_step_02_open_e2.wav"), 48000, 0.70, 40, weakFundamental = true, inharmonicityB = 0.00006)
        synthesizeGuitarWavFile(File(dir, "gtr_step_03_open_a2.wav"), 48000, 0.70, 45, weakFundamental = true, inharmonicityB = 0.00006)
        synthesizeGuitarWavFile(File(dir, "gtr_step_05_open_g3.wav"), 48000, 0.70, 55, weakFundamental = false, inharmonicityB = 0.00009)
        // Silent open D3 WAV on disk to prove calibrated=false when open signature extraction returns null!
        synthesizeGuitarWavFile(File(dir, "gtr_step_04_open_d3.wav"), 48000, 0.50, null)
        synthesizeGuitarWavFile(File(dir, "gtr_step_06_open_b3.wav"), 48000, 0.70, 59, weakFundamental = false, inharmonicityB = 0.00024)
        synthesizeGuitarWavFile(File(dir, "gtr_step_07_open_e4.wav"), 48000, 0.70, 64, weakFundamental = false, inharmonicityB = 0.00024)
        // Neighbor fretted steps for physics_extrapolated pairs 50, 55, 64
        synthesizeGuitarWavFile(File(dir, "gtr_step_09_fret_c3.wav"), 48000, 0.70, 48, weakFundamental = false, inharmonicityB = 0.00012)
        synthesizeGuitarWavFile(File(dir, "gtr_step_10_fret_e3.wav"), 48000, 0.70, 52, weakFundamental = false, inharmonicityB = 0.00015)
        synthesizeGuitarWavFile(File(dir, "gtr_step_13_fret_c4.wav"), 48000, 0.70, 60, weakFundamental = false, inharmonicityB = 0.00021)
        // Weak-h1 measured fretted A2 (E2 fret 5) with high B=0.00024 to test exact relative dispersion
        synthesizeGuitarWavFile(File(dir, "gtr_step_32_e2_fret5_a2.wav"), 48000, 0.75, 45, weakFundamental = true, inharmonicityB = 0.00024)
        // Measured fretted D3 paired with silent open D3 -> MUST stay calibrated=false
        synthesizeGuitarWavFile(File(dir, "gtr_step_33_a2_fret5_d3.wav"), 48000, 0.70, 50, weakFundamental = false, inharmonicityB = 0.00018)

        // Broadband chuck + high-band squeak noise clip for Step 21
        val noiseSamples = ShortArray((48000 * 0.70).toInt())
        var seed = 4242L
        for (i in noiseSamples.indices) {
            seed = (seed * 1103515245L + 12345L) and 0x7FFFFFFFL
            val w = (seed.toDouble() / 0x7FFFFFFFL) * 2.0 - 1.0
            val t = i.toDouble() / 48000.0
            val v = if (t < 0.35) {
                0.22 * w // broadband chuck (high SFM)
            } else {
                0.18 * sin(2.0 * PI * 3400.0 * t) // high-band squeak (low lowBandRatio)
            }
            noiseSamples[i] = (v * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
        }
        writePcm16MonoWav(File(dir, "gtr_step_21_noise_mute_slide.wav"), 48000, noiseSamples)

        val entries = listOf(
            Triple("gtr_step_01_silence", "silence", emptyList<Int>()),
            Triple("gtr_step_02_open_e2", "open_strings", listOf(40)),
            Triple("gtr_step_03_open_a2", "open_strings", listOf(45)),
            Triple("gtr_step_04_open_d3", "open_strings", listOf(50)),
            Triple("gtr_step_05_open_g3", "open_strings", listOf(55)),
            Triple("gtr_step_06_open_b3", "open_strings", listOf(59)),
            Triple("gtr_step_07_open_e4", "open_strings", listOf(64)),
            Triple("gtr_step_09_fret_c3", "fretboard_anchors", listOf(48)),
            Triple("gtr_step_10_fret_e3", "fretboard_anchors", listOf(52)),
            Triple("gtr_step_13_fret_c4", "fretboard_anchors", listOf(60)),
            Triple("gtr_step_21_noise_mute_slide", "dynamics_noise", emptyList()),
            Triple("gtr_step_32_e2_fret5_a2", "string_positions", listOf(45)),
            Triple("gtr_step_33_a2_fret5_d3", "string_positions", listOf(50))
        )
        val manifest = JSONArray()
        for ((id, cat, midis) in entries) {
            manifest.put(JSONObject().put("id", id).put("filename", "$id.wav").put("category", cat).put("expectedMidis", JSONArray(midis)))
        }

        val profile = AcousticCalibrator.calibrateGuitar(dir, JSONObject().put("samples", manifest))
        assertTrue(profile.getBoolean("calibrated"))

        // Check Pass 3 wound/plain boundary + high-fret B scaling
        val inharm = profile.getJSONObject("inharmonicity")
        val b55 = inharm.getDouble("55")
        val b58 = inharm.getDouble("58")
        val b59 = inharm.getDouble("59")
        val b64 = inharm.getDouble("64")
        val b76 = inharm.getDouble("76")
        assertEquals("MIDI 58 (wound) must stay on wound side (<=58), not blend with plain 59", b55, b58, 1e-6)
        assertTrue("Expected plain B3 (59) B ($b59) > wound G3 (55) B ($b55)", b59 > b55)
        assertTrue("Expected high-fret MIDI 76 B ($b76) scaled above MIDI 64 B ($b64)", b76 > b64)
        for (midi in 38..79) {
            val b = inharm.getDouble(midi.toString())
            assertTrue("Expected finite plausible guitar B for MIDI $midi, got $b", b.isFinite() && b in 0.0..0.001)
        }

        // Check stringProfiles:
        val sp = profile.getJSONObject("stringProfiles")
        // Pair 45: both open and fretted measured -> calibrated=true; weak-h1 fretted B > open B via exact relative dispersion
        val p45 = sp.getJSONObject("45")
        assertTrue("Expected Pair 45 calibrated=true", p45.getBoolean("calibrated"))
        val p45OpenB = p45.getJSONArray("positions").getJSONObject(0).getDouble("inharmonicityB")
        val p45FretB = p45.getJSONArray("positions").getJSONObject(1).getDouble("inharmonicityB")
        assertTrue("Expected weak-h1 fretted A2 B ($p45FretB) > open A2 B ($p45OpenB)", p45FretB > p45OpenB)
        // Pair 50: open WAV was silent -> physics_default -> MUST report calibrated=false
        val p50 = sp.getJSONObject("50")
        assertFalse("Pair 50 with silent open WAV must report calibrated=false", p50.getBoolean("calibrated"))
        assertEquals("physics_default", p50.getJSONArray("positions").getJSONObject(0).getString("source"))
        // Pairs 55 and 64: neighbor fret steps exist -> physics_extrapolated
        assertEquals("physics_extrapolated", sp.getJSONObject("55").getJSONArray("positions").getJSONObject(1).getString("source"))
        assertEquals("physics_extrapolated", sp.getJSONObject("64").getJSONArray("positions").getJSONObject(1).getString("source"))

        // Check Step 21 noise metrics
        val noiseRej = profile.getJSONObject("noiseRejection")
        val chuckSfm = noiseRej.getDouble("chuckFlatnessMeasured")
        val squeakLow = noiseRej.getDouble("squeakLowBandRatioMeasured")
        assertTrue("Expected elevated broadband chuck SFM > 0.35, got $chuckSfm", chuckSfm > 0.35)
        assertTrue("Expected low squeak low-band ratio < 0.20, got $squeakLow", squeakLow < 0.20)
    }

    @Test
    fun vocalCalibrationResolvesTonicSaTargetNotesSwaraIndex12TetJsonNullBreathGateAndDiskFallback() {
        // 1. Wrong-tonic tonicSaMidi vs recommendedSaMidi, targetNotes[0].swaraIndex, 12tet vs just,
        //    steady averaging vs expression exclusion, and JSONObject.NULL safety
        val dir = tempFolder.newFolder("vocal_swara_tonic_parity")
        synthesizeVocalWavFile(File(dir, "voc_step_01_silence.wav"), 48000, 0.45, null)
        // Voice range that recommends male Sa = 49 (C#3)
        synthesizeVocalWavFile(File(dir, "voc_step_02_range_rest.wav"), 48000, 0.55, 49.0)
        synthesizeVocalWavFile(File(dir, "voc_step_03_range_low.wav"), 48000, 0.55, 44.0)
        synthesizeVocalWavFile(File(dir, "voc_step_04_range_high.wav"), 48000, 0.55, 64.0)

        // Swara Ga (swaraIndex=4, offset=4) recorded at tonicSaMidi=50 (D3) in JUST intonation:
        // Exact Just 5:4 above MIDI 50 = 50 + 3.8631 semitones (NOT 50 + 4.0!)
        synthesizeVocalWavFile(File(dir, "voc_step_07_swara_ga.wav"), 48000, 0.55, 50.0 + 3.8631)
        // Swara Pa (swaraIndex=7, offset=7) recorded at tonicSaMidi=50 in 12-TET: exact MIDI 57.0
        synthesizeVocalWavFile(File(dir, "voc_step_09_swara_pa.wav"), 48000, 0.55, 57.0)
        // Steady Sa (+10c) and Taar Sa' (-10c) at tonicSaMidi=49 -> average near 0.0c
        synthesizeVocalWavFile(File(dir, "voc_step_05_swara_sa.wav"), 48000, 0.55, 49.10)
        synthesizeVocalWavFile(File(dir, "voc_step_12_swara_taar_sa.wav"), 48000, 0.55, 60.90)
        // Dynamics Sa (+35c sharp, category=expression) -> MUST NOT clobber steady swaraOffsets["0"]
        synthesizeVocalWavFile(File(dir, "voc_step_16_dyn_soft_loud.wav"), 48000, 0.55, 49.35)

        val samples = JSONArray()
            .put(JSONObject().put("id", "voc_step_01_silence").put("filename", "voc_step_01_silence.wav").put("category", "silence"))
            .put(JSONObject().put("id", "voc_step_02_range_rest").put("filename", "voc_step_02_range_rest.wav").put("category", "voice_range"))
            .put(JSONObject().put("id", "voc_step_03_range_low").put("filename", "voc_step_03_range_low.wav").put("category", "voice_range"))
            .put(JSONObject().put("id", "voc_step_04_range_high").put("filename", "voc_step_04_range_high.wav").put("category", "voice_range"))
            .put(
                JSONObject()
                    .put("id", "voc_step_07_swara_ga")
                    .put("filename", "voc_step_07_swara_ga.wav")
                    .put("category", "shuddha_swaras")
                    .put("tonicSaMidi", 50)
                    .put("tuningSystem", "just")
                    .put("expectedMidis", JSONArray(listOf(54)))
                    .put("targetNotes", JSONArray().put(JSONObject().put("midi", 54).put("swaraIndex", 4).put("swaraOffset", 4)))
            )
            .put(
                JSONObject()
                    .put("id", "voc_step_09_swara_pa")
                    .put("filename", "voc_step_09_swara_pa.wav")
                    .put("category", "shuddha_swaras")
                    .put("tonicSaMidi", 50)
                    .put("tuningSystem", "12tet")
                    .put("expectedMidis", JSONArray(listOf(57)))
                    .put("targetNotes", JSONArray().put(JSONObject().put("midi", 57).put("swaraIndex", 7).put("swaraOffset", 7)))
            )
            .put(
                JSONObject()
                    .put("id", "voc_step_05_swara_sa")
                    .put("filename", "voc_step_05_swara_sa.wav")
                    .put("category", "shuddha_swaras")
                    .put("tonicSaMidi", 49)
                    .put("tuningSystem", "just")
                    .put("expectedMidis", JSONArray(listOf(49)))
                    .put("targetNotes", JSONArray().put(JSONObject().put("midi", 49).put("swaraIndex", 0).put("swaraOffset", 0)))
            )
            .put(
                JSONObject()
                    .put("id", "voc_step_12_swara_taar_sa")
                    .put("filename", "voc_step_12_swara_taar_sa.wav")
                    .put("category", "shuddha_swaras")
                    .put("tonicSaMidi", 49)
                    .put("tuningSystem", "just")
                    .put("expectedMidis", JSONArray(listOf(61)))
                    .put("targetNotes", JSONArray().put(JSONObject().put("midi", 61).put("swaraIndex", 0).put("swaraOffset", 12)))
            )
            .put(
                JSONObject()
                    .put("id", "voc_step_16_dyn_soft_loud")
                    .put("filename", "voc_step_16_dyn_soft_loud.wav")
                    .put("category", "expression")
                    .put("tonicSaMidi", 49)
                    .put("expectedMidis", JSONArray(listOf(49)))
            )
            // JSON null trap entry must not crash or pollute swaraOffsets
            .put(
                JSONObject()
                    .put("id", JSONObject.NULL)
                    .put("filename", JSONObject.NULL)
                    .put("category", JSONObject.NULL)
                    .put("targetOffsetSemitones", JSONObject.NULL)
                    .put("swaraIndex", JSONObject.NULL)
            )

        val profile = AcousticCalibrator.calibrateVocal(dir, JSONObject().put("samples", samples))
        assertTrue(profile.getBoolean("calibrated"))
        assertEquals(49, profile.getJSONObject("voiceProfile").getInt("recommendedSaMidi"))
        val offsets = profile.getJSONObject("swaraOffsetsCents")
        assertTrue("Just Ga at tonicSaMidi=50 should be near 0c, got ${offsets.getDouble("4")}", abs(offsets.getDouble("4")) < 6.0)
        assertEquals("Wrong swara index 5 must remain 0.0", 0.0, offsets.getDouble("5"), 1e-6)
        assertTrue("12-TET Pa at tonicSaMidi=50 should be near 0c, got ${offsets.getDouble("7")}", abs(offsets.getDouble("7")) < 6.0)
        assertTrue("Averaged Sa (+10c) & Taar Sa' (-10c) must be near 0c without expression clobber, got ${offsets.getDouble("0")}", abs(offsets.getDouble("0")) < 8.0)

        // 2. Unvoiced broadband breath noise must be rejected by SFM breath gate
        val breathDir = tempFolder.newFolder("vocal_breath_unvoiced")
        synthesizeVocalWavFile(File(breathDir, "voc_step_01_silence.wav"), 48000, 0.40, null)
        val breathPcm = ShortArray((48000 * 0.55).toInt())
        var bSeed = 9999L
        for (i in breathPcm.indices) {
            bSeed = (bSeed * 1103515245L + 12345L) and 0x7FFFFFFFL
            val w = ((bSeed.toDouble() / 0x7FFFFFFFL) * 2.0 - 1.0) * 0.09
            breathPcm[i] = (w * 32767.0).toInt().coerceIn(-32768, 32767).toShort()
        }
        writePcm16MonoWav(File(breathDir, "voc_step_02_range_rest.wav"), 48000, breathPcm)
        val breathProfile = AcousticCalibrator.calibrateVocal(
            breathDir,
            JSONObject().put(
                "samples",
                JSONArray()
                    .put(JSONObject().put("id", "voc_step_01_silence").put("filename", "voc_step_01_silence.wav").put("category", "silence"))
                    .put(JSONObject().put("id", "voc_step_02_range_rest").put("filename", "voc_step_02_range_rest.wav").put("category", "voice_range"))
            )
        )
        assertFalse("Pure unvoiced broadband breath noise must not be voiced", breathProfile.getBoolean("calibrated"))
        assertEquals(0, breathProfile.getJSONObject("benchmarkSummary").getInt("voicedFrames"))

        // 3. Missing-manifest disk fallback must classify range_rest/low/high by filename
        val diskDir = tempFolder.newFolder("vocal_disk_fallback")
        synthesizeVocalWavFile(File(diskDir, "voc_step_01_silence.wav"), 48000, 0.40, null)
        synthesizeVocalWavFile(File(diskDir, "voc_step_02_range_rest.wav"), 48000, 0.50, 56.0)
        synthesizeVocalWavFile(File(diskDir, "voc_step_03_range_low.wav"), 48000, 0.50, 51.0)
        synthesizeVocalWavFile(File(diskDir, "voc_step_04_range_high.wav"), 48000, 0.50, 72.0)
        val diskProfile = AcousticCalibrator.calibrateVocal(diskDir, JSONObject().put("samples", JSONArray()))
        assertTrue(diskProfile.getBoolean("calibrated"))
        val diskVp = diskProfile.getJSONObject("voiceProfile")
        assertEquals("female", diskVp.getString("voiceType"))
        assertTrue("Expected female Sa in 53..61, got ${diskVp.getInt("recommendedSaMidi")}", diskVp.getInt("recommendedSaMidi") in 53..61)
    }
}
