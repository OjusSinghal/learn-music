package com.ojussinghal.learnmusic

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.DownloadListener
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import org.json.JSONArray
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/**
 * MainActivity hosting the Learn Music Conservatory (Piano 61-Key, High-G Ukulele + Precision Tuner,
 * Steel-String Acoustic Guitar + Precision Tuner, and Hindustani Classical Vocal) inside a
 * hardware-accelerated Chromium WebView backed by an embedded loopback HTTP/1.1 server
 * (`LocalAppServer`), on-device Kotlin acoustic calibrator, native USB/OS-bridged MIDI bridge,
 * runtime microphone permission handling, and native file/camera/share sheet integration.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var dataStore: AppDataStore
    private lateinit var localServer: LocalAppServer
    private lateinit var midiBridge: AndroidMidiBridge
    private lateinit var audioRouteMonitor: AudioRouteMonitor

    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private val pendingWebPermissionRequests = mutableListOf<PermissionRequest>()
    private var isAudioPermissionInFlight = false
    private var pendingFilePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraImageUri: Uri? = null
    private var pendingCameraImageFile: File? = null
    private var isWebViewDestroyed = false
    private var isActivityStarted = false
    private var hasStoppedOnce = false
    private var isWebViewPaused = false
    private var pendingRendererRecreate = false
    private var isRecreatingForRenderer = false
    private var pendingWebViewPauseRunnable: Runnable? = null
    private var micSettingsDialog: AlertDialog? = null
    private val activeDialogs = mutableSetOf<AlertDialog>()

    private fun isUiAlive(): Boolean = !isFinishing && !isDestroyed

    private fun isWebViewActive(): Boolean =
        ::webView.isInitialized && !isWebViewDestroyed && isUiAlive()

    private fun isLoopbackAppUri(uri: Uri?): Boolean {
        if (uri == null || !::localServer.isInitialized) return false
        val scheme = uri.scheme?.lowercase(Locale.ROOT)
        val host = uri.host?.lowercase(Locale.ROOT)
        return scheme == "http" &&
            (host == "127.0.0.1" || host == "localhost") &&
            uri.port == localServer.port
    }

    private fun submitIoTask(task: () -> Unit) {
        if (ioExecutor.isShutdown) return
        try {
            ioExecutor.execute(task)
        } catch (e: RejectedExecutionException) {
            Log.w(TAG, "Skipped background I/O task after shutdown: ${e.message}")
        }
    }

    private fun denyPermissionQuietly(request: PermissionRequest) {
        try {
            request.deny()
        } catch (_: Exception) {
        }
    }

    private fun grantAudioPermissionQuietly(request: PermissionRequest) {
        try {
            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        } catch (e: Exception) {
            Log.w(TAG, "WebView audio permission grant failed: ${e.message}")
        }
    }

    private fun hasRequestedAudioPermission(): Boolean =
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(PREF_KEY_REQUESTED_RECORD_AUDIO, false)

    private fun markAudioPermissionRequested() {
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_KEY_REQUESTED_RECORD_AUDIO, true)
            .apply()
    }

    private fun showMicPermissionSettingsDialog() {
        if (!isUiAlive()) return
        if (micSettingsDialog?.isShowing == true) return
        val dialog = AlertDialog.Builder(this)
            .setTitle(R.string.mic_permission_denied_title)
            .setMessage(R.string.mic_permission_denied_message)
            .setPositiveButton(R.string.action_open_settings) { _, _ ->
                try {
                    val settingsIntent = Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", packageName, null)
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(settingsIntent)
                } catch (e: Exception) {
                    Log.w(TAG, "Unable to open App Settings: ${e.message}")
                    if (isUiAlive()) {
                        Toast.makeText(
                            this,
                            "Please enable Microphone permission in Android Settings.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnDismissListener {
            activeDialogs.remove(dialog)
            if (micSettingsDialog === dialog) {
                micSettingsDialog = null
            }
        }
        micSettingsDialog = dialog
        activeDialogs.add(dialog)
        dialog.show()
    }

    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            isAudioPermissionInFlight = false
            val requests = pendingWebPermissionRequests.toList()
            pendingWebPermissionRequests.clear()

            if (!isUiAlive()) {
                requests.forEach { denyPermissionQuietly(it) }
                return@registerForActivityResult
            }
            if (granted) {
                if (::audioRouteMonitor.isInitialized) {
                    audioRouteMonitor.ensureA2dpMediaMode()
                }
                requests.forEach { grantAudioPermissionQuietly(it) }
            } else {
                requests.forEach { denyPermissionQuietly(it) }
                val permanentlyDenied = hasRequestedAudioPermission() &&
                    !ActivityCompat.shouldShowRequestPermissionRationale(
                        this,
                        Manifest.permission.RECORD_AUDIO
                    )
                if (permanentlyDenied) {
                    showMicPermissionSettingsDialog()
                } else {
                    Toast.makeText(
                        this,
                        "Microphone permission is required for acoustic note detection, Ukulele/Guitar Tuner & Data Trainer.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFilePathCallback
            pendingFilePathCallback = null
            val camUri = pendingCameraImageUri
            pendingCameraImageUri = null
            val camFile = pendingCameraImageFile
            pendingCameraImageFile = null

            if (callback == null) {
                deleteFileQuietly(camFile)
                return@registerForActivityResult
            }

            if (result.resultCode != Activity.RESULT_OK) {
                deleteFileQuietly(camFile)
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }

            val data = result.data
            val uris = mutableListOf<Uri>()
            if (data != null) {
                val clip = data.clipData
                if (clip != null && clip.itemCount > 0) {
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i)?.uri?.let { uris.add(it) }
                    }
                } else {
                    data.data?.let { uris.add(it) }
                }
            }
            if (uris.isEmpty() && camUri != null && camFile != null && camFile.exists() && camFile.length() > 0L) {
                uris.add(camUri)
            } else {
                deleteFileQuietly(camFile)
            }
            callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        }

    private fun deleteFileQuietly(file: File?) {
        if (file == null) return
        try {
            if (file.exists()) {
                file.delete()
            }
        } catch (_: Exception) {
        }
    }

    private fun pruneStaleCameraCaptures() {
        submitIoTask {
            try {
                val camDir = File(cacheDir, "camera")
                if (!camDir.exists() || !camDir.isDirectory) return@submitIoTask
                val cutoff = System.currentTimeMillis() - STALE_CAMERA_CACHE_MAX_AGE_MS
                camDir.listFiles { f ->
                    f.isFile && f.name.startsWith("sheet_") && f.name.endsWith(".jpg")
                }?.forEach { file ->
                    if (file.lastModified() < cutoff) {
                        deleteFileQuietly(file)
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Camera cache prune warning: ${e.message}")
            }
        }
    }

    private fun cancelPendingWebViewPause() {
        pendingWebViewPauseRunnable?.let { mainHandler.removeCallbacks(it) }
        pendingWebViewPauseRunnable = null
    }

    private fun pauseWebViewIfStillStopped() {
        if (!isActivityStarted && !isWebViewPaused && isWebViewActive()) {
            isWebViewPaused = true
            webView.onPause()
        }
    }

    private fun recoverFromRendererGone() {
        if (!isUiAlive()) return
        val now = SystemClock.elapsedRealtime()
        val last = lastRenderCrashRecoveryMs
        val rapidRepeat = last >= 0L && (now - last) < RENDER_CRASH_LOOP_WINDOW_MS
        lastRenderCrashRecoveryMs = now
        if (!rapidRepeat) {
            isRecreatingForRenderer = true
            recreate()
        } else {
            Toast.makeText(
                this@MainActivity,
                "WebView renderer stopped unexpectedly. Please reopen the app.",
                Toast.LENGTH_LONG
            ).show()
            finish()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        volumeControlStream = AudioManager.STREAM_MUSIC
        configureSystemBars()

        // 1. Acquire process-scoped persistent app data store & embedded 127.0.0.1 HTTP server
        //    so port 18080 (and WebView localStorage origin) stays stable across Activity recreate().
        val serverHandle = acquireSharedServer(applicationContext)
        dataStore = serverHandle.dataStore
        localServer = serverHandle.server
        pruneStaleCameraCaptures()

        // 2. Build root container with safe-area padding for status, gesture bars, cutout & IME
        val rootLayout = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0E14"))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B0E14"))
            overScrollMode = View.OVER_SCROLL_NEVER
        }
        isWebViewDestroyed = false
        isWebViewPaused = false
        rootLayout.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootLayout)

        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { view, windowInsets ->
            val sysAndCutout = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(
                sysAndCutout.left,
                sysAndCutout.top,
                sysAndCutout.right,
                maxOf(sysAndCutout.bottom, ime.bottom)
            )
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(rootLayout)

        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        // 3. Configure WebView for 60 FPS Canvas, Web Audio, AudioWorklet, getUserMedia & localStorage
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        // 4. Native USB/OTG & OS-bridged MIDI Keyboard Bridge (started/stopped in onStart/onStop)
        midiBridge = AndroidMidiBridge(
            context = this,
            onNoteOn = { note, velocity ->
                runOnUiThread {
                    if (isWebViewActive() && isActivityStarted) {
                        webView.evaluateJavascript(
                            "window.__learnMusicAndroidMidi && window.__learnMusicAndroidMidi.onNoteOn($note, $velocity);",
                            null
                        )
                    }
                }
            },
            onNoteOff = { note ->
                runOnUiThread {
                    if (isWebViewActive() && isActivityStarted) {
                        webView.evaluateJavascript(
                            "window.__learnMusicAndroidMidi && window.__learnMusicAndroidMidi.onNoteOff($note);",
                            null
                        )
                    }
                }
            },
            onDevicesChanged = { names ->
                val json = AudioRouteMonitor.sanitizeJsonForJsEval(JSONArray(names).toString())
                runOnUiThread {
                    if (isWebViewActive() && isActivityStarted) {
                        webView.evaluateJavascript(
                            "window.__learnMusicAndroidMidi && window.__learnMusicAndroidMidi.onDevicesChanged($json);",
                            null
                        )
                    }
                }
            }
        )

        // 4b. Native Audio Route Monitor & Bluetooth A2DP / SCO Guard
        audioRouteMonitor = AudioRouteMonitor(
            context = this,
            onRouteChanged = { route ->
                val json = route.toJson()
                runOnUiThread {
                    if (isWebViewActive() && isActivityStarted) {
                        webView.evaluateJavascript(
                            "window.__learnMusicOnAudioRouteChange && window.__learnMusicOnAudioRouteChange($json);",
                            null
                        )
                    }
                }
            }
        )
        audioRouteMonitor.ensureA2dpMediaMode()

        // 5. Register JS Bridge (`window.LearnMusicAndroid`)
        val jsBridge = AndroidJsBridge(
            onSetKeepScreenOn = { keepOn ->
                runOnUiThread {
                    if (!isUiAlive()) return@runOnUiThread
                    if (keepOn) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    }
                }
            },
            onDownloadDatasetZip = { instrument -> exportDatasetZip(instrument) },
            onExportManifestJson = { filename, jsonText -> exportManifestJsonFile(filename, jsonText) },
            onGetConnectedMidiDevices = { midiBridge.getConnectedDevicesJson() },
            onGetAudioRoutingInfo = { audioRouteMonitor.currentRouteInfoJson() },
            onEnsureA2dpMediaMode = { audioRouteMonitor.ensureA2dpMediaModeJson() }
        )
        webView.addJavascriptInterface(jsBridge, "LearnMusicAndroid")

        // 6. Clients for permissions, file/camera pickers, dialogs & downloads
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url ?: return true
                if (isLoopbackAppUri(uri)) {
                    val path = uri.path ?: ""
                    when (path) {
                        "/api/dataset/zip" -> {
                            exportDatasetZip("piano")
                            return true
                        }
                        "/api/dataset/ukulele/zip" -> {
                            exportDatasetZip("ukulele")
                            return true
                        }
                        "/api/dataset/guitar/zip" -> {
                            exportDatasetZip("guitar")
                            return true
                        }
                        "/api/dataset/vocal/zip" -> {
                            exportDatasetZip("vocal")
                            return true
                        }
                        "/api/feedback/export" -> {
                            exportFeedbackJson(uri)
                            return true
                        }
                    }
                    return false
                }
                val scheme = uri.scheme?.lowercase(Locale.ROOT)
                if (scheme == "http" || scheme == "https") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (e: Exception) {
                        Log.w(TAG, "No external handler for URI: ${e.message}")
                    }
                }
                // Never load external or non-loopback URLs inside this privileged WebView
                return true
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: RenderProcessGoneDetail
            ): Boolean {
                Log.e(
                    TAG,
                    "WebView render process gone (didCrash=${detail.didCrash()}, priority=${detail.rendererPriorityAtExit()})"
                )
                cancelPendingWebViewPause()
                if (view === webView && !isWebViewDestroyed) {
                    isWebViewDestroyed = true
                    detachAndDestroyWebView(view, stopLoadingFirst = false)
                }
                if (!isUiAlive()) return true
                if (!lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
                    pendingRendererRecreate = true
                    return true
                }
                recoverFromRendererGone()
                return true
            }
        }

        webView.setDownloadListener(DownloadListener { url, _, _, _, _ ->
            val uri = try {
                Uri.parse(url)
            } catch (_: Exception) {
                null
            }
            if (!isLoopbackAppUri(uri)) return@DownloadListener
            val path = uri?.path ?: ""
            when {
                path.contains("/api/dataset/vocal/zip") -> exportDatasetZip("vocal")
                path.contains("/api/dataset/guitar/zip") -> exportDatasetZip("guitar")
                path.contains("/api/dataset/ukulele/zip") -> exportDatasetZip("ukulele")
                path.contains("/api/dataset/zip") -> exportDatasetZip("piano")
                path == "/api/feedback/export" && uri != null -> exportFeedbackJson(uri)
            }
        })

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (!isUiAlive() || !isLoopbackAppUri(request.origin)) {
                        denyPermissionQuietly(request)
                        return@runOnUiThread
                    }
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (!wantsAudio) {
                        denyPermissionQuietly(request)
                        return@runOnUiThread
                    }
                    val hasMic = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (hasMic) {
                        if (::audioRouteMonitor.isInitialized) {
                            audioRouteMonitor.ensureA2dpMediaMode()
                        }
                        grantAudioPermissionQuietly(request)
                    } else {
                        if (pendingWebPermissionRequests.none { it === request }) {
                            pendingWebPermissionRequests.add(request)
                        }
                        if (!isAudioPermissionInFlight) {
                            isAudioPermissionInFlight = true
                            markAudioPermissionRequested()
                            try {
                                audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            } catch (e: Exception) {
                                Log.e(TAG, "RECORD_AUDIO permission launcher failed: ${e.message}")
                                isAudioPermissionInFlight = false
                                val failed = pendingWebPermissionRequests.toList()
                                pendingWebPermissionRequests.clear()
                                failed.forEach { denyPermissionQuietly(it) }
                            }
                        }
                    }
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                runOnUiThread {
                    pendingWebPermissionRequests.removeAll { it === request }
                }
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                if (!isUiAlive()) {
                    filePathCallback.onReceiveValue(null)
                    return true
                }
                pendingFilePathCallback?.onReceiveValue(null)
                deleteFileQuietly(pendingCameraImageFile)
                pendingFilePathCallback = filePathCallback
                pendingCameraImageUri = null
                pendingCameraImageFile = null

                val acceptTypes = fileChooserParams.acceptTypes
                    .map { it.trim().lowercase(Locale.ROOT) }
                    .filter { it.isNotEmpty() }
                val isImagePicker = acceptTypes.any { it.startsWith("image/") }

                val contentIntent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (isImagePicker) "image/*" else "*/*"
                    if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }

                val chooser = Intent.createChooser(contentIntent, getString(R.string.file_chooser_title))

                // For sheet music images, also include live camera capture when a camera app exists
                if (isImagePicker) {
                    val cameraIntent = createCameraCaptureIntent()
                    if (cameraIntent != null) {
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
                    }
                }

                return try {
                    fileChooserLauncher.launch(chooser)
                    true
                } catch (e: Exception) {
                    Log.e(TAG, "File chooser launch failed: ${e.message}")
                    pendingFilePathCallback?.onReceiveValue(null)
                    pendingFilePathCallback = null
                    deleteFileQuietly(pendingCameraImageFile)
                    pendingCameraImageUri = null
                    pendingCameraImageFile = null
                    true
                }
            }

            override fun onJsConfirm(
                view: WebView,
                url: String,
                message: String,
                result: JsResult
            ): Boolean {
                if (!isUiAlive()) {
                    result.cancel()
                    return true
                }
                var answered = false
                val dialog = AlertDialog.Builder(this@MainActivity)
                    .setTitle(R.string.app_name)
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok) { _, _ ->
                        if (!answered) {
                            answered = true
                            result.confirm()
                        }
                    }
                    .setNegativeButton(android.R.string.cancel) { _, _ ->
                        if (!answered) {
                            answered = true
                            result.cancel()
                        }
                    }
                    .setOnCancelListener {
                        if (!answered) {
                            answered = true
                            result.cancel()
                        }
                    }
                    .create()
                dialog.setOnDismissListener {
                    activeDialogs.remove(dialog)
                    if (!answered) {
                        answered = true
                        result.cancel()
                    }
                }
                activeDialogs.add(dialog)
                dialog.show()
                return true
            }

            override fun onJsAlert(
                view: WebView,
                url: String,
                message: String,
                result: JsResult
            ): Boolean {
                if (!isUiAlive()) {
                    result.cancel()
                    return true
                }
                var answered = false
                val dialog = AlertDialog.Builder(this@MainActivity)
                    .setTitle(R.string.app_name)
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok) { _, _ ->
                        if (!answered) {
                            answered = true
                            result.confirm()
                        }
                    }
                    .setOnCancelListener {
                        if (!answered) {
                            answered = true
                            result.cancel()
                        }
                    }
                    .create()
                dialog.setOnDismissListener {
                    activeDialogs.remove(dialog)
                    if (!answered) {
                        answered = true
                        result.cancel()
                    }
                }
                activeDialogs.add(dialog)
                dialog.show()
                return true
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                if (BuildConfig.DEBUG) {
                    Log.d(
                        "LearnMusicWeb",
                        "[${consoleMessage.messageLevel()}] ${consoleMessage.message()} " +
                            "(${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                    )
                }
                return true
            }
        }

        // 7. System Back Button & Gesture Navigation
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (!isWebViewActive()) {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                        return
                    }
                    webView.evaluateJavascript(
                        "(function(){ return window.__learnMusicHandleBack ? window.__learnMusicHandleBack() : false; })();"
                    ) { result ->
                        if (!isUiAlive()) return@evaluateJavascript
                        if (result != "true") {
                            isEnabled = false
                            onBackPressedDispatcher.onBackPressed()
                            isEnabled = true
                        }
                    }
                }
            }
        )

        // 8. Load the Conservatory SPA from embedded loopback secure context
        webView.loadUrl("${localServer.baseUrl}/")
    }

    private fun configureSystemBars() {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
    }

    private fun createCameraCaptureIntent(): Intent? {
        return try {
            val captureIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            if (captureIntent.resolveActivity(packageManager) == null) {
                return null
            }
            val camDir = File(cacheDir, "camera").apply { mkdirs() }
            val photoFile = File(camDir, "sheet_${System.currentTimeMillis()}.jpg")
            val photoUri = FileProvider.getUriForFile(
                this,
                "${applicationContext.packageName}.fileprovider",
                photoFile
            )
            pendingCameraImageFile = photoFile
            pendingCameraImageUri = photoUri
            captureIntent.apply {
                putExtra(MediaStore.EXTRA_OUTPUT, photoUri)
                clipData = ClipData.newRawUri("", photoUri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Camera capture unavailable: ${e.message}")
            pendingCameraImageFile = null
            pendingCameraImageUri = null
            null
        }
    }

    private fun exportDatasetZip(instrument: String) {
        submitIoTask {
            try {
                val filename = when (instrument.trim().lowercase(Locale.ROOT)) {
                    "ukulele" -> "ukulele_acoustic_dataset.zip"
                    "guitar" -> "guitar_acoustic_dataset.zip"
                    "vocal" -> "vocal_acoustic_dataset.zip"
                    else -> "piano_acoustic_dataset.zip"
                }
                val outFile = File(File(cacheDir, "exports").apply { mkdirs() }, filename)
                dataStore.writeDatasetZipToFile(instrument, outFile)
                shareExportedFile(outFile, "application/zip", R.string.export_share_title)
            } catch (e: Exception) {
                runOnUiThread {
                    if (isUiAlive()) {
                        Toast.makeText(this, "Export ZIP failed: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    private fun exportManifestJsonFile(filename: String, jsonText: String) {
        submitIoTask {
            try {
                val safeName = AndroidJsBridge.sanitizeExportFilename(filename)
                val outFile = File(File(cacheDir, "exports").apply { mkdirs() }, safeName)
                outFile.writeText(jsonText, Charsets.UTF_8)
                shareExportedFile(outFile, "application/json", R.string.export_share_title)
            } catch (e: Exception) {
                runOnUiThread {
                    if (isUiAlive()) {
                        Toast.makeText(this, "Export manifest failed: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    private fun exportFeedbackJson(uri: Uri) {
        val instrumentFilter = uri.getQueryParameter("instrument")?.takeIf { it.isNotBlank() }
        val levelFilter = uri.getQueryParameter("level")?.takeIf { it.isNotBlank() }
            ?: uri.getQueryParameter("levelNumber")?.takeIf { it.isNotBlank() }
        val lessonIdFilter = uri.getQueryParameter("lessonId")?.takeIf { it.isNotBlank() }
        val partIdFilter = uri.getQueryParameter("partId")?.takeIf { it.isNotBlank() }

        submitIoTask {
            try {
                val payload = dataStore.exportFeedback(
                    instrumentFilter = instrumentFilter,
                    levelFilter = levelFilter,
                    lessonIdFilter = lessonIdFilter,
                    partIdFilter = partIdFilter
                )
                val outFile = File(
                    File(cacheDir, "exports").apply { mkdirs() },
                    "learn_music_feedback.json"
                )
                outFile.writeText(payload.toString(2), Charsets.UTF_8)
                shareExportedFile(
                    file = outFile,
                    mimeType = "application/json",
                    chooserTitleResId = R.string.export_feedback_share_title
                )
            } catch (e: Exception) {
                runOnUiThread {
                    if (isUiAlive()) {
                        Toast.makeText(this, "Export feedback failed: ${e.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    private fun shareExportedFile(
        file: File,
        mimeType: String,
        chooserTitleResId: Int = R.string.export_share_title
    ) {
        runOnUiThread {
            if (!isUiAlive()) return@runOnUiThread
            try {
                val uri = FileProvider.getUriForFile(
                    this,
                    "${applicationContext.packageName}.fileprovider",
                    file
                )
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mimeType
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, file.name)
                    clipData = ClipData.newRawUri(file.name, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                startActivity(Intent.createChooser(shareIntent, getString(chooserTitleResId)))
            } catch (e: Exception) {
                Log.w(TAG, "Unable to open share sheet: ${e.message}")
                Toast.makeText(this, "Unable to open share sheet", Toast.LENGTH_SHORT).show()
            }
        }
    }

    override fun onStart() {
        super.onStart()
        isActivityStarted = true
        cancelPendingWebViewPause()

        if (pendingRendererRecreate) {
            pendingRendererRecreate = false
            recoverFromRendererGone()
            return
        }

        if (isWebViewActive() && isWebViewPaused) {
            webView.onResume()
            isWebViewPaused = false
        }
        if (::audioRouteMonitor.isInitialized) {
            audioRouteMonitor.ensureA2dpMediaMode()
            audioRouteMonitor.start()
        }
        if (::midiBridge.isInitialized) {
            midiBridge.start()
        }
        if (isWebViewActive() && hasStoppedOnce) {
            webView.evaluateJavascript(
                "window.__learnMusicOnAppResume && window.__learnMusicOnAppResume();",
                null
            )
        }
    }

    override fun onResume() {
        super.onResume()
        // Lifecycle start/stop symmetry is managed in onStart()/onStop() so split-screen /
        // multi-window sessions remain active when visible without window focus.
    }

    override fun onPause() {
        super.onPause()
        // Intentionally do NOT fire window.__learnMusicOnAppPause() or pause WebView here:
        // translucent system dialogs (such as RECORD_AUDIO runtime permission prompts) trigger
        // onPause() without backgrounding the Activity. Genuine app backgrounding is handled
        // in onStop().
    }

    override fun onStop() {
        super.onStop()
        isActivityStarted = false
        hasStoppedOnce = true
        if (::audioRouteMonitor.isInitialized) {
            audioRouteMonitor.stop()
        }
        if (::midiBridge.isInitialized) {
            midiBridge.stop()
        }
        val awaitingAudioPermission =
            isAudioPermissionInFlight || pendingWebPermissionRequests.isNotEmpty()
        if (isWebViewActive()) {
            if (awaitingAudioPermission) {
                pauseWebViewIfStillStopped()
            } else {
                cancelPendingWebViewPause()
                val fallback = Runnable {
                    pendingWebViewPauseRunnable = null
                    pauseWebViewIfStillStopped()
                }
                pendingWebViewPauseRunnable = fallback
                mainHandler.postDelayed(fallback, WEBVIEW_PAUSE_FALLBACK_MS)
                webView.evaluateJavascript(
                    "window.__learnMusicOnAppPause && window.__learnMusicOnAppPause();"
                ) {
                    cancelPendingWebViewPause()
                    pauseWebViewIfStillStopped()
                }
            }
        }
    }

    private fun detachAndDestroyWebView(target: WebView, stopLoadingFirst: Boolean = true) {
        try {
            if (stopLoadingFirst) {
                target.stopLoading()
            }
            target.removeJavascriptInterface("LearnMusicAndroid")
            target.webChromeClient = null
            target.setDownloadListener(null)
            target.webViewClient = WebViewClient()
        } catch (e: Exception) {
            Log.w(TAG, "WebView detach warning: ${e.message}")
        }
        try {
            (target.parent as? ViewGroup)?.removeView(target)
            target.destroy()
        } catch (e: Exception) {
            Log.w(TAG, "WebView destroy cleanup warning: ${e.message}")
        }
    }

    override fun onDestroy() {
        cancelPendingWebViewPause()

        for (dialog in activeDialogs.toList()) {
            try {
                dialog.dismiss()
            } catch (_: Exception) {
            }
        }
        activeDialogs.clear()
        micSettingsDialog = null

        val pendingReqs = pendingWebPermissionRequests.toList()
        pendingWebPermissionRequests.clear()
        isAudioPermissionInFlight = false
        pendingReqs.forEach { denyPermissionQuietly(it) }

        pendingFilePathCallback?.onReceiveValue(null)
        pendingFilePathCallback = null
        deleteFileQuietly(pendingCameraImageFile)
        pendingCameraImageUri = null
        pendingCameraImageFile = null

        // Detach and destroy WebView FIRST so JS bridge/download/client callbacks cannot fire
        // against stopped native bridges, loopback server, or shut-down executors.
        if (::webView.isInitialized && !isWebViewDestroyed) {
            isWebViewDestroyed = true
            detachAndDestroyWebView(webView, stopLoadingFirst = true)
        }

        if (::audioRouteMonitor.isInitialized) audioRouteMonitor.stop()
        if (::midiBridge.isInitialized) midiBridge.stop()
        if (::localServer.isInitialized) {
            val keepAliveForRecreate = isRecreatingForRenderer || isChangingConfigurations
            releaseSharedServer(localServer, keepAliveForRecreate = keepAliveForRecreate)
        }
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "LearnMusicMain"
        private const val PREFS_NAME = "learn_music_prefs"
        private const val PREF_KEY_REQUESTED_RECORD_AUDIO = "requested_record_audio"
        private const val RENDER_CRASH_LOOP_WINDOW_MS = 5_000L
        private const val WEBVIEW_PAUSE_FALLBACK_MS = 150L
        private const val STALE_CAMERA_CACHE_MAX_AGE_MS = 24L * 60L * 60L * 1000L
        private const val SERVER_RECREATE_HANDOFF_MS = 5_000L

        @Volatile
        private var lastRenderCrashRecoveryMs: Long = Long.MIN_VALUE

        private data class SharedServerHandle(
            val dataStore: AppDataStore,
            val server: LocalAppServer
        )

        private val serverLock = Any()
        private var sharedHandle: SharedServerHandle? = null
        private var sharedServerOwnerCount: Int = 0
        private var pendingDeferredServerStop: Runnable? = null
        private val processMainHandler by lazy { Handler(Looper.getMainLooper()) }

        private fun acquireSharedServer(appContext: Context): SharedServerHandle {
            synchronized(serverLock) {
                pendingDeferredServerStop?.let {
                    processMainHandler.removeCallbacks(it)
                    pendingDeferredServerStop = null
                }
                val existing = sharedHandle
                if (existing != null && existing.server.port > 0) {
                    sharedServerOwnerCount++
                    return existing
                }
                if (existing != null) {
                    try {
                        existing.server.stop()
                    } catch (_: Exception) {
                    }
                    sharedHandle = null
                }
                val appAssets = appContext.assets
                val store = AppDataStore(
                    baseDir = appContext.filesDir,
                    assetReader = { relPath ->
                        try {
                            appAssets.open("www/$relPath")
                        } catch (_: Exception) {
                            null
                        }
                    },
                    assetLister = { relDir ->
                        try {
                            appAssets.list("www/$relDir")?.toList().orEmpty()
                        } catch (_: Exception) {
                            emptyList()
                        }
                    },
                    staticAssetSizeReader = LocalAppServer.assetManagerSizeReader(appAssets)
                )
                val server = LocalAppServer(
                    dataStore = store,
                    staticAssetReader = { relPath ->
                        try {
                            appAssets.open("www/$relPath").use { it.readBytes() }
                        } catch (_: Exception) {
                            null
                        }
                    },
                    preferredPort = 18080,
                    staticAssetStreamOpener = LocalAppServer.assetManagerStreamOpener(appAssets)
                )
                server.start()
                val handle = SharedServerHandle(store, server)
                sharedHandle = handle
                sharedServerOwnerCount = 1
                return handle
            }
        }

        private fun releaseSharedServer(server: LocalAppServer, keepAliveForRecreate: Boolean) {
            synchronized(serverLock) {
                val current = sharedHandle
                if (current == null || current.server !== server) {
                    return
                }
                sharedServerOwnerCount = (sharedServerOwnerCount - 1).coerceAtLeast(0)
                if (sharedServerOwnerCount == 0) {
                    if (keepAliveForRecreate) {
                        pendingDeferredServerStop?.let { processMainHandler.removeCallbacks(it) }
                        val stopRunnable = Runnable {
                            synchronized(serverLock) {
                                pendingDeferredServerStop = null
                                val latest = sharedHandle
                                if (latest != null &&
                                    latest.server === server &&
                                    sharedServerOwnerCount == 0
                                ) {
                                    sharedHandle = null
                                    try {
                                        latest.server.stop()
                                    } catch (_: Exception) {
                                    }
                                }
                            }
                        }
                        pendingDeferredServerStop = stopRunnable
                        processMainHandler.postDelayed(stopRunnable, SERVER_RECREATE_HANDOFF_MS)
                    } else {
                        pendingDeferredServerStop?.let {
                            processMainHandler.removeCallbacks(it)
                            pendingDeferredServerStop = null
                        }
                        sharedHandle = null
                        try {
                            current.server.stop()
                        } catch (_: Exception) {
                        }
                    }
                }
            }
        }
    }
}
