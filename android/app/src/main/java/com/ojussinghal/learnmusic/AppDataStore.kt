package com.ojussinghal.learnmusic

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.InputStream
import java.io.SyncFailedException
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Base64
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.math.round

/**
 * Persistent On-Device Storage Manager for Songs and Strictly Isolated Acoustic Datasets.
 * Mirrors server.py's directory layout inside Android internal filesDir:
 *   - songs_data/ JSON files (seeded from bundled APK assets/www/songs_data/)
 *   - audio_dataset/ (Piano 61-key samples, manifest.json, calibrated_profile.json)
 *   - audio_dataset/ukulele/ (Ukulele G-C-E-A samples, manifest.json, calibrated_profile.json)
 *   - audio_dataset/guitar/ (Steel-string Acoustic Guitar E-A-D-G-B-E samples, manifest.json, calibrated_profile.json)
 *   - audio_dataset/vocal/ (Hindustani Vocal samples, manifest.json, calibrated_profile.json)
 *   - session_recordings/ (Automatic last-session practice WAV + telemetry JSON, LRU-capped)
 *   - backing_cache/ (On-demand Level 5-9 & local BYO audio packs, strictly isolated from datasets)
 *   - learning_feedback/ (Per-session user ratings & written feedback log, strictly isolated)
 */
