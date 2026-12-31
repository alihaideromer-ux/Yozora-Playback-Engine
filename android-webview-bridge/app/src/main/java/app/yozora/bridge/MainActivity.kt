package app.yozora.bridge

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.view.View
import android.view.Gravity
import android.widget.FrameLayout
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var address: EditText
    private lateinit var startPage: TextView
    private lateinit var captureStatus: TextView
    private lateinit var investigationPanel: View
    private lateinit var logView: TextView
    private lateinit var providerSummaryView: TextView
    private lateinit var hlsSummaryView: TextView
    private lateinit var playbackSummaryView: TextView
    private lateinit var hlsBodyView: TextView
    private lateinit var hlsPlaylistList: LinearLayout
    private var selectedHlsEventId = ""
    private var showFullHlsBody = false
    private val investigationTabButtons = mutableMapOf<String, Button>()
    private lateinit var investigationBody: FrameLayout
    private val events = mutableListOf<JSONObject>()
    private lateinit var eventStore: ProbeEventStore
    private val captureSessionId = UUID.randomUUID().toString()
    @Volatile private var pendingQueueCount = 0
    // Serializes event creation and durable writes away from WebView/UI callback threads.
    private val captureExecutor = Executors.newSingleThreadExecutor()
    private val syncExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var investigationRefreshPending = false
    private val investigationRefreshRunnable = Runnable {
        investigationRefreshPending = false
        if (!isFinishing && ::investigationPanel.isInitialized &&
            investigationPanel.visibility == View.VISIBLE) {
            refreshLog()
            refreshInvestigationSummaries()
        }
    }
    @Volatile private var syncEnabled = false
    @Volatile private var activeProbeKey = ""
    @Volatile private var connectInProgress = false
    private var syncScheduled = false
    private lateinit var probeConnectButton: Button
    private lateinit var probeKeyInput: EditText
    private lateinit var probeSyncStatus: TextView
    private val relayBase = StxRelayConfig.RELAY_BASE
    @Volatile private var capturePaused = false
    private var compactMode = true
    private var eventFilter = "ALL"
    private var trackFilter = "ALL"
    @Volatile private var activeEpisodePath = ""
    @Volatile private var activePlayerTrack = "UNKNOWN"
    @Volatile private var activePlayerTrackSource = "none"
    private var exportChunks: List<String> = emptyList()
    private var exportChunkIndex = 0
    private var exportLabel = "LOG"
    private lateinit var exportStatus: TextView
    private lateinit var pauseButton: Button
    private lateinit var compactButton: Button
    private lateinit var filterButton: Button
    private lateinit var trackFilterButton: Button
    private val timeFormat = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        eventStore = ProbeEventStore(this)
        pendingQueueCount = eventStore.pendingCount()
        window.statusBarColor = Color.rgb(18, 18, 18)
        window.navigationBarColor = Color.rgb(18, 18, 18)
        val root = FrameLayout(this).apply { setBackgroundColor(Color.rgb(18, 18, 18)) }
        val browserRoot = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(18, 18, 18))
        }
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), dp(6), dp(10), dp(6))
        }
        topBar.addView(TextView(this).apply {
            text = "YOZORA"
            textSize = 17f
            setTextColor(Color.WHITE)
            letterSpacing = 0.12f
        }, LinearLayout.LayoutParams(0, dp(42), 1f))
        topBar.addView(makeButton("INSPECT") { showInvestigation() }.apply {
            textSize = 10f
        }, LinearLayout.LayoutParams(dp(86), dp(38)))
        browserRoot.addView(topBar)

        val addressRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(8), dp(3), dp(8), dp(6))
        }
        val backButton = makeButton("‹") { if (web.canGoBack()) web.goBack() }.apply { textSize = 22f }
        val forwardButton = makeButton("›") { if (web.canGoForward()) web.goForward() }.apply { textSize = 22f }
        val reloadButton = makeButton("↻") { if (web.visibility == View.VISIBLE) web.reload() }.apply { textSize = 19f }
        addressRow.addView(backButton, LinearLayout.LayoutParams(dp(38), dp(42)))
        addressRow.addView(forwardButton, LinearLayout.LayoutParams(dp(38), dp(42)))
        addressRow.addView(reloadButton, LinearLayout.LayoutParams(dp(38), dp(42)))
        address = EditText(this).apply {
            setSingleLine(true)
            textSize = 13f
            setTextColor(Color.WHITE)
            setHintTextColor(Color.LTGRAY)
            hint = "Search or enter address"
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_GO
            setSelectAllOnFocus(true)
            setPadding(dp(10), 0, dp(10), 0)
            setBackgroundColor(Color.rgb(38, 38, 38))
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == android.view.inputmethod.EditorInfo.IME_ACTION_GO ||
                    actionId == android.view.inputmethod.EditorInfo.IME_ACTION_DONE) {
                    loadAddress()
                    true
                } else false
            }
        }
        addressRow.addView(address, LinearLayout.LayoutParams(0, dp(42), 1f).apply {
            setMargins(dp(3), 0, dp(4), 0)
        })
        addressRow.addView(makeButton("GO") { loadAddress() }.apply {
            textSize = 10f
        }, LinearLayout.LayoutParams(dp(48), dp(42)))
        browserRoot.addView(addressRow)

        val contentFrame = FrameLayout(this)
        browserRoot.addView(contentFrame, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ))
        startPage = TextView(this).apply {
            text = "YOZORA PROBE BROWSER\n\nBrowse normally. Capture runs quietly in the background.\n\nOpen INSPECT whenever you need streaming evidence, network details, or STX sync."
            textSize = 15f
            setTextColor(Color.LTGRAY)
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(24), dp(28), dp(24))
            setLineSpacing(dp(5).toFloat(), 1f)
        }
        val bottomBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), dp(4), dp(14), dp(6))
        }
        captureStatus = TextView(this).apply {
            text = "● CAPTURE ACTIVE  ·  STX DISCONNECTED"
            textSize = 10f
            setTextColor(Color.rgb(120, 210, 180))
        }
        bottomBar.addView(captureStatus, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(30)
        ))
        browserRoot.addView(bottomBar)
        root.addView(browserRoot, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mediaPlaybackRequiresUserGesture = false
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            addJavascriptInterface(ProbeBridge(), "YozoraProbe")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val scheme = request?.url?.scheme?.lowercase(Locale.ROOT)
                    return scheme != "http" && scheme != "https"
                }
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): android.webkit.WebResourceResponse? {
                    request?.let {
                        val safeHeaders = JSONObject()
                        it.requestHeaders.forEach { (key, value) ->
                            if (key.equals("referer", true) || key.equals("origin", true) ||
                                key.equals("accept", true) || key.equals("content-type", true)) {
                                safeHeaders.put(key, if (key.equals("referer", true) || key.equals("origin", true)) redactUrl(value) else value)
                            }
                        }
                        record(if (it.isForMainFrame) "DOCUMENT_REQUEST" else "RESOURCE_REQUEST",
                            redactUrl(it.url.toString()), it.method, safeHeaders)
                    }
                    return super.shouldInterceptRequest(view, request)
                }
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    val pageUrl = url.orEmpty()
                    if (pageUrl.startsWith("http://") || pageUrl.startsWith("https://")) {
                        address.setText(pageUrl)
                    }
                    startPage.visibility = View.GONE
                    record("PAGE_START", redactUrl(pageUrl))
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    record("PAGE_FINISH", redactUrl(url.orEmpty()))
                }
                override fun onReceivedHttpError(view: WebView?, request: WebResourceRequest?, errorResponse: android.webkit.WebResourceResponse?) {
                    record("HTTP_ERROR", redactUrl(request?.url?.toString().orEmpty()),
                        request?.method ?: "", JSONObject().put("status", errorResponse?.statusCode ?: -1)
                            .put("reason", errorResponse?.reasonPhrase ?: ""))
                }
                override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: android.webkit.WebResourceError?) {
                    if (request?.isForMainFrame == true) {
                        record("LOAD_ERROR", redactUrl(request.url.toString()), request.method,
                            JSONObject().put("code", error?.errorCode ?: -1)
                                .put("description", error?.description?.toString() ?: ""))
                    }
                }
            }
        }
        val documentStartSupported = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        if (documentStartSupported) {
            WebViewCompat.addDocumentStartJavaScript(web, probeScript(), setOf("https://anixo.buzz"))
        }
        contentFrame.addView(web, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        web.visibility = View.GONE
        contentFrame.addView(startPage, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))

        investigationPanel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(18, 18, 18))
            visibility = View.GONE
            setPadding(dp(10), dp(6), dp(10), dp(10))
        }
        val workspaceHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        workspaceHeader.addView(TextView(this).apply {
            text = "INVESTIGATION"
            textSize = 15f
            setTextColor(Color.WHITE)
        }, LinearLayout.LayoutParams(0, dp(46), 1f))
        workspaceHeader.addView(makeButton("CLOSE") { hideInvestigation() }.apply {
            textSize = 10f
        }, LinearLayout.LayoutParams(dp(76), dp(38)))
        (investigationPanel as LinearLayout).addView(workspaceHeader)

        val workspaceTabs = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        listOf("NETWORK", "PROVIDER", "HLS", "PLAYBACK", "EVIDENCE").forEach { tab ->
            val button = makeButton(tab) { showInvestigationTab(tab) }.apply {
                textSize = 8f
                setPadding(dp(2), 0, dp(2), 0)
            }
            investigationTabButtons[tab] = button
            workspaceTabs.addView(button, LinearLayout.LayoutParams(0, dp(42), 1f))
        }
        (investigationPanel as LinearLayout).addView(workspaceTabs)
        investigationBody = FrameLayout(this)
        (investigationPanel as LinearLayout).addView(investigationBody,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        fun makePage(): LinearLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(4), dp(8), dp(4), dp(12))
        }
        fun makePageScroll(content: View): ScrollView = ScrollView(this).apply {
            isFillViewport = true
            addView(content)
        }
        fun makeSectionTitle(value: String) = TextView(this).apply {
            text = value
            textSize = 12f
            setTextColor(Color.rgb(120, 210, 180))
            setPadding(dp(3), dp(10), dp(3), dp(6))
        }
        fun makeSummaryText() = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.LTGRAY)
            setPadding(dp(8), dp(8), dp(8), dp(12))
            setBackgroundColor(Color.rgb(29, 29, 29))
            setTextIsSelectable(true)
        }

        val networkPage = makePage()
        networkPage.addView(makeSectionTitle("REQUEST / RESPONSE TIMELINE"))
        val networkControls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        filterButton = makeButton("EVENT: ALL") { cycleFilter() }
        trackFilterButton = makeButton("TRACK: ALL") { cycleTrackFilter() }
        networkControls.addView(filterButton, weightParams())
        networkControls.addView(trackFilterButton, weightParams())
        networkPage.addView(networkControls)
        logView = makeSummaryText()
        networkPage.addView(logView)
        val networkScroll = makePageScroll(networkPage)

        val providerPage = makePage()
        providerPage.addView(makeSectionTitle("EPISODE AND PROVIDER CONTEXT"))
        providerPage.addView(TextView(this).apply {
            text = "Captured page and player signals only. This view does not resolve providers or alter playback."
            textSize = 11f
            setTextColor(Color.LTGRAY)
            setPadding(dp(3), 0, dp(3), dp(8))
        })
        providerSummaryView = makeSummaryText()
        providerPage.addView(providerSummaryView)
        val providerScroll = makePageScroll(providerPage)

        val hlsPage = makePage()
        hlsPage.addView(makeSectionTitle("CAPTURED HLS PLAYLISTS"))
        hlsPage.addView(TextView(this).apply {
            text = "Playlist metadata comes from captured responses. A listed segment is not proof that it played."
            textSize = 11f
            setTextColor(Color.LTGRAY)
            setPadding(dp(3), 0, dp(3), dp(8))
        })
        hlsSummaryView = makeSummaryText()
        hlsPage.addView(hlsSummaryView)
        hlsPage.addView(makeSectionTitle("SELECT A CAPTURED PLAYLIST"))
        hlsPlaylistList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        hlsPage.addView(hlsPlaylistList)
        hlsPage.addView(makeButton("TOGGLE SELECTED PLAYLIST BODY") {
            showFullHlsBody = !showFullHlsBody
            refreshInvestigationSummaries()
        })
        hlsBodyView = makeSummaryText()
        hlsPage.addView(hlsBodyView)
        val hlsScroll = makePageScroll(hlsPage)

        val playbackPage = makePage()
        playbackPage.addView(makeSectionTitle("OBSERVED PLAYBACK STATE"))
        playbackPage.addView(TextView(this).apply {
            text = "Only recorded player, navigation, and error events are shown. Missing events remain unknown."
            textSize = 11f
            setTextColor(Color.LTGRAY)
            setPadding(dp(3), 0, dp(3), dp(8))
        })
        playbackSummaryView = makeSummaryText()
        playbackPage.addView(playbackSummaryView)
        val playbackScroll = makePageScroll(playbackPage)

        val evidencePage = makePage()
        evidencePage.addView(TextView(this).apply {
            text = "Capture runs locally even when STX is disconnected."
            textSize = 11f
            setTextColor(Color.LTGRAY)
            setPadding(dp(3), 0, dp(3), dp(8))
        })
        val captureControls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        pauseButton = makeButton("PAUSE CAPTURE") { togglePause() }
        compactButton = makeButton("COMPACT: ON") {
            compactMode = !compactMode
            compactButton.text = if (compactMode) "COMPACT: ON" else "COMPACT: OFF"
            refreshLog()
        }
        captureControls.addView(pauseButton, weightParams())
        captureControls.addView(compactButton, weightParams())
        evidencePage.addView(captureControls)
        evidencePage.addView(makeSectionTitle("EXPORT"))
        val exportControls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        exportControls.addView(makeButton("COPY HLS") { prepareChunkedExport(true) }, weightParams())
        exportControls.addView(makeButton("COPY LOG") { prepareChunkedExport(false) }, weightParams())
        exportControls.addView(makeButton("COPY FILTER") { prepareChunkedExport(false, true) }, weightParams())
        evidencePage.addView(exportControls)
        evidencePage.addView(makeButton("NEXT PART") { copyNextChunk() })
        exportStatus = TextView(this).apply {
            text = "EXPORT: idle"
            textSize = 11f
            setTextColor(Color.rgb(120, 210, 180))
            setPadding(dp(5), dp(4), dp(5), dp(8))
        }
        evidencePage.addView(exportStatus)
        evidencePage.addView(makeSectionTitle("STX CONNECTION"))
        probeKeyInput = EditText(this).apply {
            setSingleLine(true)
            textSize = 12f
            setTextColor(Color.WHITE)
            setHintTextColor(Color.LTGRAY)
            hint = "STX pairing key"
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        evidencePage.addView(probeKeyInput, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(44)
        ))
        val probeControls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        probeConnectButton = makeButton("CONNECT STX") { connectStxProbe() }
        probeControls.addView(probeConnectButton, weightParams())
        probeControls.addView(makeButton("SYNC NOW") { scheduleProbeSync(true) }, weightParams())
        evidencePage.addView(probeControls)
        probeSyncStatus = TextView(this).apply {
            text = "STX LINK: disconnected · queued " + eventStore.pendingCount()
            textSize = 11f
            setTextColor(Color.LTGRAY)
            setPadding(dp(5), dp(5), dp(5), dp(8))
        }
        evidencePage.addView(probeSyncStatus)
        val evidenceScroll = makePageScroll(evidencePage)

        listOf(networkScroll, providerScroll, hlsScroll, playbackScroll, evidenceScroll).forEach {
            investigationBody.addView(it, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
            ))
        }
        investigationBody.tag = listOf(networkScroll, providerScroll, hlsScroll, playbackScroll, evidenceScroll)
        showInvestigationTab("NETWORK")
        root.addView(investigationPanel, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        setContentView(root)
        // Initialize the UI before recording: record() updates logView.
        if (documentStartSupported) {
            record("PROBE_READY", "https://anixo.buzz", details = JSONObject().put("mode", "document-start"))
        } else {
            record("PROBE_LIMITED", "https://anixo.buzz", details = JSONObject().put("reason", "DOCUMENT_START_SCRIPT unsupported; manual inspection is available"))
        }
    }

    private inner class ProbeBridge {
        @JavascriptInterface
        fun onResponse(url: String, pageUrl: String, status: Int, contentType: String, body: String) {
            val uri = try { android.net.Uri.parse(url) } catch (_: Exception) { null }
            val host = uri?.host.orEmpty().lowercase(Locale.ROOT)
            val pageHost = try { android.net.Uri.parse(pageUrl).host.orEmpty().lowercase(Locale.ROOT) } catch (_: Exception) { "" }
            val path = uri?.path.orEmpty()
            if (host != "anixo.buzz" || pageHost != "anixo.buzz") return
            if (path != "/api/stream/resolve" && path != "/api/stream/m3u8") return
            val safeBody = redactBody(body).take(48000)
            val kind = when {
                safeBody.trimStart().startsWith("#EXTM3U") && safeBody.contains("#EXT-X-STREAM-INF") -> "HLS_MASTER"
                safeBody.trimStart().startsWith("#EXTM3U") -> "HLS_MEDIA"
                path.endsWith("/resolve") -> "RESOLVE_JSON_OR_TEXT"
                else -> "API_RESPONSE"
            }
            val details = JSONObject()
                .put("pageUrl", redactUrl(pageUrl))
                .put("status", status)
                .put("contentType", contentType.take(160))
                .put("classification", kind)
                .put("bodyLength", body.length)
                .put("bodyTruncated", body.length > 48000)
            if (kind == "HLS_MEDIA" || kind == "HLS_MASTER") {
                val segmentUrls = Regex("(?m)^https?://[^\\r\n]+")
                    .findAll(body).map { it.value.trim() }.toList()
                val durations = Regex("#EXTINF:([0-9.]+)")
                    .findAll(body).mapNotNull { it.groupValues[1].toDoubleOrNull() }.toList()
                val hosts = segmentUrls.mapNotNull {
                    try { android.net.Uri.parse(it).host } catch (_: Exception) { null }
                }.distinct()
                val fingerprintInput = segmentUrls.joinToString("\n")
                val digest = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(fingerprintInput.toByteArray(Charsets.UTF_8))
                    .joinToString("") { "%02x".format(it) }
                details.put("playlistUrlCount", segmentUrls.size)
                    .put("segmentCount", if (kind == "HLS_MEDIA") segmentUrls.size else 0)
                    .put("totalDurationSeconds", durations.sum())
                    .put("segmentHosts", JSONArray(hosts))
                    .put("playlistFingerprint", digest.take(20))
            }
            details.put("body", safeBody)
            record("API_RESPONSE", redactUrl(url), "GET", details)
        }

        @JavascriptInterface
        fun onPageState(url: String, reason: String) {
            val uri = try { android.net.Uri.parse(url) } catch (_: Exception) { null }
            if (uri?.host?.lowercase(Locale.ROOT) != "anixo.buzz") return
            if (!Regex("^/e/[0-9]+/[0-9]+/(sub|dub)/?$").matches(uri.path.orEmpty())) return
            record("PLAYER_NAVIGATION", redactUrl(url), details = JSONObject()
                .put("reason", reason.take(40))
                .put("episodePath", uri.path))
        }

        @JavascriptInterface
        fun onPlayerAudioTracks(tracksJson: String, currentIndex: Int, reason: String) {
            val tracks = try { JSONArray(tracksJson) } catch (_: Exception) { JSONArray() }
            val selected = if (currentIndex >= 0 && currentIndex < tracks.length()) tracks.optJSONObject(currentIndex) else null
            val label = selected?.let { audioTrackLabel(it) }.orEmpty()
            val detected = classifyAudioLabel(label)
            activePlayerTrack = detected
            activePlayerTrackSource = if (detected == "UNKNOWN") "jwplayer-audioTracks-unclassified" else "jwplayer-audioTracks"
            record("PLAYER_AUDIO_TRACKS", "https://anixo.buzz/", details = JSONObject()
                .put("tracks", tracks).put("selectedIndex", currentIndex)
                .put("selectedLabel", label).put("detectedTrack", detected)
                .put("reason", reason.take(48)))
        }

        @JavascriptInterface
        fun onPlayerAudioTrackChanged(index: Int, trackJson: String, reason: String) {
            val track = try { JSONObject(trackJson) } catch (_: Exception) { JSONObject() }
            val label = audioTrackLabel(track)
            val detected = classifyAudioLabel(label)
            activePlayerTrack = detected
            activePlayerTrackSource = if (detected == "UNKNOWN") "jwplayer-audioTrackChanged-unclassified" else "jwplayer-audioTrackChanged"
            record("PLAYER_AUDIO_TRACK_CHANGED", "https://anixo.buzz/", details = JSONObject()
                .put("selectedIndex", index).put("selectedLabel", label)
                .put("detectedTrack", detected).put("track", track)
                .put("reason", reason.take(48)))
        }
    }

    private fun injectProbe() {
        web.evaluateJavascript(probeScript(), null)
    }

    // Registered before the first navigation so page scripts cannot outrun the hooks.
    private fun probeScript(): String = """
        (function() {
          if (window.__yozoraProbeInstalled) return;
          window.__yozoraProbeInstalled = true;
          function allowed(raw) {
            try {
              var u = new URL(raw, location.href);
              return u.origin === "https://anixo.buzz" &&
                (u.pathname === "/api/stream/resolve" || u.pathname === "/api/stream/m3u8");
            } catch(e) { return false; }
          }
          function report(url, status, type, body) {
            try {
              if (window.YozoraProbe && typeof window.YozoraProbe.onResponse === "function") {
                window.YozoraProbe.onResponse(String(url), String(location.href),
                  Number(status || 0), String(type || ""),
                  String(body == null ? "" : body).slice(0, 48000));
              }
            } catch(e) {}
          }
          function reportPageState(reason) {
            try {
              if (window.YozoraProbe && typeof window.YozoraProbe.onPageState === "function") {
                window.YozoraProbe.onPageState(String(location.href), String(reason || "navigation"));
              }
            } catch(e) {}
          }
          function reportAudioTracks(player, reason) {
            try {
              var tracks = player.getAudioTracks ? (player.getAudioTracks() || []) : [];
              var index = player.getCurrentAudioTrack ? Number(player.getCurrentAudioTrack()) : -1;
              if (window.YozoraProbe && typeof window.YozoraProbe.onPlayerAudioTracks === "function") {
                window.YozoraProbe.onPlayerAudioTracks(JSON.stringify(tracks), index, String(reason || "audioTracks"));
              }
            } catch(e) {}
          }
          function attachPlayerAudioProbe() {
            try {
              if (window.__yozoraAudioProbeAttached || typeof window.jwplayer !== "function") return false;
              var player = window.jwplayer();
              if (!player || typeof player.on !== "function") return false;
              window.__yozoraAudioProbeAttached = true;
              player.on("ready", function() { reportAudioTracks(player, "ready"); });
              player.on("audioTracks", function() { reportAudioTracks(player, "audioTracks"); });
              player.on("audioTrackChanged", function(event) {
                try {
                  var index = Number(event && event.currentTrack != null ? event.currentTrack : player.getCurrentAudioTrack());
                  var tracks = player.getAudioTracks ? (player.getAudioTracks() || []) : [];
                  var selected = index >= 0 && index < tracks.length ? tracks[index] : {};
                  if (window.YozoraProbe && typeof window.YozoraProbe.onPlayerAudioTrackChanged === "function") {
                    window.YozoraProbe.onPlayerAudioTrackChanged(index, JSON.stringify(selected), "audioTrackChanged");
                  }
                  reportAudioTracks(player, "audioTrackChanged");
                } catch(e) {}
              });
              reportAudioTracks(player, "probe-attached");
              return true;
            } catch(e) { return false; }
          }
          var audioProbeAttempts = 0;
          var audioProbeTimer = setInterval(function() {
            audioProbeAttempts++;
            if (attachPlayerAudioProbe() || audioProbeAttempts >= 60) clearInterval(audioProbeTimer);
          }, 500);
          // Record in-player episode navigation even when the app's address field is unchanged.
          ["pushState", "replaceState"].forEach(function(name) {
            var original = history[name];
            history[name] = function() {
              var result = original.apply(this, arguments);
              reportPageState("history." + name);
              return result;
            };
          });
          window.addEventListener("popstate", function() { reportPageState("popstate"); });
          window.addEventListener("hashchange", function() { reportPageState("hashchange"); });
          reportPageState("document-start");
          var originalFetch = window.fetch;
          if (typeof originalFetch === "function") {
            window.fetch = function() {
              var args = arguments;
              var requested = args[0] && (args[0].url || args[0]);
              return originalFetch.apply(this, args).then(function(response) {
                try {
                  var finalUrl = response.url || requested;
                  if (allowed(finalUrl)) {
                    var status = response.status;
                    var contentType = response.headers.get("content-type") || "";
                    response.clone().text().then(function(body) {
                      report(finalUrl, status, contentType, body);
                    }).catch(function(){});
                  }
                } catch(e) {}
                return response;
              });
            };
          }
          var originalOpen = XMLHttpRequest.prototype.open;
          var originalSend = XMLHttpRequest.prototype.send;
          XMLHttpRequest.prototype.open = function(method, url) {
            try { this.__yozoraUrl = new URL(url, location.href).href; }
            catch(e) { this.__yozoraUrl = String(url || ""); }
            return originalOpen.apply(this, arguments);
          };
          XMLHttpRequest.prototype.send = function() {
            try {
              if (allowed(this.__yozoraUrl)) {
                this.addEventListener("load", function() {
                  try {
                    if (!this.responseType || this.responseType === "text") {
                      report(this.responseURL || this.__yozoraUrl, this.status,
                        this.getResponseHeader("content-type") || "", this.responseText || "");
                    }
                  } catch(e) {}
                });
              }
            } catch(e) {}
            return originalSend.apply(this, arguments);
          };
          report("https://anixo.buzz/", 200, "probe-status", "Document-start response probe armed");
        })();
    """.trimIndent()

    private fun makeButton(label: String, action: () -> Unit) = Button(this).apply {
        text = label
        textSize = 9f
        setTextColor(Color.WHITE)
        backgroundTintList = android.content.res.ColorStateList.valueOf(Color.rgb(42, 48, 47))
        setOnClickListener { action() }
    }
    private fun weightParams() = LinearLayout.LayoutParams(0, dp(44), 1f).apply {
        setMargins(2, 3, 2, 5)
    }
    private fun loadAddress() {
        val entered = address.text.toString().trim()
        if (entered.isBlank()) {
            Toast.makeText(this, "Enter a website or search term", Toast.LENGTH_SHORT).show()
            return
        }
        val candidate = when {
            entered.startsWith("https://", true) || entered.startsWith("http://", true) -> entered
            entered.any { it.isWhitespace() } || !Regex("^[A-Za-z0-9.-]+(?::[0-9]{1,5})?(?:/.*)?$").matches(entered) ->
                "https://www.google.com/search?q=" + android.net.Uri.encode(entered)
            else -> "https://$entered"
        }
        val uri = try { android.net.Uri.parse(candidate) } catch (_: Exception) { null }
        val validUrl = uri != null &&
            (uri.scheme.equals("https", true) || uri.scheme.equals("http", true)) &&
            !uri.host.isNullOrBlank() && uri.userInfo == null
        if (!validUrl) {
            Toast.makeText(this, "Only ordinary HTTP and HTTPS addresses are supported", Toast.LENGTH_LONG).show()
            return
        }
        val episodePath = if (uri!!.host.equals("anixo.buzz", true) &&
            Regex("^/e/[0-9]+/[0-9]+/(sub|dub)/?$").matches(uri.path.orEmpty())) uri.path.orEmpty() else ""
        address.setText(candidate)
        startPage.visibility = View.GONE
        web.visibility = View.VISIBLE
        web.stopLoading()
        if (episodePath.isNotEmpty()) {
            record("EPISODE_LOAD", redactUrl(candidate), details = JSONObject()
                .put("episodePath", episodePath)
                .put("note", "Loading selected Anixio episode; previous capture logs retained"))
        } else {
            record("BROWSER_NAVIGATION", redactUrl(candidate), "GET",
                JSONObject().put("navigationType", "address-bar"))
        }
        web.loadUrl(candidate)
    }

    private fun refreshCaptureStatus() {
        if (!::captureStatus.isInitialized || !::eventStore.isInitialized) return
        val pending = pendingQueueCount
        val captureLabel = if (capturePaused) "CAPTURE PAUSED" else "CAPTURE ACTIVE"
        val syncLabel = if (syncEnabled) "STX CONNECTED" else "STX DISCONNECTED"
        captureStatus.text = (if (capturePaused) "Ⅱ " else "● ") +
            captureLabel + " · " + pending + " PENDING · " + syncLabel
    }

    private fun showInvestigationTab(tab: String) {
        val pages = investigationBody.tag as? List<*> ?: return
        val selected = listOf("NETWORK", "PROVIDER", "HLS", "PLAYBACK", "EVIDENCE").indexOf(tab)
        if (selected < 0) return
        pages.forEachIndexed { index, view ->
            (view as? View)?.visibility = if (index == selected) View.VISIBLE else View.GONE
        }
        investigationTabButtons.forEach { (name, button) ->
            button.setTextColor(Color.WHITE)
            button.backgroundTintList = android.content.res.ColorStateList.valueOf(
                if (name == tab) Color.rgb(34, 92, 72) else Color.rgb(42, 48, 47)
            )
        }
        refreshInvestigationSummaries()
    }

    private fun refreshInvestigationSummaries() {
        if (!::providerSummaryView.isInitialized || !::investigationPanel.isInitialized ||
            investigationPanel.visibility != View.VISIBLE) return
        val snapshot = synchronized(events) { events.toList() }
        val latestEpisode = snapshot.lastOrNull { it.optString("type") == "EPISODE_LOAD" || it.optString("type") == "PLAYER_NAVIGATION" }
        val latestTrack = snapshot.lastOrNull { it.optString("type") == "PLAYER_AUDIO_TRACKS" || it.optString("type") == "PLAYER_AUDIO_TRACK_CHANGED" }
        val trackDetails = latestTrack?.optJSONObject("details") ?: JSONObject()
        val trackValue = latestTrack?.optString("track")?.takeIf { it.isNotBlank() } ?: activePlayerTrack
        val trackSource = latestTrack?.optString("trackSource")?.takeIf { it.isNotBlank() } ?: activePlayerTrackSource
        val trackConfidence = latestTrack?.optString("trackConfidence")?.takeIf { it.isNotBlank() } ?: "CURRENT STATE"
        providerSummaryView.text = buildString {
            append("Capture adapter: Anixio-specific\n")
            append("Active episode: ").append(activeEpisodePath.ifBlank { "Unknown / not detected" }).append("\n")
            append("Latest episode signal: ").append(latestEpisode?.optString("type") ?: "None captured").append("\n")
            append("Audio track: ").append(trackValue.ifBlank { "UNKNOWN" }).append("\n")
            append("Track label: ").append(trackDetails.optString("selectedLabel", "Not available")).append("\n")
            append("Classification source: ").append(trackSource.ifBlank { "none" }).append("\n")
            append("Confidence: ").append(trackConfidence).append("\n\n")
            append("Recent episode/player events\n")
            val recent = snapshot.filter { it.optString("type") in setOf("EPISODE_LOAD", "PLAYER_NAVIGATION", "PLAYER_AUDIO_TRACKS", "PLAYER_AUDIO_TRACK_CHANGED") }.takeLast(30)
            if (recent.isEmpty()) append("No episode or player events captured.")
            else recent.forEach { append(it.optString("time")).append("  ").append(it.optString("type")).append("\n").append(it.optString("url")).append("\n\n") }
        }
        val playlists = snapshot.filter { it.optString("type") == "API_RESPONSE" &&
            it.optJSONObject("details")?.optString("classification") in setOf("HLS_MASTER", "HLS_MEDIA") }
        hlsSummaryView.text = if (playlists.isEmpty()) "No HLS playlist responses captured yet." else buildString {
            append("Captured playlist responses: ").append(playlists.size).append("\n\n")
            playlists.takeLast(30).forEachIndexed { index, event ->
                val d = event.optJSONObject("details") ?: JSONObject()
                append("#").append(index + 1).append("  ").append(d.optString("classification")).append("\n")
                append("Time: ").append(event.optString("time")).append(" · HTTP ").append(d.optInt("status", -1)).append("\n")
                append("Entries: ").append(d.optInt("playlistUrlCount")).append(" · Segments: ").append(d.optInt("segmentCount")).append("\n")
                append("Duration: ").append(String.format(Locale.US, "%.1f", d.optDouble("totalDurationSeconds"))).append("s\n")
                append("Hosts: ").append(d.optJSONArray("segmentHosts")?.let { arr -> (0 until arr.length()).joinToString(", ") { arr.optString(it) } } ?: "Unknown").append("\n")
                append("Fingerprint: ").append(d.optString("playlistFingerprint", "Not available")).append("\n\n")
            }
        }
        val selectedPlaylist = playlists.firstOrNull { it.optString("eventId") == selectedHlsEventId }
            ?: playlists.lastOrNull()
        selectedHlsEventId = selectedPlaylist?.optString("eventId").orEmpty()
        hlsPlaylistList.removeAllViews()
        playlists.takeLast(20).forEachIndexed { index, event ->
            val d = event.optJSONObject("details") ?: JSONObject()
            val eventId = event.optString("eventId")
            val selected = eventId == selectedHlsEventId
            val label = "#${playlists.size - minOf(20, playlists.size) + index + 1} · ${d.optString("classification")} · HTTP ${d.optInt("status", -1)} · ${d.optString("playlistFingerprint").take(8)}"
            hlsPlaylistList.addView(makeButton(label) {
                selectedHlsEventId = eventId
                showFullHlsBody = false
                refreshInvestigationSummaries()
            }.apply {
                textSize = 9f
                setTextColor(Color.WHITE)
                backgroundTintList = android.content.res.ColorStateList.valueOf(
                    if (selected) Color.rgb(34, 92, 72) else Color.rgb(42, 48, 47)
                )
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(38)))
        }
        val body = selectedPlaylist?.optJSONObject("details")?.optString("body").orEmpty()
        hlsBodyView.text = when {
            selectedPlaylist == null -> "No captured playlist body."
            body.isBlank() -> "The selected response has no stored playlist body."
            !showFullHlsBody -> "Playlist body hidden. Tap TOGGLE SELECTED PLAYLIST BODY to inspect the selected captured response."
            else -> body + if (body.length >= 48000) "\n\n[Body may be truncated by capture limit]" else ""
        }
        val playerEvents = snapshot.filter { it.optString("type") in setOf("PLAYER_AUDIO_TRACKS", "PLAYER_AUDIO_TRACK_CHANGED", "PLAYER_NAVIGATION", "EPISODE_LOAD", "HTTP_ERROR", "LOAD_ERROR") }
        playbackSummaryView.text = if (playerEvents.isEmpty()) "No playback-related events captured yet." else buildString {
            append("Latest episode: ").append(activeEpisodePath.ifBlank { "Unknown" }).append("\n")
            append("Current observed audio track: ").append(activePlayerTrack).append(" (").append(activePlayerTrackSource).append(")\n")
            append("Captured playback-related events: ").append(playerEvents.size).append("\n\n")
            playerEvents.takeLast(45).forEach { event ->
                val d = event.optJSONObject("details") ?: JSONObject()
                append(event.optString("time")).append("  ").append(event.optString("type")).append("\n")
                if (event.optString("type") == "HTTP_ERROR") append("HTTP status: ").append(d.optInt("status", -1)).append(" · ").append(d.optString("reason")).append("\n")
                if (event.optString("type") == "LOAD_ERROR") append("Load error: ").append(d.optString("description")).append("\n")
                if (event.optString("type").startsWith("PLAYER_AUDIO")) append("Track: ").append(d.optString("selectedLabel", d.optString("detectedTrack", "Unknown"))).append("\n")
                append(event.optString("url")).append("\n\n")
            }
        }
    }

    private fun showInvestigation() {
        investigationPanel.visibility = View.VISIBLE
        refreshLog()
        refreshCaptureStatus()
        probeSyncStatus.text = "STX LINK: " + (if (syncEnabled) "connected" else "disconnected") +
            " · queued " + pendingQueueCount
        refreshInvestigationSummaries()
    }

    private fun hideInvestigation() {
        investigationPanel.visibility = View.GONE
        mainHandler.removeCallbacks(investigationRefreshRunnable)
        investigationRefreshPending = false
    }

    // A busy streaming page may emit many resource events per second. Keep the
    // durable capture path lossless while bounding presentation work to one
    // coalesced refresh per interval, and do no presentation work while hidden.
    private fun scheduleInvestigationRefresh() {
        if (!::investigationPanel.isInitialized ||
            investigationPanel.visibility != View.VISIBLE ||
            investigationRefreshPending) return
        investigationRefreshPending = true
        mainHandler.postDelayed(investigationRefreshRunnable, 750L)
    }

    @Deprecated("Deprecated in Android API; retained for compatibility with the current Activity baseline")
    override fun onBackPressed() {
        if (::investigationPanel.isInitialized && investigationPanel.visibility == View.VISIBLE) {
            hideInvestigation()
            return
        }
        if (::web.isInitialized && web.visibility == View.VISIBLE && web.canGoBack()) {
            web.goBack()
            return
        }
        if (::web.isInitialized && web.visibility == View.VISIBLE) {
            web.visibility = View.GONE
            startPage.visibility = View.VISIBLE
            address.setText("")
            return
        }
        super.onBackPressed()
    }
    private fun togglePause() {
        capturePaused = !capturePaused
        pauseButton.text = if (capturePaused) "RESUME CAPTURE" else "PAUSE CAPTURE"
        refreshCaptureStatus()
        Toast.makeText(this, if (capturePaused) "Capture paused; browsing continues" else "Capture resumed", Toast.LENGTH_SHORT).show()
    }
    private fun cycleFilter() {
        eventFilter = when (eventFilter) {
            "ALL" -> "KEY"
            "KEY" -> "HLS"
            "HLS" -> "EPISODE"
            else -> "ALL"
        }
        filterButton.text = "EVENT: $eventFilter"
        refreshLog()
    }

    private fun cycleTrackFilter() {
        trackFilter = when (trackFilter) {
            "ALL" -> "SUB"
            "SUB" -> "DUB"
            "DUB" -> "UNKNOWN"
            else -> "ALL"
        }
        trackFilterButton.text = "TRACK: $trackFilter"
        refreshLog()
    }

    private fun audioTrackLabel(track: JSONObject): String {
        return listOf("name", "label", "language", "lang", "title", "description")
            .mapNotNull { key -> track.optString(key).takeIf { it.isNotBlank() && it != "null" } }
            .distinct().joinToString(" · ").take(160)
    }

    private fun classifyAudioLabel(label: String): String {
        val value = label.lowercase(Locale.ROOT)
        return when {
            Regex("\\b(dub|english|eng|en)\\b").containsMatchIn(value) -> "DUB"
            Regex("\\b(sub|japanese|jpn|ja|native|original)\\b").containsMatchIn(value) -> "SUB"
            else -> "UNKNOWN"
        }
    }

    private fun explicitTrackFromText(raw: String): String {
        if (raw.isBlank()) return ""
        val value = raw.lowercase(Locale.ROOT)
        val param = Regex("[?&]track=(sub|dub)\\b").find(value)
        if (param != null) return param.groupValues[1].uppercase(Locale.ROOT)
        val jsonField = Regex(""""track"\s*:\s*"(sub|dub)"""").find(value)
        return jsonField?.groupValues?.get(1)?.uppercase(Locale.ROOT).orEmpty()
    }

    private fun trackForEvent(event: JSONObject): Pair<String, String> {
        val details = event.optJSONObject("details") ?: JSONObject()
        val explicitCandidates = listOf(event.optString("url"), details.optString("selectedLabel"), details.optString("body"))
        explicitCandidates.forEach { candidate ->
            val explicit = explicitTrackFromText(candidate)
            if (explicit.isNotEmpty()) return explicit to "explicit-track-signal"
        }
        if (activePlayerTrack != "UNKNOWN") return activePlayerTrack to activePlayerTrackSource
        val pageCandidates = listOf(details.optString("pageUrl"), details.optString("episodePath"))
        pageCandidates.forEach { candidate ->
            val path = Regex("/e/[0-9]+/[0-9]+/(sub|dub)(?:[/?#]|$)").find(candidate.lowercase(Locale.ROOT))
            if (path != null) return path.groupValues[1].uppercase(Locale.ROOT) to "page-path-context"
        }
        return "UNKNOWN" to "unclassified"
    }

    private fun matchesTrackFilter(event: JSONObject): Boolean = when (trackFilter) {
        "SUB" -> event.optString("track", "UNKNOWN") == "SUB"
        "DUB" -> event.optString("track", "UNKNOWN") == "DUB"
        "UNKNOWN" -> event.optString("track", "UNKNOWN") == "UNKNOWN"
        else -> true
    }

    private fun episodePathFrom(raw: String): String {
        return try {
            val path = android.net.Uri.parse(raw).path.orEmpty()
            if (Regex("^/e/[0-9]+/[0-9]+/(sub|dub)/?$").matches(path)) path else ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun eventEpisodePath(event: JSONObject): String {
        val details = event.optJSONObject("details") ?: JSONObject()
        val candidates = mutableListOf<String>()
        candidates.add(event.optString("url"))
        candidates.add(details.optString("pageUrl"))
        candidates.add(details.optString("episodePath"))
        val headers = details.optJSONObject("headers")
        if (headers != null) {
            val keys = headers.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                if (key.equals("referer", true)) candidates.add(headers.optString(key))
            }
        }
        val detailKeys = details.keys()
        while (detailKeys.hasNext()) {
            val key = detailKeys.next()
            if (key.equals("referer", true)) candidates.add(details.optString(key))
        }
        for (candidate in candidates) {
            val path = episodePathFrom(candidate)
            if (path.isNotEmpty()) return path
        }
        return ""
    }

    private fun matchesEventFilter(event: JSONObject): Boolean {
        val type = event.optString("type")
        return when (eventFilter) {
            "KEY" -> type in setOf("EPISODE_LOAD", "PLAYER_NAVIGATION", "PLAYER_AUDIO_TRACKS", "PLAYER_AUDIO_TRACK_CHANGED", "PAGE_START", "PAGE_FINISH", "API_RESPONSE", "HTTP_ERROR", "LOAD_ERROR", "PROBE_READY", "PROBE_LIMITED")
            "HLS" -> type == "API_RESPONSE" && event.optJSONObject("details")?.optString("classification") in setOf("HLS_MASTER", "HLS_MEDIA")
            "EPISODE" -> activeEpisodePath.isNotEmpty() && eventEpisodePath(event) == activeEpisodePath
            else -> true
        }
    }

    private fun matchesFilter(event: JSONObject): Boolean =
        matchesEventFilter(event) && matchesTrackFilter(event)
    private fun record(type: String, url: String, method: String = "", details: JSONObject = JSONObject()) {
        if (type == "EPISODE_LOAD" || type == "PLAYER_NAVIGATION") {
            val candidate = episodePathFrom(url).ifEmpty { details.optString("episodePath") }
            if (candidate.isNotEmpty()) {
                activeEpisodePath = candidate
                activePlayerTrack = "UNKNOWN"
                activePlayerTrackSource = "none"
            }
        }
        if (capturePaused) return

        // WebViewClient callbacks can arrive on background threads. Keep event
        // ordering and SQLite durability on one worker, never on the UI thread.
        captureExecutor.execute {
            if (capturePaused) return@execute
            val event = JSONObject().put("eventId", UUID.randomUUID().toString())
                .put("capturedAt", System.currentTimeMillis())
                .put("sessionId", captureSessionId)
                .put("time", timeFormat.format(Date()))
                .put("type", type).put("url", redactUrl(url)).put("method", method).put("details", details)
            val trackInfo = trackForEvent(event)
            val confidence = when {
                trackInfo.second == "explicit-track-signal" -> "HIGH"
                trackInfo.second.startsWith("jwplayer-") -> "MEDIUM"
                trackInfo.second == "page-path-context" -> "LOW"
                else -> "NONE"
            }
            event.put("track", trackInfo.first)
                .put("trackSource", trackInfo.second)
                .put("trackConfidence", confidence)

            var persistenceError: String? = null
            try {
                synchronized(this@MainActivity) {
                    if (eventStore.enqueue(event)) pendingQueueCount += 1
                }
            } catch (error: Exception) {
                persistenceError = error.message ?: "storage unavailable"
            }

            synchronized(events) {
                events.add(event)
                if (events.size > 400) events.removeAt(0)
            }

            mainHandler.post {
                if (isFinishing || isDestroyed) return@post
                if (persistenceError != null) {
                    if (::probeSyncStatus.isInitialized) {
                        probeSyncStatus.text = "LOCAL CAPTURE ERROR: $persistenceError"
                    }
                    if (::captureStatus.isInitialized) captureStatus.text = "⚠ LOCAL CAPTURE ERROR"
                } else {
                    refreshCaptureStatus()
                    // Upload only after the event has reached the durable outbox.
                    scheduleProbeSync(false)
                }
                scheduleInvestigationRefresh()
            }
        }
    }
    private fun connectStxProbe() {
        // Ignore rapid/repeated taps and never revalidate an already active link.
        if (connectInProgress || syncEnabled) return
        val key = probeKeyInput.text.toString().trim()
        if (!Regex("^[A-Za-z0-9_-]{32,96}$").matches(key)) {
            Toast.makeText(this, "Paste the pairing key from STX Lab first", Toast.LENGTH_LONG).show()
            probeKeyInput.requestFocus()
            return
        }
        connectInProgress = true
        probeConnectButton.isEnabled = false
        probeConnectButton.text = "CONNECTING…"
        probeSyncStatus.text = "STX LINK: checking pairing…"
        // Dismiss the keyboard and remove the blinking caret as soon as the key is accepted.
        probeKeyInput.clearFocus()
        probeKeyInput.isEnabled = false
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager)
            .hideSoftInputFromWindow(probeKeyInput.windowToken, 0)
        activeProbeKey = key
        syncExecutor.execute {
            try {
                val result = relayRequest("status", "GET", key, null)
                if (result.optInt("idempotencyVersion", 0) < 1) {
                    throw IllegalStateException("STX receiver needs idempotent batch support")
                }
                syncEnabled = true
                runOnUiThread {
                    connectInProgress = false
                    probeConnectButton.text = "CONNECTED"
                    probeConnectButton.isEnabled = false
                    probeSyncStatus.text = "STX LINK: connected · queued " + pendingQueueCount + " · workspace " + result.optString("workspaceId")
                    refreshCaptureStatus()
                    Toast.makeText(this, "STX connected · automatic evidence sync enabled", Toast.LENGTH_LONG).show()
                    scheduleProbeSync(true)
                }
            } catch (error: Exception) {
                syncEnabled = false
                activeProbeKey = ""
                runOnUiThread {
                    connectInProgress = false
                    probeConnectButton.text = "CONNECT STX"
                    probeConnectButton.isEnabled = true
                    probeKeyInput.isEnabled = true
                    probeSyncStatus.text = "STX LINK: " + (error.message ?: "connection failed")
                    refreshCaptureStatus()
                }
            }
        }
    }
    private fun relayRequest(path: String, method: String, key: String, payload: JSONObject?): JSONObject {
        val connection = URL(relayBase + path).openConnection() as HttpURLConnection
        connection.requestMethod = method; connection.connectTimeout = 10000; connection.readTimeout = 15000
        connection.setRequestProperty("X-STX-Probe-Key", key); connection.setRequestProperty("Accept", "application/json")
        if (payload != null) { connection.doOutput = true; connection.setRequestProperty("Content-Type", "application/json; charset=utf-8"); connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) } }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val response = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty(); connection.disconnect()
        val parsed = if (response.isNotBlank()) JSONObject(response) else JSONObject()
        if (status !in 200..299) throw IllegalStateException(parsed.optString("error", "HTTP " + status))
        return parsed
    }
    private fun scheduleProbeSync(force: Boolean) {
        if (isFinishing || isDestroyed || !syncEnabled || (syncScheduled && !force)) return
        syncScheduled = true
        mainHandler.removeCallbacksAndMessages("stx-probe-sync")
        mainHandler.postAtTime({ syncScheduled = false; syncExecutor.execute { flushProbeEvents() } }, "stx-probe-sync", android.os.SystemClock.uptimeMillis() + if (force) 50L else 1200L)
    }
    private fun flushProbeEvents() {
        if (!syncEnabled) return
        val key = activeProbeKey
        val batch = eventStore.nextBatch(6) ?: return
        try {
            val result = relayRequest("events", "POST", key,
                JSONObject().put("batchId", batch.id).put("events", JSONArray(batch.events)))
            val accepted = result.optInt("accepted", -1)
            if (accepted != batch.events.size) {
                throw IllegalStateException("Partial acknowledgement: $accepted/${batch.events.size}")
            }
            val queued = synchronized(this@MainActivity) {
                eventStore.acknowledgeBatch(batch.id)
                pendingQueueCount = eventStore.pendingCount()
                pendingQueueCount
            }
            runOnUiThread {
                probeSyncStatus.text = "STX LINK: accepted $accepted event(s) · queued $queued"
                refreshCaptureStatus()
            }
            if (queued > 0) scheduleProbeSync(false)
        } catch (error: Exception) { runOnUiThread { probeSyncStatus.text = "STX LINK: sync retry · " + (error.message ?: "network error") }; mainHandler.postDelayed({ scheduleProbeSync(true) }, 5000) }
    }
    private fun visibleEvents(): List<JSONObject> {
        val snapshot = synchronized(events) { events.toList() }
        return snapshot.filter { matchesFilter(it) }
    }
    private fun refreshLog() {
        val snapshot = visibleEvents()
        logView.text = if (snapshot.isEmpty()) {
            "No events for this filter.\nFilter: $eventFilter · Captured: ${synchronized(events) { events.size }}"
        } else snapshot.takeLast(45).joinToString("\n") { event ->
            val detail = event.optJSONObject("details")
            val type = event.optString("type")
            val suffix = when {
                type == "API_RESPONSE" && detail != null -> {
                    val classification = detail.optString("classification", "API")
                    val status = detail.optInt("status", -1)
                    val bodyLength = detail.optInt("bodyLength")
                    if (compactMode) {
                        val segments = detail.optInt("segmentCount")
                        val duration = detail.optDouble("totalDurationSeconds")
                        val fingerprint = detail.optString("playlistFingerprint")
                        " [$classification · HTTP $status · $bodyLength B" +
                            (if (classification == "HLS_MEDIA") " · $segments seg · ${"%.1f".format(Locale.US, duration)}s · ${fingerprint.take(10)}]" else "]")
                    } else " [$classification · HTTP $status · $bodyLength B]"
                }
                type == "HTTP_ERROR" && detail != null -> " [HTTP ${detail.optInt("status", -1)} · ${detail.optString("reason")}]"
                type == "LOAD_ERROR" && detail != null -> " [LOAD ${detail.optInt("code", -1)} · ${detail.optString("description")}]"
                else -> ""
            }
            val host = try { android.net.Uri.parse(event.optString("url")).host.orEmpty() } catch (_: Exception) { "" }
            "${event.optString("time")}  $type$suffix\n${event.optString("method")} ${if (host.isBlank()) "" else "$host · "}${event.optString("url")}"
        } + "\n\nShowing ${minOf(snapshot.size, 45)} / ${snapshot.size} · Captured: ${synchronized(events) { events.size }} · $eventFilter"
    }
    private fun redactUrl(raw: String): String = try {
        val uri = android.net.Uri.parse(raw)
        val builder = uri.buildUpon().clearQuery()
        uri.queryParameterNames.forEach { name ->
            val sensitive = name.lowercase(Locale.ROOT).let {
                it == "t" || it.contains("token") || it.contains("key") || it.contains("auth") ||
                    it.contains("sig") || it.contains("secret") || it.contains("pass") ||
                    it.contains("session") || it.contains("device") || it.contains("uid")
            }
            builder.appendQueryParameter(name, if (sensitive) "[REDACTED]" else uri.getQueryParameter(name))
        }
        builder.build().toString()
    } catch (_: Exception) { raw }
    private fun redactBody(raw: String): String {
        var value = raw
        value = value.replace(
            Regex("(?i)([?&](?:t|token|api[_-]?key|key|auth|signature|sig|secret|session|device|uid|password)=)[^&\\s\\\"']+"),
            "$1[REDACTED]"
        )
        value = value.replace(
            Regex("(?i)(\"(?:token|api[_-]?key|key|authorization|auth|signature|sig|secret|session|password)\"\\s*:\\s*\")[^\"]*(\")"),
            "$1[REDACTED]$2"
        )
        return value
    }
    private fun copyDiagnostics() {
        val json = JSONArray()
        visibleEvents().forEach { event ->
            val copy = JSONObject(event.toString())
            if (compactMode) copy.optJSONObject("details")?.remove("body")
            json.put(copy)
        }
        val manager = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        manager.setPrimaryClip(ClipData.newPlainText("Yozora Bridge diagnostics", json.toString(2)))
        Toast.makeText(this, "Diagnostics copied (session values redacted)", Toast.LENGTH_LONG).show()
    }

    // Clipboard-safe export. Each copied JSON array carries explicit part metadata.
    private fun prepareChunkedExport(hlsOnly: Boolean, filteredOnly: Boolean = false) {
        val snapshot = synchronized(events) { events.toList() }
        val selected = when {
            filteredOnly -> snapshot.filter { matchesFilter(it) }
            hlsOnly -> snapshot.filter { event ->
                event.optString("type") == "API_RESPONSE" &&
                    event.optJSONObject("details")?.optString("classification") in
                        setOf("HLS_MASTER", "HLS_MEDIA") && matchesTrackFilter(event)
            }
            else -> snapshot
        }

        val records = mutableListOf<JSONObject>()
        selected.forEachIndexed { sourceIndex, event ->
            // Filtered export mirrors the visible compact log unless the user turns compact mode off.
            val exportEvent = JSONObject(event.toString())
            if (filteredOnly && compactMode) {
                exportEvent.optJSONObject("details")?.remove("body")
            }
            val originalBody = exportEvent.optJSONObject("details")?.optString("body")
            if (!originalBody.isNullOrEmpty() && originalBody.length > 2200) {
                val bodyParts = originalBody.chunked(2200)
                bodyParts.forEachIndexed { index, bodyPart ->
                    val piece = JSONObject(exportEvent.toString())
                    piece.optJSONObject("details")?.put("body", bodyPart)
                    piece.put("_exportBodyPart", index + 1)
                        .put("_exportBodyParts", bodyParts.size)
                        .put("_exportSourceRecord", sourceIndex + 1)
                    records.add(piece)
                }
            } else {
                val copy = JSONObject(exportEvent.toString())
                copy.put("_exportSourceRecord", sourceIndex + 1)
                records.add(copy)
            }
        }

        val chunks = mutableListOf<MutableList<JSONObject>>()
        var current = mutableListOf<JSONObject>()
        records.forEach { record ->
            val candidate = JSONArray()
            current.forEach { candidate.put(it) }
            candidate.put(record)
            if (current.isNotEmpty() && candidate.toString(2).length > 6000) {
                chunks.add(current)
                current = mutableListOf()
            }
            current.add(record)
        }
        if (current.isNotEmpty()) chunks.add(current)

        exportLabel = when {
            filteredOnly -> "FILTERED"
            hlsOnly -> "HLS"
            else -> "LOG"
        }
        val totalParts = chunks.size
        exportChunks = chunks.mapIndexed { chunkIndex, chunkRecords ->
            val json = JSONArray()
            chunkRecords.forEachIndexed { recordIndex, record ->
                val copy = JSONObject(record.toString())
                copy.put("_export", JSONObject()
                    .put("type", exportLabel)
                    .put("clipboardPart", chunkIndex + 1)
                    .put("clipboardParts", totalParts)
                    .put("recordInPart", recordIndex + 1)
                    .put("recordsInPart", chunkRecords.size)
                    .put("eventFilter", eventFilter)
                    .put("trackFilter", trackFilter)
                    .put("compact", compactMode))
                json.put(copy)
            }
            json.toString(2)
        }
        exportChunkIndex = 0
        if (exportChunks.isEmpty()) {
            exportStatus.text = "EXPORT: no " + exportLabel + " records found"
            Toast.makeText(this, "No " + exportLabel + " events to export", Toast.LENGTH_SHORT).show()
        } else {
            exportStatus.text = exportLabel + " EXPORT READY · " + totalParts + " part(s) · Press NEXT PART after each paste"
            copyNextChunk()
        }
    }

    private fun copyNextChunk() {
        if (exportChunks.isEmpty()) {
            exportStatus.text = "EXPORT: idle · Choose COPY HLS or COPY LOG"
            Toast.makeText(this, "Tap COPY HLS, COPY LOG, or COPY FILTER first", Toast.LENGTH_SHORT).show()
            return
        }
        if (exportChunkIndex >= exportChunks.size) {
            exportStatus.text = exportLabel + " EXPORT COMPLETE · " + exportChunks.size + "/" + exportChunks.size + " parts copied · Start again with COPY " + exportLabel
            Toast.makeText(this, "All " + exportLabel + " parts copied", Toast.LENGTH_LONG).show()
            return
        }
        val partNumber = exportChunkIndex + 1
        val totalParts = exportChunks.size
        val content = exportChunks[exportChunkIndex]
        val manager = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        manager.setPrimaryClip(ClipData.newPlainText("Yozora " + exportLabel + " part " + partNumber + " of " + totalParts, content))
        exportChunkIndex++
        val remaining = totalParts - exportChunkIndex
        exportStatus.text = exportLabel + " · COPIED PART " + partNumber + "/" + totalParts + " · " + remaining + " remaining · Tap NEXT PART after pasting"
        Toast.makeText(this, exportLabel + " PART " + partNumber + "/" + totalParts + " copied", Toast.LENGTH_SHORT).show()
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    override fun onPause() {
        if (::web.isInitialized) {
            web.onPause()
            // This app currently owns one WebView; pause its page timers while
            // backgrounded so hidden streaming pages cannot keep polling.
            web.pauseTimers()
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::web.isInitialized) {
            web.resumeTimers()
            web.onResume()
        }
    }

    override fun onDestroy() {
        if (::web.isInitialized) {
            web.stopLoading()
            web.destroy()
        }
        mainHandler.removeCallbacksAndMessages(null)
        captureExecutor.shutdown()
        syncExecutor.shutdown()
        if (::eventStore.isInitialized) {
            // Drain both ordered workers before closing SQLite; do not block the
            // Activity's main thread while an in-flight relay request completes.
            Thread {
                try {
                    captureExecutor.awaitTermination(Long.MAX_VALUE, java.util.concurrent.TimeUnit.NANOSECONDS)
                    syncExecutor.awaitTermination(Long.MAX_VALUE, java.util.concurrent.TimeUnit.NANOSECONDS)
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                } finally {
                    eventStore.close()
                }
            }.start()
        }
        super.onDestroy()
    }
}
