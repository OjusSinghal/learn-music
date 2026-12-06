package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.time.Instant
import java.util.Base64
import java.util.UUID
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Persistent On-Device Storage Manager for Songs and Strictly Isolated Acoustic Datasets.
 * Mirrors server.py's directory layout inside Android internal filesDir:
 *   - songs_data/ JSON files (seeded from bundled APK assets/www/songs_data/)
 *   - audio_dataset/ (Piano 61-key samples, manifest.json, calibrated_profile.json)
 *   - audio_dataset/ukulele/ (Ukulele G-C-E-A samples, manifest.json, calibrated_profile.json)
 *   - audio_dataset/guitar/ (Steel-string Acoustic Guitar E-A-D-G-B-E samples, manifest.json, calibrated_profile.json)
 *   - audio_dataset/vocal/ (Hindustani Vocal samples, manifest.json, calibrated_profile.json)
 */
class AppDataStore(
    private val baseDir: File,
    private val assetReader: (String) -> InputStream? = { null },
    private val assetLister: (String) -> List<String> = { emptyList() }
) {
    val songsDir = File(baseDir, "songs_data")
    val pianoDatasetDir = File(baseDir, "audio_dataset")
    val pianoSamplesDir = File(pianoDatasetDir, "samples")
    val pianoManifestFile = File(pianoDatasetDir, "manifest.json")
    val pianoProfileFile = File(pianoDatasetDir, "calibrated_profile.json")

    val ukuleleDatasetDir = File(pianoDatasetDir, "ukulele")
    val ukuleleSamplesDir = File(ukuleleDatasetDir, "samples")
    val ukuleleManifestFile = File(ukuleleDatasetDir, "manifest.json")
    val ukuleleProfileFile = File(ukuleleDatasetDir, "calibrated_profile.json")

    val guitarDatasetDir = File(pianoDatasetDir, "guitar")
    val guitarSamplesDir = File(guitarDatasetDir, "samples")
    val guitarManifestFile = File(guitarDatasetDir, "manifest.json")
    val guitarProfileFile = File(guitarDatasetDir, "calibrated_profile.json")

    val vocalDatasetDir = File(pianoDatasetDir, "vocal")
    val vocalSamplesDir = File(vocalDatasetDir, "samples")
    val vocalManifestFile = File(vocalDatasetDir, "manifest.json")
    val vocalProfileFile = File(vocalDatasetDir, "calibrated_profile.json")

    val sessionRecordingsDir = File(baseDir, "session_recordings")
    val sessionIndexFile = File(sessionRecordingsDir, "index.json")

    private val lock = Any()

    init {
        songsDir.mkdirs()
        pianoSamplesDir.mkdirs()
        ukuleleSamplesDir.mkdirs()
        guitarSamplesDir.mkdirs()
        vocalSamplesDir.mkdirs()
        sessionRecordingsDir.mkdirs()
        seedBundledSongs()
    }

    private fun seedBundledSongs() {
        val bundled = assetLister("songs_data")
        for (name in bundled) {
            if (!name.endsWith(".json")) continue
            val safeName = File(name).name
            val target = File(songsDir, safeName)
            if (!target.exists()) {
                assetReader("songs_data/$safeName")?.use { input ->
                    target.writeBytes(input.readBytes())
                }
            }
        }
    }

    private fun normalizeInstrument(instrument: String?): String = when (instrument?.trim()?.lowercase()) {
        "ukulele" -> "ukulele"
        "guitar" -> "guitar"
        "vocal" -> "vocal"
        else -> "piano"
    }

    private fun datasetDir(instrument: String): File = when (normalizeInstrument(instrument)) {
        "ukulele" -> ukuleleDatasetDir
        "guitar" -> guitarDatasetDir
        "vocal" -> vocalDatasetDir
        else -> pianoDatasetDir
    }

    private fun samplesDir(instrument: String): File = when (normalizeInstrument(instrument)) {
        "ukulele" -> ukuleleSamplesDir
        "guitar" -> guitarSamplesDir
        "vocal" -> vocalSamplesDir
        else -> pianoSamplesDir
    }

    private fun manifestFile(instrument: String): File = when (normalizeInstrument(instrument)) {
        "ukulele" -> ukuleleManifestFile
        "guitar" -> guitarManifestFile
        "vocal" -> vocalManifestFile
        else -> pianoManifestFile
    }

    private fun profileFile(instrument: String): File = when (normalizeInstrument(instrument)) {
        "ukulele" -> ukuleleProfileFile
        "guitar" -> guitarProfileFile
        "vocal" -> vocalProfileFile
        else -> pianoProfileFile
    }

    fun listSongs(): JSONArray = synchronized(lock) {
        val arr = JSONArray()
        val files = songsDir.listFiles { f -> f.isFile && f.name.endsWith(".json") }
            ?.sortedBy { it.name }
            .orEmpty()
        for (file in files) {
            try {
                arr.put(JSONObject(file.readText(Charsets.UTF_8)))
            } catch (_: Exception) {
                // Skip corrupt song file
            }
        }
        arr
    }

    fun saveSong(songJson: JSONObject): String = synchronized(lock) {
        val rawId = songJson.optString("id", "").trim()
        val songId = if (rawId.isNotEmpty()) {
            sanitizeFileStem(rawId)
        } else {
            "song_${UUID.randomUUID().toString().replace("-", "").take(8)}"
        }
        songJson.put("id", songId)
        val outFile = File(songsDir, "$songId.json")
        outFile.writeText(songJson.toString(2), Charsets.UTF_8)
        songId
    }

    fun getDatasetSummary(instrument: String): JSONObject = synchronized(lock) {
        val inst = normalizeInstrument(instrument)
        val mFile = manifestFile(inst)
        val sDir = samplesDir(inst)
        val manifest = readManifestOrEmpty(mFile, inst)
        val wavCount = sDir.listFiles { f -> f.isFile && f.name.endsWith(".wav") }?.size ?: 0
        val totalSamples = manifest.optJSONArray("samples")?.length() ?: 0

        val res = JSONObject()
            .put("total_samples", totalSamples)
            .put("wav_file_count", wavCount)
            .put("manifest", manifest)
            .put("dataset_dir", datasetDir(inst).absolutePath)
        if (inst != "piano") {
            res.put("instrument", inst)
        }
        res
    }

    fun saveDatasetSample(instrument: String, metadata: JSONObject, audioBase64: String): JSONObject =
        synchronized(lock) {
            val inst = normalizeInstrument(instrument)
            val sDir = samplesDir(inst).apply { mkdirs() }
            val mFile = manifestFile(inst)

            val defaultPrefix = when (inst) {
                "ukulele" -> "uku_"
                "guitar" -> "gtr_"
                "vocal" -> "voc_"
                else -> ""
            }
            val stepId = metadata.optString("id", "").ifEmpty {
                "${defaultPrefix}sample_${System.currentTimeMillis() / 1000}"
            }
            val rawFilename = metadata.optString("filename", "$stepId.wav")
            var filename = File(rawFilename).name
            if (!filename.endsWith(".wav")) filename += ".wav"

            val wavFile = File(sDir, filename)
            if (audioBase64.isNotEmpty()) {
                val cleaned = audioBase64.substringAfter("base64,", audioBase64)
                    .replace("\n", "")
                    .replace("\r", "")
                    .trim()
                val wavBytes = Base64.getDecoder().decode(cleaned)
                wavFile.writeBytes(wavBytes)
                metadata.put("file_size_bytes", wavBytes.size)
            }

            val nowIso = Instant.now().toString()
            val audioUrl = when (inst) {
                "ukulele" -> "/audio_dataset/ukulele/samples/$filename"
                "guitar" -> "/audio_dataset/guitar/samples/$filename"
                "vocal" -> "/audio_dataset/vocal/samples/$filename"
                else -> "/audio_dataset/samples/$filename"
            }
            metadata.put("id", stepId)
            metadata.put("filename", filename)
            metadata.put("saved_at", nowIso)
            metadata.put("audio_url", audioUrl)
            if (inst != "piano") metadata.put("instrument", inst)

            val manifest = readManifestOrEmpty(mFile, inst)
            val samples = manifest.optJSONArray("samples") ?: JSONArray()
            var replaced = false
            for (i in 0 until samples.length()) {
                val existing = samples.optJSONObject(i)
                if (existing != null && existing.optString("id") == stepId) {
                    samples.put(i, metadata)
                    replaced = true
                    break
                }
            }
            if (!replaced) {
                samples.put(metadata)
            }
            manifest.put("samples", samples)
            manifest.put("updated_at", nowIso)
            if (inst != "piano") manifest.put("instrument", inst)
            mFile.writeText(manifest.toString(2), Charsets.UTF_8)

            val resp = JSONObject()
                .put("success", true)
                .put("filename", filename)
                .put("total_samples", samples.length())
                .put("sample", metadata)
            if (inst != "piano") resp.put("instrument", inst)
            resp
        }

    fun getSampleWavFile(instrument: String, filename: String): File? {
        val safeName = File(filename).name
        if (safeName.isEmpty() || safeName.contains("..")) return null
        val file = File(samplesDir(instrument), safeName)
        return if (file.exists() && file.isFile) file else null
    }

    fun buildDatasetZipBytes(instrument: String): ByteArray = synchronized(lock) {
        val mFile = manifestFile(instrument)
        val sDir = samplesDir(instrument)
        val baos = ByteArrayOutputStream()
        ZipOutputStream(baos).use { zos ->
            if (mFile.exists()) {
                zos.putNextEntry(ZipEntry("manifest.json"))
                zos.write(mFile.readBytes())
                zos.closeEntry()
            }
            val wavs = sDir.listFiles { f -> f.isFile && f.name.endsWith(".wav") }
                ?.sortedBy { it.name }
                .orEmpty()
            for (wav in wavs) {
                zos.putNextEntry(ZipEntry("samples/${wav.name}"))
                zos.write(wav.readBytes())
                zos.closeEntry()
            }
        }
        baos.toByteArray()
    }

    fun recalibrate(instrument: String): JSONObject = synchronized(lock) {
        val inst = normalizeInstrument(instrument)
        val sDir = samplesDir(inst)
        val mFile = manifestFile(inst)
        val manifest = readManifestOrEmpty(mFile, inst)
        val profile = when (inst) {
            "ukulele" -> AcousticCalibrator.calibrateUkulele(sDir, manifest)
            "guitar" -> AcousticCalibrator.calibrateGuitar(sDir, manifest)
            "vocal" -> AcousticCalibrator.calibrateVocal(sDir, manifest)
            else -> AcousticCalibrator.calibratePiano(sDir, manifest)
        }
        profileFile(inst).writeText(profile.toString(2), Charsets.UTF_8)
        val resp = JSONObject()
            .put("success", true)
            .put("profile", profile)
        if (inst != "piano") resp.put("instrument", inst)
        resp
    }

    fun getCustomCalibratedProfile(instrument: String): JSONObject? = synchronized(lock) {
        val pFile = profileFile(instrument)
        if (!pFile.exists() || !pFile.isFile) return@synchronized null
        try {
            JSONObject(pFile.readText(Charsets.UTF_8))
        } catch (_: Exception) {
            null
        }
    }

    fun resetDataset(instrument: String): JSONObject = synchronized(lock) {
        val inst = normalizeInstrument(instrument)
        val sDir = samplesDir(inst).apply { mkdirs() }
        sDir.listFiles()?.forEach { f ->
            if (f.isFile) f.delete()
        }
        val pFile = profileFile(inst)
        if (pFile.exists()) pFile.delete()

        val emptyManifest = JSONObject()
            .put("samples", JSONArray())
            .put("updated_at", Instant.now().toString())
        if (inst != "piano") emptyManifest.put("instrument", inst)
        manifestFile(inst).writeText(emptyManifest.toString(2), Charsets.UTF_8)

        val message = when (inst) {
            "ukulele" -> "Ukulele dataset reset successfully."
            "guitar" -> "Guitar dataset reset successfully."
            "vocal" -> "Vocal dataset reset successfully."
            else -> "Dataset reset successfully."
        }
        val resp = JSONObject()
            .put("success", true)
            .put("message", message)
        if (inst != "piano") resp.put("instrument", inst)
        resp
    }

    private fun readManifestOrEmpty(file: File, instrument: String): JSONObject {
        if (file.exists() && file.isFile) {
            try {
                return JSONObject(file.readText(Charsets.UTF_8))
            } catch (_: Exception) {
                // Fall through to empty manifest
            }
        }
        val obj = JSONObject().put("samples", JSONArray())
        if (instrument != "piano") obj.put("instrument", instrument)
        return obj
    }

    private fun sanitizeFileStem(raw: String): String {
        val cleaned = raw.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        return cleaned.trimStart('.').ifEmpty { "song_${System.currentTimeMillis()}" }
    }

    private fun normalizeSessionInstrument(raw: String?): String = normalizeInstrument(raw)

    private fun sanitizeSessionId(raw: String?): String {
        val cleaned = (raw ?: "session").trim()
            .replace(Regex("[^a-zA-Z0-9_-]+"), "_")
            .trim('_')
            .take(96)
        return cleaned.ifEmpty { "session" }
    }

    fun saveSessionRecordingAudio(instrument: String?, rawSessionId: String?, wavBytes: ByteArray): JSONObject =
        synchronized(lock) {
            if (wavBytes.size < 44 || String(wavBytes, 0, 4, Charsets.US_ASCII) != "RIFF") {
                throw IllegalArgumentException("Invalid or empty WAV payload")
            }
            val inst = normalizeSessionInstrument(instrument)
            val sid = sanitizeSessionId(rawSessionId)
            val instDir = File(sessionRecordingsDir, inst).apply { mkdirs() }
            val filename = "$sid.wav"
            val outFile = File(instDir, filename)
            val tmpFile = File(instDir, "$filename.tmp")
            tmpFile.writeBytes(wavBytes)
            if (!tmpFile.renameTo(outFile)) {
                outFile.writeBytes(wavBytes)
                tmpFile.delete()
            }
            JSONObject()
                .put("success", true)
                .put("instrument", inst)
                .put("sessionId", sid)
                .put("filename", filename)
                .put("audio_url", "/session_recordings/$inst/$filename")
                .put("file_size_bytes", wavBytes.size)
        }

    fun saveSessionRecordingMeta(telemetry: JSONObject): JSONObject = synchronized(lock) {
        val inst = normalizeSessionInstrument(telemetry.optString("instrument", "piano"))
        val rawId = telemetry.optString("sessionId")
            .ifEmpty { telemetry.optString("partId") }
            .ifEmpty { telemetry.optString("songId") }
            .ifEmpty { "session" }
        val sid = sanitizeSessionId(rawId)
        val savedAt = Instant.now().toString()

        telemetry.put("instrument", inst)
        telemetry.put("sessionId", sid)
        telemetry.put("savedAt", savedAt)
        val audioInfo = telemetry.optJSONObject("audio") ?: JSONObject().also { telemetry.put("audio", it) }
        if (!audioInfo.has("filename")) audioInfo.put("filename", "$sid.wav")
        if (!audioInfo.has("audioUrl")) audioInfo.put("audioUrl", "/session_recordings/$inst/$sid.wav")

        val instDir = File(sessionRecordingsDir, inst).apply { mkdirs() }
        File(instDir, "$sid.json").writeText(telemetry.toString(2), Charsets.UTF_8)

        val acc = telemetry.optJSONObject("accuracyBreakdown") ?: JSONObject()
        val pb = telemetry.optJSONObject("playback") ?: JSONObject()
        val entry = JSONObject()
            .put("key", "$inst:$sid")
            .put("instrument", inst)
            .put("sessionType", telemetry.optString("sessionType", "song"))
            .put("sessionId", sid)
            .put("partId", telemetry.opt("partId") ?: JSONObject.NULL)
            .put("songId", telemetry.opt("songId") ?: JSONObject.NULL)
            .put("pieceTitle", telemetry.optString("pieceTitle", sid))
            .put("lessonTitle", telemetry.opt("lessonTitle") ?: JSONObject.NULL)
            .put("level", telemetry.opt("level") ?: JSONObject.NULL)
            .put("partNumber", telemetry.opt("partNumber") ?: JSONObject.NULL)
            .put("mode", pb.optString("mode", "flow"))
            .put("bpm", pb.opt("bpm") ?: JSONObject.NULL)
            .put("tempoMultiplier", pb.optDouble("tempoMultiplier", 1.0))
            .put("accuracy", acc.optDouble("accuracy", 0.0))
            .put("perfectCount", acc.optInt("perfectCount", 0))
            .put("goodCount", acc.optInt("goodCount", 0))
            .put("missedCount", acc.optInt("missedCount", 0))
            .put("wrongCount", acc.optInt("wrongCount", 0))
            .put("totalActiveNotes", acc.optInt("totalActiveNotes", 0))
            .put("durationSec", audioInfo.optDouble("durationSec", 0.0))
            .put("fileSizeBytes", audioInfo.optLong("fileSizeBytes", 0L))
            .put("audioUrl", "/session_recordings/$inst/$sid.wav")
            .put("telemetryUrl", "/api/sessions/recordings/$inst/$sid.json")
            .put("completedAt", telemetry.optString("completedAt", savedAt))
            .put("savedAt", savedAt)

        val existingIndex = readSessionIndex()
        val existingArr = existingIndex.optJSONArray("recordings") ?: JSONArray()
        val entries = mutableListOf<JSONObject>()
        for (i in 0 until existingArr.length()) {
            val obj = existingArr.optJSONObject(i) ?: continue
            if (obj.optString("key") != "$inst:$sid") entries.add(obj)
        }
        entries.add(entry)
        entries.sortByDescending { it.optString("completedAt", it.optString("savedAt", "")) }
        val newArr = JSONArray()
        entries.forEach { newArr.put(it) }
        val updatedIndex = JSONObject()
            .put("recordings", newArr)
            .put("updated_at", savedAt)
        sessionIndexFile.writeText(updatedIndex.toString(2), Charsets.UTF_8)

        JSONObject()
            .put("success", true)
            .put("entry", entry)
            .put("telemetry_url", entry.optString("telemetryUrl"))
            .put("total_recordings", entries.size)
    }

    fun listSessionRecordings(instrumentFilter: String? = null): JSONObject = synchronized(lock) {
        val index = readSessionIndex()
        val arr = index.optJSONArray("recordings") ?: JSONArray()
        val filtered = JSONArray()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            if (instrumentFilter.isNullOrEmpty() || obj.optString("instrument") == instrumentFilter) {
                filtered.put(obj)
            }
        }
        JSONObject()
            .put("recordings", filtered)
            .put("total_recordings", filtered.length())
            .put("updated_at", index.opt("updated_at") ?: JSONObject.NULL)
            .put("recordings_dir", sessionRecordingsDir.absolutePath)
    }

    fun getSessionRecordingMeta(instrument: String, rawSessionId: String): JSONObject? = synchronized(lock) {
        val inst = normalizeSessionInstrument(instrument)
        val sid = sanitizeSessionId(rawSessionId)
        val file = File(File(sessionRecordingsDir, inst), "$sid.json")
        if (!file.exists() || !file.isFile) return@synchronized null
        try {
            JSONObject(file.readText(Charsets.UTF_8))
        } catch (_: Exception) {
            null
        }
    }

    fun getSessionRecordingWavFile(instrument: String, filename: String): File? {
        val inst = normalizeSessionInstrument(instrument)
        val safeName = File(filename).name
        if (safeName.isEmpty() || safeName.contains("..")) return null
        val file = File(File(sessionRecordingsDir, inst), safeName)
        return if (file.exists() && file.isFile) file else null
    }

    private fun readSessionIndex(): JSONObject {
        if (sessionIndexFile.exists() && sessionIndexFile.isFile) {
            try {
                return JSONObject(sessionIndexFile.readText(Charsets.UTF_8))
            } catch (_: Exception) {
            }
        }
        return JSONObject().put("recordings", JSONArray()).put("updated_at", JSONObject.NULL)
    }
}