class AppDataStore(
    private val baseDir: File,
    private val assetReader: (String) -> InputStream? = { null },
    private val assetLister: (String) -> List<String> = { emptyList() },
    private val staticAssetSizeReader: ((String) -> Long?)? = null,
    private val maxSessionRecordingsBytes: Long = DEFAULT_MAX_SESSION_RECORDINGS_BYTES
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

    // Dedicated on-demand & BYO audio backing cache (strictly isolated from Piano/Ukulele/Guitar/Vocal datasets)
    val backingCacheDir = File(baseDir, "backing_cache")

    // Dedicated per-session learning feedback store (strictly isolated from acoustic datasets & backing_cache)
    val feedbackDir = File(baseDir, "learning_feedback")
    val feedbackLogFile = File(feedbackDir, "feedback_log.json")

    // Scratch directory for streaming dataset ZIP responses (swept on init)
    private val tempExportsDir = File(baseDir, ".tmp_exports")

    private val lock = Any()
    private val bundledAssetSizeCache = ConcurrentHashMap<String, Long>()
    private val calibrationLocks = ConcurrentHashMap<String, Any>()
    private val datasetMutationGenerations = ConcurrentHashMap<String, AtomicLong>()

    init {
        songsDir.mkdirs()
        pianoSamplesDir.mkdirs()
        ukuleleSamplesDir.mkdirs()
        guitarSamplesDir.mkdirs()
        vocalSamplesDir.mkdirs()
        sessionRecordingsDir.mkdirs()
        backingCacheDir.mkdirs()
        feedbackDir.mkdirs()
        sweepStaleTempFiles()
        seedBundledSongs()
    }

    private fun sweepStaleTempFiles() {
        val managedDirs = listOf(
            songsDir,
            pianoDatasetDir,
            sessionRecordingsDir,
            backingCacheDir,
            feedbackDir
        )
        for (dir in managedDirs) {
            sweepTmpFilesRecursive(dir)
        }
        if (tempExportsDir.exists() && tempExportsDir.isDirectory) {
            tempExportsDir.listFiles()?.forEach { f ->
                if (f.isFile) {
                    try {
                        f.delete()
                    } catch (_: Exception) {
                    }
                }
            }
        }
    }

    private fun sweepTmpFilesRecursive(dir: File) {
        val children = dir.listFiles() ?: return
        for (child in children) {
            if (child.isDirectory) {
                sweepTmpFilesRecursive(child)
            } else if (child.isFile && child.name.endsWith(".tmp")) {
                try {
                    child.delete()
                } catch (_: Exception) {
                }
            }
        }
    }

    fun openBundledAsset(relPath: String): InputStream? = assetReader(relPath)

    fun listBundledAssets(relDir: String): List<String> = safeListBundledAssets(relDir)

    private fun safeListBundledAssets(relDir: String): List<String> = try {
        assetLister(relDir)
    } catch (_: Exception) {
        emptyList()
    }

    private fun calibrationLockFor(instrument: String): Any =
        calibrationLocks.computeIfAbsent(instrument) { Any() }

    private fun mutationGenerationFor(instrument: String): AtomicLong =
        datasetMutationGenerations.computeIfAbsent(instrument) { AtomicLong(0L) }

    private fun seedBundledSongs() {
        val bundled = safeListBundledAssets("songs_data")
        for (name in bundled) {
            if (!name.endsWith(".json")) continue
            val safeName = File(name).name
            if (safeName.isEmpty() || safeName == "." || safeName == "..") continue
            val target = File(songsDir, safeName)
            if (!target.exists()) {
                assetReader("songs_data/$safeName")?.use { input ->
                    atomicWriteBytes(target, input.readBytes())
                }
            }
        }
    }

    private fun normalizeInstrument(instrument: String?): String = when (instrument?.trim()?.lowercase(Locale.ROOT)) {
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
        val rawId = optNullableString(songJson, "id")?.trim().orEmpty()
        val songId = if (rawId.isNotEmpty()) {
            sanitizeFileStem(rawId)
        } else {
            "song_${UUID.randomUUID().toString().replace("-", "").take(8)}"
        }
        songJson.put("id", songId)
        val outFile = File(songsDir, "$songId.json")
        atomicWriteText(outFile, songJson.toString(2))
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

    private fun sanitizeSampleFilename(rawFilename: String?, fallbackStem: String, defaultPrefix: String): String {
        val fbBase = fallbackStem.trim().substringAfterLast('/').substringAfterLast('\\')
        val fbCleaned = fbBase.replace(Regex("[^a-zA-Z0-9._-]+"), "_")
        val fbNoExt = if (fbCleaned.lowercase(Locale.ROOT).endsWith(".wav")) fbCleaned.dropLast(4) else fbCleaned
        val safeFallback = fbNoExt.trimStart('.').take(MAX_FILE_STEM_CHARS)
            .takeIf { it.isNotEmpty() && it != "." && it != ".." }
            ?: "${defaultPrefix}sample_${System.currentTimeMillis() / 1000}"

        val candidate = rawFilename?.trim().orEmpty()
        val base = candidate.substringAfterLast('/').substringAfterLast('\\')
        val cleaned = base.replace(Regex("[^a-zA-Z0-9._-]+"), "_")
        val withoutExt = if (cleaned.lowercase(Locale.ROOT).endsWith(".wav")) {
            cleaned.dropLast(4)
        } else {
            cleaned
        }
        val safeStem = withoutExt.trimStart('.').take(MAX_FILE_STEM_CHARS)
        val finalStem = if (safeStem.isEmpty() || safeStem == "." || safeStem == "..") {
            safeFallback
        } else {
            safeStem
        }
        return "$finalStem.wav"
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
            val stepId = optNullableString(metadata, "id")?.trim()?.takeIf { it.isNotEmpty() }
                ?: "${defaultPrefix}sample_${System.currentTimeMillis() / 1000}"
            val rawFilename = optNullableString(metadata, "filename")
            val filename = sanitizeSampleFilename(rawFilename, stepId, defaultPrefix)

            val sDirCanon = sDir.canonicalPath
            val wavFile = File(sDir, filename)
            val wavCanon = wavFile.canonicalPath
            if (wavCanon == sDirCanon || !wavCanon.startsWith(sDirCanon + File.separator)) {
                throw IllegalArgumentException("Invalid sample filename: $filename")
            }

            if (audioBase64.isNotEmpty()) {
                val cleaned = audioBase64.substringAfter("base64,", audioBase64)
                    .replace(Regex("\\s+"), "")
                val wavBytes = Base64.getDecoder().decode(cleaned)
                atomicWriteBytes(wavFile, wavBytes)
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

            val manifest = readManifestOrEmpty(mFile, inst, backupCorrupt = true)
            val samples = manifest.optJSONArray("samples") ?: JSONArray()
            var replaced = false
            var prevFilenameToDelete: String? = null
            for (i in 0 until samples.length()) {
                val existing = samples.optJSONObject(i)
                if (existing != null && optNullableString(existing, "id") == stepId) {
                    val prevFilename = optNullableString(existing, "filename")
                    if (prevFilename != null && prevFilename != filename) {
                        prevFilenameToDelete = prevFilename
                    }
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
            atomicWriteText(mFile, manifest.toString(2))
            mutationGenerationFor(inst).incrementAndGet()

            // Remove stale previous WAV if step was re-recorded under a different filename
            if (prevFilenameToDelete != null) {
                var stillReferenced = false
                for (i in 0 until samples.length()) {
                    val item = samples.optJSONObject(i) ?: continue
                    if (optNullableString(item, "filename") == prevFilenameToDelete) {
                        stillReferenced = true
                        break
                    }
                }
                if (!stillReferenced) {
                    try {
                        getSampleWavFile(inst, prevFilenameToDelete)?.delete()
                    } catch (_: Exception) {
                    }
                }
            }

            val resp = JSONObject()
                .put("success", true)
                .put("filename", filename)
                .put("total_samples", samples.length())
                .put("sample", metadata)
            if (inst != "piano") resp.put("instrument", inst)
            resp
        }

    fun getSampleWavFile(instrument: String, filename: String): File? {
        if (filename.isEmpty() || filename == "." || filename == ".." ||
            filename.contains('/') || filename.contains('\\') || filename.contains('\u0000')
        ) {
            return null
        }
        val dir = samplesDir(instrument)
        val dirCanon = try {
            dir.canonicalPath
        } catch (_: Exception) {
            return null
        }
        val file = File(dir, filename)
        val fileCanon = try {
            file.canonicalPath
        } catch (_: Exception) {
            return null
        }
        if (fileCanon == dirCanon || !fileCanon.startsWith(dirCanon + File.separator)) return null
        return if (file.exists() && file.isFile) file else null
    }

    private data class DatasetZipSnapshot(
        val manifestBytes: ByteArray?,
        val wavFiles: List<File>
    )

    private fun snapshotDatasetForZip(instrument: String): DatasetZipSnapshot = synchronized(lock) {
        val inst = normalizeInstrument(instrument)
        val mFile = manifestFile(inst)
        val sDir = samplesDir(inst)
        val manifestBytes = if (mFile.exists() && mFile.isFile) {
            try {
                mFile.readBytes()
            } catch (_: Exception) {
                null
            }
        } else {
            null
        }
        val wavs = sDir.listFiles { f -> f.isFile && f.name.endsWith(".wav") }
            ?.sortedBy { it.name }
            .orEmpty()
        DatasetZipSnapshot(manifestBytes, wavs)
    }

    private fun writeSnapshotToZipStream(snapshot: DatasetZipSnapshot, zos: ZipOutputStream) {
        if (snapshot.manifestBytes != null) {
            zos.putNextEntry(ZipEntry("manifest.json"))
            zos.write(snapshot.manifestBytes)
            zos.closeEntry()
        }
        val buf = ByteArray(ZIP_STREAM_BUFFER_BYTES)
        for (wav in snapshot.wavFiles) {
            val fis = try {
                FileInputStream(wav)
            } catch (_: FileNotFoundException) {
                continue
            }
            fis.use { input ->
                zos.putNextEntry(ZipEntry("samples/${wav.name}"))
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) break
                    zos.write(buf, 0, read)
                }
                zos.closeEntry()
            }
        }
    }

    internal fun createTempZipFile(instrument: String): File {
        tempExportsDir.mkdirs()
        val inst = normalizeInstrument(instrument)
        return File(tempExportsDir, "${inst}_${Thread.currentThread().id}_${System.nanoTime()}.zip")
    }

    /**
     * Snapshots manifest + WAV file list under [lock], releases [lock], and streams WAVs
     * with a 64 KB buffer directly into [outFile] via an atomic temp file. Returns written bytes.
     */
    fun writeDatasetZipToFile(instrument: String, outFile: File): Long {
        val snapshot = snapshotDatasetForZip(instrument)
        outFile.parentFile?.mkdirs()
        val tmp = File(outFile.parentFile, "${outFile.name}.${Thread.currentThread().id}.${System.nanoTime()}.tmp")
        try {
            FileOutputStream(tmp).use { fos ->
                BufferedOutputStream(fos, ZIP_STREAM_BUFFER_BYTES).use { bos ->
                    ZipOutputStream(bos).use { zos ->
                        writeSnapshotToZipStream(snapshot, zos)
                        zos.finish()
                    }
                    bos.flush()
                }
                try {
                    fos.fd.sync()
                } catch (_: SyncFailedException) {
                    // Virtual filesystem without fsync support
                }
            }
            moveAtomically(tmp, outFile)
            return outFile.length()
        } catch (e: Exception) {
            try {
                if (tmp.exists()) tmp.delete()
            } catch (_: Exception) {
            }
            throw e
        }
    }

    fun buildDatasetZipBytes(instrument: String): ByteArray {
        val snapshot = snapshotDatasetForZip(instrument)
        val baos = ByteArrayOutputStream()
        ZipOutputStream(baos).use { zos ->
            writeSnapshotToZipStream(snapshot, zos)
        }
        return baos.toByteArray()
    }

    fun recalibrate(instrument: String): JSONObject {
        val inst = normalizeInstrument(instrument)
        return synchronized(calibrationLockFor(inst)) {
            val sDir: File
            val manifest: JSONObject
            val genBefore: Long
            synchronized(lock) {
                sDir = samplesDir(inst)
                manifest = readManifestOrEmpty(manifestFile(inst), inst)
                genBefore = mutationGenerationFor(inst).get()
            }

            // Heavy FFT/DSP calibration runs outside the global dataStore lock so unrelated API
            // routes (songs, feedback, backing packs, other instruments) stay responsive.
            val profile = when (inst) {
                "ukulele" -> AcousticCalibrator.calibrateUkulele(sDir, manifest)
                "guitar" -> AcousticCalibrator.calibrateGuitar(sDir, manifest)
                "vocal" -> AcousticCalibrator.calibrateVocal(sDir, manifest)
                else -> AcousticCalibrator.calibratePiano(sDir, manifest)
            }

            val isCalibrated = profile.optBoolean("calibrated", true)
            synchronized(lock) {
                if (mutationGenerationFor(inst).get() != genBefore) {
                    throw IllegalStateException("Dataset was modified during calibration")
                }
                atomicWriteText(profileFile(inst), profile.toString(2))
            }

            val resp = JSONObject()
                .put("success", true)
                .put("calibrated", isCalibrated)
                .put("profile", profile)
            optNullableString(profile, "warning")?.takeIf { it.isNotBlank() }?.let {
                resp.put("warning", it)
            }
            if (inst != "piano") resp.put("instrument", inst)
            resp
        }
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
        mutationGenerationFor(inst).incrementAndGet()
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
        atomicWriteText(manifestFile(inst), emptyManifest.toString(2))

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

    private fun readManifestOrEmpty(file: File, instrument: String, backupCorrupt: Boolean = false): JSONObject {
        if (file.exists() && file.isFile) {
            try {
                return JSONObject(file.readText(Charsets.UTF_8))
            } catch (_: Exception) {
                if (backupCorrupt) {
                    backupCorruptFile(file)
                }
            }
        }
        val obj = JSONObject().put("samples", JSONArray())
        if (instrument != "piano") obj.put("instrument", instrument)
        return obj
    }

    private fun sanitizeFileStem(raw: String): String {
        val base = raw.substringAfterLast('/').substringAfterLast('\\')
        val cleaned = base.replace(Regex("[^a-zA-Z0-9._-]+"), "_").trimStart('.').take(MAX_FILE_STEM_CHARS)
        return if (cleaned.isEmpty() || cleaned == "." || cleaned == "..") {
            "song_${System.currentTimeMillis()}"
        } else {
            cleaned
        }
    }

    private fun normalizeSessionInstrument(raw: String?): String = normalizeInstrument(raw)

    private fun sanitizeSessionId(raw: String?): String {
        val cleaned = (raw ?: "session").trim()
            .replace(Regex("[^a-zA-Z0-9_-]+"), "_")
            .trim('_')
            .take(96)
        return cleaned.ifEmpty { "session" }
    }

    private fun optFiniteDoubleOrDefault(obj: JSONObject, key: String, default: Double): Double {
        if (!obj.has(key) || obj.isNull(key)) return default
        val v = obj.optDouble(key, default)
        return if (v.isFinite()) v else default
    }

    private fun sessionSortKey(entry: JSONObject): String =
        optNullableString(entry, "completedAt")?.takeIf { it.isNotEmpty() }
            ?: optNullableString(entry, "savedAt")
            ?: ""

    private fun sessionEntryKey(entry: JSONObject): String {
        val explicit = optNullableString(entry, "key")?.takeIf { it.isNotEmpty() }
        if (explicit != null) return explicit
        val inst = normalizeSessionInstrument(optNullableString(entry, "instrument"))
        val sid = sanitizeSessionId(optNullableString(entry, "sessionId"))
        return "$inst:$sid"
    }

    /**
     * Enforces [maxSessionRecordingsBytes] LRU cap under [sessionRecordingsDir] while holding [lock].
     * Never deletes the session currently being written ([protectedInst]:[protectedSid]).
     * Prunes stale orphaned .wav/.json files first, then evicts oldest indexed recordings and updates index.json.
     */
    private fun evictSessionRecordingsIfOverBudget(protectedInst: String, protectedSid: String) {
        if (maxSessionRecordingsBytes <= 0L) return
        val protectedKey = "$protectedInst:$protectedSid"

        val mediaFiles = mutableListOf<Triple<String, String, File>>() // (instName, stem, file)
        var totalBytes = if (sessionIndexFile.exists() && sessionIndexFile.isFile) sessionIndexFile.length() else 0L
        val subDirs = sessionRecordingsDir.listFiles { f -> f.isDirectory }.orEmpty()
        for (dir in subDirs) {
            val instName = dir.name
            val files = dir.listFiles { f ->
                f.isFile && (f.name.endsWith(".wav") || f.name.endsWith(".json"))
            }.orEmpty()
            for (f in files) {
                totalBytes += f.length()
                val stem = when {
                    f.name.endsWith(".wav") -> f.name.dropLast(4)
                    f.name.endsWith(".json") -> f.name.dropLast(5)
                    else -> f.name
                }
                mediaFiles.add(Triple(instName, stem, f))
            }
        }

        if (totalBytes <= maxSessionRecordingsBytes) return

        val existingIndex = readSessionIndex()
        val existingArr = existingIndex.optJSONArray("recordings") ?: JSONArray()
        val entries = mutableListOf<JSONObject>()
        val indexedKeys = HashSet<String>()
        for (i in 0 until existingArr.length()) {
            val obj = existingArr.optJSONObject(i) ?: continue
            entries.add(obj)
            indexedKeys.add(sessionEntryKey(obj))
        }

        // Phase 1: Prune stale orphaned files not tracked by index.json (oldest modified first), never protectedKey
        val orphans = mediaFiles
            .filter { (instName, stem, _) ->
                val key = "$instName:$stem"
                key != protectedKey && key !in indexedKeys
            }
            .sortedWith(compareBy<Triple<String, String, File>> { it.third.lastModified() }.thenBy { it.third.absolutePath })

        for ((_, _, file) in orphans) {
            if (totalBytes <= maxSessionRecordingsBytes) break
            val sz = file.length()
            if (file.delete()) {
                totalBytes -= sz
            }
        }

        if (totalBytes <= maxSessionRecordingsBytes) return

        // Phase 2: Evict oldest indexed recordings (excluding protectedKey) until within budget
        val oldestFirst = entries.sortedWith(
            compareBy<JSONObject> { sessionSortKey(it) }.thenBy { sessionEntryKey(it) }
        )
        val evictedKeys = HashSet<String>()
        for (entry in oldestFirst) {
            if (totalBytes <= maxSessionRecordingsBytes) break
            val key = sessionEntryKey(entry)
            if (key == protectedKey) continue
            val eInst = normalizeSessionInstrument(optNullableString(entry, "instrument"))
            val eSid = sanitizeSessionId(optNullableString(entry, "sessionId"))
            val eDir = File(sessionRecordingsDir, eInst)
            val wavFile = File(eDir, "$eSid.wav")
            if (wavFile.exists() && wavFile.isFile) {
                val sz = wavFile.length()
                if (wavFile.delete()) totalBytes -= sz
            }
            val jsonFile = File(eDir, "$eSid.json")
            if (jsonFile.exists() && jsonFile.isFile) {
                val sz = jsonFile.length()
                if (jsonFile.delete()) totalBytes -= sz
            }
            evictedKeys.add(key)
        }

        if (evictedKeys.isNotEmpty()) {
            val remaining = entries
                .filter { sessionEntryKey(it) !in evictedKeys }
                .sortedByDescending { sessionSortKey(it) }
            val newArr = JSONArray()
            remaining.forEach { newArr.put(it) }
            val updatedIndex = JSONObject()
                .put("recordings", newArr)
                .put("updated_at", Instant.now().toString())
            atomicWriteText(sessionIndexFile, updatedIndex.toString(2))
        }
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
            atomicWriteBytes(outFile, wavBytes)
            evictSessionRecordingsIfOverBudget(inst, sid)
            JSONObject()
                .put("success", true)
                .put("instrument", inst)
                .put("sessionId", sid)
                .put("filename", filename)
                .put("audio_url", "/session_recordings/$inst/$filename")
                .put("file_size_bytes", wavBytes.size)
        }

    fun saveSessionRecordingMeta(telemetry: JSONObject): JSONObject = synchronized(lock) {
        val inst = normalizeSessionInstrument(optNullableString(telemetry, "instrument") ?: "piano")
        val rawId = optNullableString(telemetry, "sessionId")?.trim()?.takeIf { it.isNotEmpty() }
            ?: optNullableString(telemetry, "partId")?.trim()?.takeIf { it.isNotEmpty() }
            ?: optNullableString(telemetry, "songId")?.trim()?.takeIf { it.isNotEmpty() }
            ?: "session"
        val sid = sanitizeSessionId(rawId)
        val savedAt = Instant.now().toString()

        telemetry.put("instrument", inst)
        telemetry.put("sessionId", sid)
        telemetry.put("savedAt", savedAt)
        val audioInfo = telemetry.optJSONObject("audio") ?: JSONObject().also { telemetry.put("audio", it) }
        if (!audioInfo.has("filename") || audioInfo.isNull("filename")) audioInfo.put("filename", "$sid.wav")
        if (!audioInfo.has("audioUrl") || audioInfo.isNull("audioUrl")) audioInfo.put("audioUrl", "/session_recordings/$inst/$sid.wav")

        val instDir = File(sessionRecordingsDir, inst).apply { mkdirs() }
        atomicWriteText(File(instDir, "$sid.json"), telemetry.toString(2))

        val acc = telemetry.optJSONObject("accuracyBreakdown") ?: JSONObject()
        val pb = telemetry.optJSONObject("playback") ?: JSONObject()
        val completedAt = optNullableString(telemetry, "completedAt")?.takeIf { it.isNotEmpty() } ?: savedAt
        val entry = JSONObject()
            .put("key", "$inst:$sid")
            .put("instrument", inst)
            .put("sessionType", optNullableString(telemetry, "sessionType")?.takeIf { it.isNotEmpty() } ?: "song")
            .put("sessionId", sid)
            .put("partId", telemetry.opt("partId") ?: JSONObject.NULL)
            .put("songId", telemetry.opt("songId") ?: JSONObject.NULL)
            .put("pieceTitle", optNullableString(telemetry, "pieceTitle")?.takeIf { it.isNotEmpty() } ?: sid)
            .put("lessonTitle", telemetry.opt("lessonTitle") ?: JSONObject.NULL)
            .put("level", telemetry.opt("level") ?: JSONObject.NULL)
            .put("partNumber", telemetry.opt("partNumber") ?: JSONObject.NULL)
            .put("mode", optNullableString(pb, "mode")?.takeIf { it.isNotEmpty() } ?: "flow")
            .put("bpm", pb.opt("bpm") ?: JSONObject.NULL)
            .put("tempoMultiplier", optFiniteDoubleOrDefault(pb, "tempoMultiplier", 1.0))
            .put("accuracy", optFiniteDoubleOrDefault(acc, "accuracy", 0.0))
            .put("perfectCount", acc.optInt("perfectCount", 0))
            .put("goodCount", acc.optInt("goodCount", 0))
            .put("missedCount", acc.optInt("missedCount", 0))
            .put("wrongCount", acc.optInt("wrongCount", 0))
            .put("totalActiveNotes", acc.optInt("totalActiveNotes", 0))
            .put("durationSec", optFiniteDoubleOrDefault(audioInfo, "durationSec", 0.0))
            .put("fileSizeBytes", audioInfo.optLong("fileSizeBytes", 0L))
            .put("audioUrl", "/session_recordings/$inst/$sid.wav")
            .put("telemetryUrl", "/api/sessions/recordings/$inst/$sid.json")
            .put("completedAt", completedAt)
            .put("savedAt", savedAt)

        val existingIndex = readSessionIndex(backupCorrupt = true)
        val existingArr = existingIndex.optJSONArray("recordings") ?: JSONArray()
        val entries = mutableListOf<JSONObject>()
        for (i in 0 until existingArr.length()) {
            val obj = existingArr.optJSONObject(i) ?: continue
            if (optNullableString(obj, "key") != "$inst:$sid") entries.add(obj)
        }
        entries.add(entry)
        entries.sortByDescending { sessionSortKey(it) }
        val newArr = JSONArray()
        entries.forEach { newArr.put(it) }
        val updatedIndex = JSONObject()
            .put("recordings", newArr)
            .put("updated_at", savedAt)
        atomicWriteText(sessionIndexFile, updatedIndex.toString(2))
        evictSessionRecordingsIfOverBudget(inst, sid)

        val postEvictionCount = readSessionIndex().optJSONArray("recordings")?.length() ?: entries.size
        JSONObject()
            .put("success", true)
            .put("entry", entry)
            .put("telemetry_url", optNullableString(entry, "telemetryUrl") ?: "/api/sessions/recordings/$inst/$sid.json")
            .put("total_recordings", postEvictionCount)
    }

    fun listSessionRecordings(instrumentFilter: String? = null): JSONObject = synchronized(lock) {
        val index = readSessionIndex()
        val arr = index.optJSONArray("recordings") ?: JSONArray()
        val matching = mutableListOf<JSONObject>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            if (instrumentFilter.isNullOrEmpty() || optNullableString(obj, "instrument") == instrumentFilter) {
                matching.add(obj)
            }
        }
        matching.sortByDescending { sessionSortKey(it) }
        val filtered = JSONArray()
        matching.forEach { filtered.put(it) }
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
        if (filename.isEmpty() || filename == "." || filename == ".." ||
            filename.contains('/') || filename.contains('\\') || filename.contains('\u0000')
        ) {
            return null
        }
        val inst = normalizeSessionInstrument(instrument)
        val dir = File(sessionRecordingsDir, inst)
        val dirCanon = try {
            dir.canonicalPath
        } catch (_: Exception) {
            return null
        }
        val file = File(dir, filename)
        val fileCanon = try {
            file.canonicalPath
        } catch (_: Exception) {
            return null
        }
        if (fileCanon == dirCanon || !fileCanon.startsWith(dirCanon + File.separator)) return null
        return if (file.exists() && file.isFile) file else null
    }

    private fun readSessionIndex(backupCorrupt: Boolean = false): JSONObject {
        if (sessionIndexFile.exists() && sessionIndexFile.isFile) {
            try {
                return JSONObject(sessionIndexFile.readText(Charsets.UTF_8))
            } catch (_: Exception) {
                if (backupCorrupt) {
                    backupCorruptFile(sessionIndexFile)
                }
            }
        }
        return JSONObject().put("recordings", JSONArray()).put("updated_at", JSONObject.NULL)
    }

    private fun isSafeBackingPackId(raw: String?): Boolean {
        if (raw.isNullOrEmpty()) return false
        if (raw == "." || raw == ".." || raw.startsWith(".")) return false
        if (raw.contains('/') || raw.contains('\\') || raw.contains('\u0000')) return false
        return PACK_ID_REGEX.matches(raw)
    }

    fun getBackingPackDir(packId: String, create: Boolean = false): File? {
        if (!isSafeBackingPackId(packId)) return null
        val rootCanon = try {
            backingCacheDir.canonicalPath
        } catch (_: Exception) {
            return null
        }
        val dir = File(backingCacheDir, packId)
        val dirCanon = try {
            dir.canonicalPath
        } catch (_: Exception) {
            return null
        }
        if (dirCanon == rootCanon || !dirCanon.startsWith(rootCanon + File.separator)) return null
        if (create) dir.mkdirs()
        return dir
    }

    fun resolveBackingPackFile(relPath: String): File? {
        if (relPath.isEmpty() || relPath.startsWith("/") || relPath.contains('\\') || relPath.contains('\u0000')) {
            return null
        }
        val cleanRel = relPath.trimEnd('/')
        val segments = cleanRel.split('/')
        if (segments.size < 2) return null
        if (!isSafeBackingPackId(segments[0])) return null
        for (seg in segments) {
            if (seg.isEmpty() || seg == "." || seg == "..") return null
        }
        val rootCanon = try {
            backingCacheDir.canonicalPath
        } catch (_: Exception) {
            return null
        }
        val candidate = File(backingCacheDir, cleanRel)
        val candidateCanon = try {
            candidate.canonicalPath
        } catch (_: Exception) {
            return null
        }
        if (candidateCanon == rootCanon || !candidateCanon.startsWith(rootCanon + File.separator)) {
            return null
        }
        return if (candidate.exists() && candidate.isFile) candidate else null
    }

    fun saveBackingPackFile(packId: String, relFilePath: String, bytes: ByteArray): File = synchronized(lock) {
        val packDir = getBackingPackDir(packId, create = true)
            ?: throw IllegalArgumentException("Invalid backing pack ID: $packId")
        if (relFilePath.isEmpty() || relFilePath.startsWith("/") || relFilePath.contains('\\') || relFilePath.contains('\u0000')) {
            throw IllegalArgumentException("Invalid backing pack file path: $relFilePath")
        }
        val segments = relFilePath.trimEnd('/').split('/')
        for (seg in segments) {
            if (seg.isEmpty() || seg == "." || seg == "..") {
                throw IllegalArgumentException("Invalid backing pack path segment: $seg")
            }
        }
        val packCanon = packDir.canonicalPath
        val target = File(packDir, segments.joinToString(File.separator))
        val targetCanon = target.canonicalPath
        if (targetCanon == packCanon || !targetCanon.startsWith(packCanon + File.separator)) {
            throw IllegalArgumentException("Path escapes backing pack directory")
        }
        atomicWriteBytes(target, bytes)
        target
    }

    private fun measureBundledAssetSize(relPath: String): Long {
        bundledAssetSizeCache[relPath]?.let { return it }

        if (staticAssetSizeReader != null) {
            val fastSize = try {
                staticAssetSizeReader.invoke(relPath)
            } catch (_: Exception) {
                null
            }
            if (fastSize != null && fastSize >= 0L) {
                bundledAssetSizeCache[relPath] = fastSize
                return fastSize
            }
        }

        val stream = try {
            assetReader(relPath)
        } catch (_: Exception) {
            null
        } ?: return -1L

        val measured = stream.use { input ->
            if (input.javaClass == FileInputStream::class.java) {
                try {
                    return@use (input as FileInputStream).channel.size()
                } catch (_: Exception) {
                    // Fall through to streamed count
                }
            }
            val buf = ByteArray(ASSET_MEASURE_BUFFER_BYTES)
            var total = 0L
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                total += n.toLong()
            }
            total
        }
        if (measured >= 0L) {
            bundledAssetSizeCache[relPath] = measured
        }
        return measured
    }

    private fun collectPackFiles(currentDir: File, out: MutableList<File>) {
        val children = currentDir.listFiles()?.sortedBy { it.name }.orEmpty()
        for (child in children) {
            if (child.name.startsWith(".")) continue
            if (child.isDirectory) {
                collectPackFiles(child, out)
            } else if (child.isFile && !child.name.endsWith(".tmp")) {
                out.add(child)
            }
        }
    }

    fun listBackingPacks(): JSONObject {
        // Read immutable bundled asset inventories outside the global lock (O(1) cached via openFd).
        // audio_backing/demos/ may be absent in trimmed APK builds; missing dirs yield an empty list cleanly.
        val demosArr = JSONArray()
        for (fname in safeListBundledAssets("audio_backing/demos").sorted()) {
            if (fname.startsWith(".") || fname.endsWith(".tmp")) continue
            val lower = fname.lowercase(Locale.ROOT)
            if (DEMO_AUDIO_EXTS.none { lower.endsWith(it) }) continue
            val sizeBytes = measureBundledAssetSize("audio_backing/demos/$fname")
            if (sizeBytes < 0L) continue
            demosArr.put(
                JSONObject()
                    .put("filename", fname)
                    .put("url", "/audio_backing/demos/$fname")
                    .put("mimeType", LocalAppServer.guessMimeType(fname))
                    .put("sizeBytes", sizeBytes)
            )
        }

        val l1L2Arr = JSONArray()
        val l3L4Arr = JSONArray()
        val curriculumTracksArr = JSONArray()
        for (batchName in CURRICULUM_BACKING_BATCHES) {
            for (fname in safeListBundledAssets("audio_backing/$batchName").sorted()) {
                if (fname.startsWith(".") || fname.endsWith(".tmp")) continue
                val lower = fname.lowercase(Locale.ROOT)
                if (DEMO_AUDIO_EXTS.none { lower.endsWith(it) }) continue
                val sizeBytes = measureBundledAssetSize("audio_backing/$batchName/$fname")
                if (sizeBytes < 0L) continue
                val url = "/audio_backing/$batchName/$fname"
                val mime = LocalAppServer.guessMimeType(fname)
                if (batchName == "l1_l2") {
                    l1L2Arr.put(
                        JSONObject()
                            .put("filename", fname)
                            .put("url", url)
                            .put("mimeType", mime)
                            .put("sizeBytes", sizeBytes)
                    )
                } else if (batchName == "l3_l4") {
                    l3L4Arr.put(
                        JSONObject()
                            .put("filename", fname)
                            .put("url", url)
                            .put("mimeType", mime)
                            .put("sizeBytes", sizeBytes)
                    )
                }
                curriculumTracksArr.put(
                    JSONObject()
                        .put("batch", batchName)
                        .put("filename", fname)
                        .put("url", url)
                        .put("mimeType", mime)
                        .put("sizeBytes", sizeBytes)
                )
            }
        }

        val soundfontsArr = JSONArray()
        for (fname in safeListBundledAssets("assets/soundfonts").sorted()) {
            if (fname.startsWith(".")) continue
            val lower = fname.lowercase(Locale.ROOT)
            if (SOUNDFONT_EXTS.none { lower.endsWith(it) }) continue
            val sizeBytes = measureBundledAssetSize("assets/soundfonts/$fname")
            if (sizeBytes < 0L) continue
            soundfontsArr.put(
                JSONObject()
                    .put("filename", fname)
                    .put("url", "/assets/soundfonts/$fname")
                    .put("mimeType", LocalAppServer.guessMimeType(fname))
                    .put("sizeBytes", sizeBytes)
            )
        }

        val packsArr = JSONArray()
        synchronized(lock) {
            val packDirs = backingCacheDir.listFiles { f -> f.isDirectory && !f.name.startsWith(".") }
                ?.sortedBy { it.name }
                .orEmpty()
            for (packDir in packDirs) {
                val packId = packDir.name
                var manifestData: JSONObject? = null
                for (mName in listOf("pack_manifest.json", "pack.json", "manifest.json")) {
                    val mFile = File(packDir, mName)
                    if (mFile.exists() && mFile.isFile) {
                        try {
                            manifestData = JSONObject(mFile.readText(Charsets.UTF_8))
                            break
                        } catch (_: Exception) {
                        }
                    }
                }

                val packFiles = mutableListOf<File>()
                collectPackFiles(packDir, packFiles)
                val filesArr = JSONArray()
                var totalBytes = 0L
                for (file in packFiles) {
                    val relFile = file.relativeTo(packDir).invariantSeparatorsPath
                    val fSize = file.length()
                    totalBytes += fSize
                    val encodedUrl = "/audio_packs/${encodeUrlPathSegment(packId)}/${encodeUrlPathSegments(relFile)}"
                    filesArr.put(
                        JSONObject()
                            .put("filename", relFile)
                            .put("url", encodedUrl)
                            .put("mimeType", LocalAppServer.guessMimeType(file.name))
                            .put("sizeBytes", fSize)
                    )
                }

                val title = manifestData?.let { optNullableString(it, "title") }?.takeIf { it.isNotEmpty() } ?: packId
                val source = manifestData?.let { optNullableString(it, "source") }?.takeIf { it.isNotEmpty() } ?: "local"
                val packObj = JSONObject()
                    .put("id", packId)
                    .put("title", title)
                    .put("source", source)
                    .put("fileCount", filesArr.length())
                    .put("totalBytes", totalBytes)
                    .put("files", filesArr)
                if (manifestData != null) {
                    packObj.put("manifest", manifestData)
                }
                packsArr.put(packObj)
            }
        }

        return JSONObject()
            .put("demos", demosArr)
            .put("total_demos", demosArr.length())
            .put("l1_l2", l1L2Arr)
            .put("total_l1_l2", l1L2Arr.length())
            .put("l3_l4", l3L4Arr)
            .put("total_l3_l4", l3L4Arr.length())
            .put("curriculum_tracks", curriculumTracksArr)
            .put("total_curriculum_tracks", curriculumTracksArr.length())
            .put("soundfonts", soundfontsArr)
            .put("packs", packsArr)
            .put("total_packs", packsArr.length())
            .put("packs_dir", backingCacheDir.absolutePath)
    }

    private data class FeedbackBucketStats(var count: Int = 0, var ratedCount: Int = 0, var sum: Int = 0)

    private fun utcNowIsoMs(): String = ISO_UTC_MS_FORMATTER.format(Instant.now())

    private fun roundTo(value: Double, decimals: Int): Double {
        var factor = 1.0
        repeat(decimals) { factor *= 10.0 }
        return round(value * factor) / factor
    }

    private fun encodeUrlPathSegment(segment: String): String {
        val bytes = segment.toByteArray(Charsets.UTF_8)
        val sb = StringBuilder(bytes.size)
        for (b in bytes) {
            val c = b.toInt() and 0xFF
            val unreserved = (c in 'A'.code..'Z'.code) ||
                (c in 'a'.code..'z'.code) ||
                (c in '0'.code..'9'.code) ||
                c == '-'.code || c == '.'.code || c == '_'.code || c == '~'.code
            if (unreserved) {
                sb.append(c.toChar())
            } else {
                sb.append('%')
                sb.append(HEX_CHARS[c ushr 4])
                sb.append(HEX_CHARS[c and 0x0F])
            }
        }
        return sb.toString()
    }

    private fun encodeUrlPathSegments(relPath: String): String =
        relPath.split('/').joinToString("/") { encodeUrlPathSegment(it) }

    private fun moveAtomically(tmp: File, target: File) {
        try {
            Files.move(
                tmp.toPath(),
                target.toPath(),
                StandardCopyOption.REPLACE_EXISTING,
                StandardCopyOption.ATOMIC_MOVE
            )
        } catch (_: AtomicMoveNotSupportedException) {
            Files.move(
                tmp.toPath(),
                target.toPath(),
                StandardCopyOption.REPLACE_EXISTING
            )
        }
    }

    private fun backupCorruptFile(file: File) {
        if (!file.exists() || !file.isFile) return
        try {
            val backup = File(file.parentFile, "${file.name}.corrupt.bak")
            Files.copy(file.toPath(), backup.toPath(), StandardCopyOption.REPLACE_EXISTING)
        } catch (_: Exception) {
            // Best-effort backup before overwriting corrupt JSON
        }
    }

    private fun atomicWriteBytes(target: File, bytes: ByteArray) {
        target.parentFile?.mkdirs()
        val tmp = File(target.parentFile, "${target.name}.${Thread.currentThread().id}.${System.nanoTime()}.tmp")
        try {
            FileOutputStream(tmp).use { fos ->
                fos.write(bytes)
                fos.flush()
                try {
                    fos.fd.sync()
                } catch (_: SyncFailedException) {
                    // Virtual filesystem without fsync support
                }
            }
            moveAtomically(tmp, target)
        } catch (e: Exception) {
            try {
                if (tmp.exists()) tmp.delete()
            } catch (_: Exception) {
            }
            throw e
        }
    }

    private fun atomicWriteText(target: File, content: String) {
        atomicWriteBytes(target, content.toByteArray(Charsets.UTF_8))
    }

    private fun optNullableString(obj: JSONObject, key: String): String? {
        if (!obj.has(key) || obj.isNull(key)) return null
        return obj.opt(key) as? String
    }

    private fun sanitizeFeedbackId(raw: Any?): String? {
        if (raw !is String) return null
        val cleaned = raw.trim()
            .replace(Regex("[^a-zA-Z0-9_-]+"), "_")
            .trim('_')
            .take(96)
        return cleaned.ifEmpty { null }
    }

    private fun sanitizeShortText(raw: Any?, maxLen: Int): String? {
        if (raw !is String) return null
        val cleaned = raw
            .replace("\u0000", "")
            .replace("\r\n", " ")
            .replace("\r", " ")
            .replace("\n", " ")
            .trim()
        if (cleaned.isEmpty()) return null
        return cleaned.take(maxLen)
    }

    private fun sanitizeFeedbackTags(raw: Any?): JSONArray {
        val out = JSONArray()
        if (raw !is JSONArray) return out
        val seen = LinkedHashSet<String>()
        for (i in 0 until raw.length()) {
            val item = raw.opt(i)
            if (item !is String) continue
            val cleaned = item
                .replace("\u0000", "")
                .replace(Regex("\\s+"), " ")
                .trim()
                .take(FEEDBACK_MAX_TAG_CHARS)
            if (cleaned.isEmpty() || !seen.add(cleaned)) continue
            out.put(cleaned)
            if (out.length() >= FEEDBACK_MAX_TAGS) break
        }
        return out
    }

    private fun sanitizeLevelNumber(raw: Any?): Int? {
        return when (raw) {
            null, JSONObject.NULL, is Boolean -> null
            is Int -> if (raw in 0..99) raw else null
            is Long -> if (raw in 0L..99L) raw.toInt() else null
            is String -> {
                val s = raw.trim()
                if (s.isNotEmpty() && s.all { it.isDigit() }) {
                    val v = s.toIntOrNull()
                    if (v != null && v in 0..99) v else null
                } else {
                    null
                }
            }
            else -> null
        }
    }

    private fun sanitizeSessionMetrics(raw: Any?): JSONObject {
        val clean = JSONObject()
        if (raw !is JSONObject) return clean

        fun optFiniteDouble(obj: JSONObject, key: String): Double? {
            if (!obj.has(key) || obj.isNull(key)) return null
            val v = obj.opt(key)
            if (v is Boolean || v !is Number) return null
            val d = v.toDouble()
            return if (d.isFinite()) d else null
        }

        optFiniteDouble(raw, "accuracy")?.let { clean.put("accuracy", roundTo(it, 2)) }
        optFiniteDouble(raw, "tempoMultiplier")?.let { clean.put("tempoMultiplier", roundTo(it, 3)) }

        if (raw.has("stars") && !raw.isNull("stars")) {
            val sv = raw.opt("stars")
            if (sv is Int) {
                clean.put("stars", sv)
            } else if (sv is Long) {
                clean.put("stars", sv.toInt())
            }
        }

        if (raw.has("practiceMode") && !raw.isNull("practiceMode")) {
            sanitizeShortText(raw.opt("practiceMode"), 32)?.let { clean.put("practiceMode", it) }
        }

        for (bkey in listOf("playAlongEnabled", "backingEnabled", "vocalEnabled", "completed")) {
            if (raw.has(bkey) && !raw.isNull(bkey)) {
                val bv = raw.opt(bkey)
                if (bv is Boolean) clean.put(bkey, bv)
            }
        }

        val keys = raw.keys()
        while (keys.hasNext() && clean.length() < 24) {
            val k = keys.next()
            if (k in RESERVED_METRIC_KEYS || clean.has(k)) continue
            val safeK = k.trim().replace(Regex("[^a-zA-Z0-9_.-]+"), "_").take(48)
            if (safeK.isEmpty() || safeK in RESERVED_METRIC_KEYS || clean.has(safeK)) continue
            if (raw.isNull(k)) {
                clean.put(safeK, JSONObject.NULL)
                continue
            }
            when (val v = raw.opt(k)) {
                is Boolean -> clean.put(safeK, v)
                is Int -> clean.put(safeK, v)
                is Long -> clean.put(safeK, v)
                is Number -> {
                    val d = v.toDouble()
                    if (d.isFinite()) clean.put(safeK, roundTo(d, 4))
                }
                is String -> clean.put(safeK, v.replace("\u0000", "").trim().take(128))
            }
        }
        return clean
    }

    private data class FeedbackLogState(
        val round: Int = 1,
        val clearedAt: String? = null,
        val entries: MutableList<JSONObject> = mutableListOf()
    )

    private fun sanitizeFeedbackRound(raw: Any?): Int {
        val parsed = when (raw) {
            is Int -> raw
            is Long -> raw.toInt()
            is String -> raw.trim().toIntOrNull()
            else -> null
        }
        return if (parsed != null && parsed >= 1) parsed else 1
    }

    private fun sanitizeFeedbackClearedAt(raw: Any?): String? {
        if (raw !is String) return null
        val cleaned = raw.replace("\u0000", "").trim().take(64)
        return cleaned.ifEmpty { null }
    }

    private fun readFeedbackLogState(backupCorrupt: Boolean = false): FeedbackLogState {
        val entries = mutableListOf<JSONObject>()
        if (!feedbackLogFile.exists() || !feedbackLogFile.isFile) {
            return FeedbackLogState(round = 1, clearedAt = null, entries = entries)
        }
        try {
            val root = JSONObject(feedbackLogFile.readText(Charsets.UTF_8))
            val round = sanitizeFeedbackRound(if (root.has("round") && !root.isNull("round")) root.opt("round") else null)
            val clearedAt = sanitizeFeedbackClearedAt(
                if (root.has("clearedAt") && !root.isNull("clearedAt")) root.opt("clearedAt") else null
            )
            val arr = root.optJSONArray("entries")
            if (arr == null) {
                if (backupCorrupt) backupCorruptFile(feedbackLogFile)
                return FeedbackLogState(round = round, clearedAt = clearedAt, entries = entries)
            }
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i)
                if (obj != null) entries.add(obj)
            }
            return FeedbackLogState(round = round, clearedAt = clearedAt, entries = entries)
        } catch (_: Exception) {
            if (backupCorrupt) {
                backupCorruptFile(feedbackLogFile)
            }
            // Fall back to empty log if unreadable or corrupt
            return FeedbackLogState(round = 1, clearedAt = null, entries = mutableListOf())
        }
    }

    private fun computeFeedbackSummary(entries: List<JSONObject>): JSONObject {
        var ratedSum = 0
        var ratedCount = 0
        val instStats = LinkedHashMap<String, FeedbackBucketStats>()
        val levelStats = LinkedHashMap<String, FeedbackBucketStats>()
        val tagCounts = HashMap<String, Int>()

        for (entry in entries) {
            val validRating: Int? = if (entry.has("rating") && !entry.isNull("rating")) {
                when (val r = entry.opt("rating")) {
                    is Int -> if (r in 1..5) r else null
                    is Long -> if (r in 1L..5L) r.toInt() else null
                    else -> null
                }
            } else {
                null
            }
            if (validRating != null) {
                ratedSum += validRating
                ratedCount += 1
            }

            val inst = optNullableString(entry, "instrument")?.ifEmpty { "piano" } ?: "piano"
            val iBucket = instStats.getOrPut(inst) { FeedbackBucketStats() }
            iBucket.count += 1
            if (validRating != null) {
                iBucket.ratedCount += 1
                iBucket.sum += validRating
            }

            if (entry.has("levelNumber") && !entry.isNull("levelNumber")) {
                val lvlInt = when (val lv = entry.opt("levelNumber")) {
                    is Int -> lv
                    is Long -> lv.toInt()
                    else -> null
                }
                if (lvlInt != null) {
                    val lBucket = levelStats.getOrPut(lvlInt.toString()) { FeedbackBucketStats() }
                    lBucket.count += 1
                    if (validRating != null) {
                        lBucket.ratedCount += 1
                        lBucket.sum += validRating
                    }
                }
            }

            val tagsArr = entry.optJSONArray("tags")
            if (tagsArr != null) {
                for (i in 0 until tagsArr.length()) {
                    val t = (tagsArr.opt(i) as? String)?.trim()
                    if (!t.isNullOrEmpty()) {
                        tagCounts[t] = (tagCounts[t] ?: 0) + 1
                    }
                }
            }
        }

        val byInstrument = JSONObject()
        val orderedInsts = CANONICAL_INSTRUMENTS + instStats.keys.filter { it !in CANONICAL_INSTRUMENTS }.sorted()
        for (inst in orderedInsts) {
            val st = instStats[inst] ?: continue
            val avg: Any = if (st.ratedCount > 0) roundTo(st.sum.toDouble() / st.ratedCount, 2) else JSONObject.NULL
            byInstrument.put(
                inst,
                JSONObject()
                    .put("count", st.count)
                    .put("ratedCount", st.ratedCount)
                    .put("avgRating", avg)
            )
        }

        val byLevel = JSONObject()
        for (lkey in levelStats.keys.sortedBy { it.toIntOrNull() ?: 9999 }) {
            val st = levelStats[lkey] ?: continue
            val avg: Any = if (st.ratedCount > 0) roundTo(st.sum.toDouble() / st.ratedCount, 2) else JSONObject.NULL
            byLevel.put(
                lkey,
                JSONObject()
                    .put("count", st.count)
                    .put("ratedCount", st.ratedCount)
                    .put("avgRating", avg)
            )
        }

        val topTags = JSONObject()
        val sortedTags = tagCounts.entries.sortedWith(
            compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key }
        )
        for ((tag, cnt) in sortedTags) {
            topTags.put(tag, cnt)
        }

        val avgAll: Any = if (ratedCount > 0) roundTo(ratedSum.toDouble() / ratedCount, 2) else JSONObject.NULL
        return JSONObject()
            .put("averageRating", avgAll)
            .put("ratedCount", ratedCount)
            .put("byInstrument", byInstrument)
            .put("byLevel", byLevel)
            .put("topTags", topTags)
    }

    private val feedbackNewestFirstComparator: Comparator<JSONObject> =
        compareByDescending<JSONObject> { optNullableString(it, "timestamp") ?: "" }
            .thenByDescending { optNullableString(it, "id") ?: "" }

    private fun filterFeedbackEntries(
        entries: List<JSONObject>,
        instrumentFilter: String? = null,
        levelFilter: String? = null,
        lessonIdFilter: String? = null,
        partIdFilter: String? = null
    ): List<JSONObject> {
        val ordered = entries.sortedWith(feedbackNewestFirstComparator)

        val instQ = instrumentFilter?.trim()?.lowercase(Locale.ROOT)?.takeIf { it.isNotEmpty() }
        val lessonQ = lessonIdFilter?.trim()?.takeIf { it.isNotEmpty() }
        val partQ = partIdFilter?.trim()?.takeIf { it.isNotEmpty() }

        val levelTrimmed = levelFilter?.trim()
        val levelInt: Int? = if (!levelTrimmed.isNullOrEmpty()) {
            levelTrimmed.toIntOrNull() ?: return emptyList()
        } else {
            null
        }

        return ordered.filter { entry ->
            if (instQ != null) {
                val einst = (optNullableString(entry, "instrument") ?: "").trim().lowercase(Locale.ROOT)
                if (einst != instQ) return@filter false
            }
            if (levelInt != null) {
                if (!entry.has("levelNumber") || entry.isNull("levelNumber")) return@filter false
                val elvl = when (val rawLvl = entry.opt("levelNumber")) {
                    is Int -> rawLvl
                    is Long -> rawLvl.toInt()
                    else -> null
                }
                if (elvl != levelInt) return@filter false
            }
            if (lessonQ != null) {
                val elesson = (optNullableString(entry, "lessonId") ?: "").trim()
                if (elesson != lessonQ) return@filter false
            }
            if (partQ != null) {
                val epart = (optNullableString(entry, "partId") ?: "").trim()
                if (epart != partQ) return@filter false
            }
            true
        }
    }

    fun saveFeedback(payload: JSONObject): JSONObject = synchronized(lock) {
        val rating: Int? = if (payload.has("rating") && !payload.isNull("rating")) {
            val raw = payload.opt("rating")
            val parsed = when (raw) {
                is Int -> raw
                is Long -> if (raw in 1L..5L) raw.toInt() else throw IllegalArgumentException("rating must be an integer between 1 and 5")
                else -> throw IllegalArgumentException("rating must be an integer between 1 and 5")
            }
            if (parsed !in 1..5) {
                throw IllegalArgumentException("rating must be an integer between 1 and 5")
            }
            parsed
        } else {
            null
        }

        val comment: String = if (!payload.has("comment") || payload.isNull("comment")) {
            ""
        } else {
            val rawComment = payload.opt("comment")
            if (rawComment !is String) {
                throw IllegalArgumentException("comment must be a string")
            }
            rawComment
                .replace("\u0000", "")
                .replace("\r\n", "\n")
                .replace("\r", "\n")
                .trim()
                .take(FEEDBACK_MAX_COMMENT_CHARS)
        }

        if (rating == null && comment.isEmpty()) {
            throw IllegalArgumentException("Provide a rating (1-5) or a non-empty written comment")
        }

        val nowIso = utcNowIsoMs()
        val clientId = sanitizeFeedbackId(payload.opt("id"))
        val entryId = clientId ?: "fb_${System.currentTimeMillis()}_${UUID.randomUUID().toString().replace("-", "").take(8)}"

        val instrument = normalizeInstrument(optNullableString(payload, "instrument"))
        val levelNum = if (payload.has("levelNumber")) {
            sanitizeLevelNumber(payload.opt("levelNumber"))
        } else {
            sanitizeLevelNumber(payload.opt("level"))
        }
        val lessonId = sanitizeShortText(payload.opt("lessonId"), 128)
        val lessonTitle = sanitizeShortText(payload.opt("lessonTitle"), 200)
        val partId = sanitizeShortText(payload.opt("partId"), 128)
        val partType = sanitizeShortText(payload.opt("partType"), 64)
        val isInstrumental = (payload.opt("isInstrumental") as? Boolean) ?: false
        val tags = sanitizeFeedbackTags(payload.opt("tags"))
        val metrics = sanitizeSessionMetrics(payload.opt("sessionMetrics"))

        val optPartTitle = sanitizeShortText(payload.opt("partTitle"), 200)
        val optSongId = sanitizeShortText(payload.opt("songId"), 128)
        val optSource = sanitizeShortText(payload.opt("source"), 64)

        val logState = readFeedbackLogState(backupCorrupt = true)
        val entries = logState.entries
        val existingIdx = entries.indexOfFirst { optNullableString(it, "id") == entryId }
        val createdTs = if (existingIdx >= 0) {
            optNullableString(entries[existingIdx], "timestamp")?.takeIf { it.isNotEmpty() } ?: nowIso
        } else {
            nowIso
        }

        val entry = JSONObject()
            .put("id", entryId)
            .put("timestamp", createdTs)
            .put("updatedAt", nowIso)
            .put("instrument", instrument)
            .put("levelNumber", levelNum ?: JSONObject.NULL)
            .put("lessonId", lessonId ?: JSONObject.NULL)
            .put("lessonTitle", lessonTitle ?: JSONObject.NULL)
            .put("partId", partId ?: JSONObject.NULL)
            .put("partType", partType ?: JSONObject.NULL)
            .put("isInstrumental", isInstrumental)
            .put("rating", rating ?: JSONObject.NULL)
            .put("tags", tags)
            .put("comment", comment)
            .put("sessionMetrics", metrics)

        if (optPartTitle != null) entry.put("partTitle", optPartTitle)
        if (optSongId != null) entry.put("songId", optSongId)
        if (optSource != null) entry.put("source", optSource)

        if (existingIdx >= 0) {
            entries[existingIdx] = entry
        } else {
            entries.add(0, entry)
        }

        val sorted = entries.sortedWith(feedbackNewestFirstComparator)
        val arrOut = JSONArray()
        sorted.forEach { arrOut.put(it) }
        val updatedLog = JSONObject()
            .put("version", FEEDBACK_SCHEMA_VERSION)
            .put("round", logState.round)
            .put("clearedAt", logState.clearedAt ?: JSONObject.NULL)
            .put("updatedAt", nowIso)
            .put("entries", arrOut)

        atomicWriteText(feedbackLogFile, updatedLog.toString(2))

        JSONObject()
            .put("ok", true)
            .put("round", logState.round)
            .put("clearedAt", logState.clearedAt ?: JSONObject.NULL)
            .put("entry", entry)
            .put("totalCount", sorted.size)
    }

    fun listFeedback(
        instrumentFilter: String? = null,
        levelFilter: String? = null,
        lessonIdFilter: String? = null,
        partIdFilter: String? = null
    ): JSONObject = queryFeedback(
        instrumentFilter = instrumentFilter,
        levelFilter = levelFilter,
        lessonIdFilter = lessonIdFilter,
        partIdFilter = partIdFilter,
        includeExportedAt = false
    )

    fun exportFeedback(
        instrumentFilter: String? = null,
        levelFilter: String? = null,
        lessonIdFilter: String? = null,
        partIdFilter: String? = null
    ): JSONObject = queryFeedback(
        instrumentFilter = instrumentFilter,
        levelFilter = levelFilter,
        lessonIdFilter = lessonIdFilter,
        partIdFilter = partIdFilter,
        includeExportedAt = true
    )

    private fun queryFeedback(
        instrumentFilter: String?,
        levelFilter: String?,
        lessonIdFilter: String?,
        partIdFilter: String?,
        includeExportedAt: Boolean
    ): JSONObject = synchronized(lock) {
        val logState = readFeedbackLogState()
        val allEntries = logState.entries
        val filtered = filterFeedbackEntries(
            allEntries,
            instrumentFilter = instrumentFilter,
            levelFilter = levelFilter,
            lessonIdFilter = lessonIdFilter,
            partIdFilter = partIdFilter
        )
        val summary = computeFeedbackSummary(filtered)
        val arr = JSONArray()
        filtered.forEach { arr.put(it) }

        val resp = JSONObject()
            .put("ok", true)
            .put("version", FEEDBACK_SCHEMA_VERSION)
            .put("round", logState.round)
            .put("clearedAt", logState.clearedAt ?: JSONObject.NULL)
            .put("count", filtered.size)
            .put("totalCount", allEntries.size)
            .put("summary", summary)
            .put("entries", arr)
        if (includeExportedAt) {
            resp.put("exportedAt", utcNowIsoMs())
        }
        resp
    }

    companion object {
        const val DEFAULT_MAX_SESSION_RECORDINGS_BYTES = 200L * 1024L * 1024L
        private const val ASSET_MEASURE_BUFFER_BYTES = 64 * 1024
        private const val ZIP_STREAM_BUFFER_BYTES = 64 * 1024
        private const val MAX_FILE_STEM_CHARS = 96
        private const val FEEDBACK_SCHEMA_VERSION = 1
        private const val FEEDBACK_MAX_COMMENT_CHARS = 4000
        private const val FEEDBACK_MAX_TAGS = 12
        private const val FEEDBACK_MAX_TAG_CHARS = 48
        private val HEX_CHARS = charArrayOf(
            '0', '1', '2', '3', '4', '5', '6', '7',
            '8', '9', 'A', 'B', 'C', 'D', 'E', 'F'
        )
        private val RESERVED_METRIC_KEYS = setOf(
            "accuracy",
            "tempoMultiplier",
            "stars",
            "practiceMode",
            "playAlongEnabled",
            "backingEnabled",
            "vocalEnabled",
            "completed"
        )
        private val ISO_UTC_MS_FORMATTER: DateTimeFormatter =
            DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT).withZone(ZoneOffset.UTC)
        private val CANONICAL_INSTRUMENTS = listOf("piano", "ukulele", "guitar", "vocal")
        private val CURRICULUM_BACKING_BATCHES = listOf("l1_l2", "l3_l4", "l5_l6", "l7_l8", "l9")
        private val PACK_ID_REGEX = Regex("^[a-zA-Z0-9._-]+$")
        private val DEMO_AUDIO_EXTS = listOf(".m4a", ".mp3", ".opus", ".ogg", ".webm", ".aac", ".wav")
        private val SOUNDFONT_EXTS = listOf(".sf3", ".sf2")
    }
}
