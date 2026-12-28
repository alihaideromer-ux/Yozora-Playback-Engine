package app.yozora.bridge

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.view.ViewGroup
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

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var address: EditText
    private lateinit var logView: TextView
    private val events = mutableListOf<JSONObject>()
    @Volatile private var capturePaused = false
    private var compactMode = true
    private var eventFilter = "ALL"
    private var exportChunks: List<String> = emptyList()
    private var exportChunkIndex = 0
    private var exportLabel = "LOG"
    private lateinit var pauseButton: Button
    private lateinit var compactButton: Button
    private lateinit var filterButton: Button
    private val timeFormat = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
    private val defaultUrl = "https://anixo.buzz/e/180136/1/sub?autoPlay=1&autoNext=1"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(18, 18, 18)
        window.navigationBarColor = Color.rgb(18, 18, 18)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(18, 18, 18))
            setPadding(10, 10, 10, 8)
        }
        root.addView(TextView(this).apply {
            text = "YOZORA  /  MOBILE BRIDGE  0.3"
            textSize = 15f
            setTextColor(Color.WHITE)
            setPadding(4, 5, 4, 10)
        })
        address = EditText(this).apply {
            setSingleLine(true)
            textSize = 12f
            setTextColor(Color.WHITE)
            setHintTextColor(Color.LTGRAY)
            hint = "https://…"
            setText(defaultUrl)
            setSelectAllOnFocus(true)
        }
        root.addView(address, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        val controls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        controls.addView(makeButton("LOAD EPISODE") { loadAddress() }, weightParams())
        controls.addView(makeButton("ARM PROBE") { injectProbe() }, weightParams())
        controls.addView(makeButton("CLEAR") { synchronized(events) { events.clear() }; refreshLog() }, weightParams())
        controls.addView(makeButton("COPY JSON") { copyDiagnostics() }, weightParams())
        root.addView(controls)
        val logControls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        pauseButton = makeButton("PAUSE LOG") { togglePause() }
        compactButton = makeButton("COMPACT: ON") { compactMode = !compactMode; compactButton.text = if (compactMode) "COMPACT: ON" else "COMPACT: OFF"; refreshLog() }
        filterButton = makeButton("FILTER: ALL") { cycleFilter() }
        logControls.addView(pauseButton, weightParams())
        logControls.addView(compactButton, weightParams())
        logControls.addView(filterButton, weightParams())
        root.addView(logControls)
        val exportControls = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        exportControls.addView(makeButton("COPY HLS") { prepareChunkedExport(true) }, weightParams())
        exportControls.addView(makeButton("COPY LOG") { prepareChunkedExport(false) }, weightParams())
        exportControls.addView(makeButton("NEXT PART") { copyNextChunk() }, weightParams())
        root.addView(exportControls)

        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            addJavascriptInterface(ProbeBridge(), "YozoraProbe")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): android.webkit.WebResourceResponse? {
                    request?.let {
                        val safeHeaders = JSONObject()
                        it.requestHeaders.forEach { (key, value) ->
                            if (key.equals("referer", true) || key.equals("origin", true) ||
                                key.equals("accept", true) || key.equals("content-type", true)) {
                                safeHeaders.put(key, value)
                            }
                        }
                        record(if (it.isForMainFrame) "DOCUMENT_REQUEST" else "RESOURCE_REQUEST",
                            redactUrl(it.url.toString()), it.method, safeHeaders)
                    }
                    return super.shouldInterceptRequest(view, request)
                }
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    record("PAGE_START", redactUrl(url.orEmpty()))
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
        root.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(TextView(this).apply {
            text = "REQUEST / RESPONSE TIMELINE"
            setTextColor(Color.rgb(120, 210, 180))
            textSize = 11f
            setPadding(3, 8, 3, 4)
        })
        logView = TextView(this).apply {
            textSize = 10f
            setTextColor(Color.LTGRAY)
            setPadding(5, 5, 5, 5)
            setBackgroundColor(Color.rgb(29, 29, 29))
        }
        root.addView(ScrollView(this).apply { addView(logView) },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(150)))
        setContentView(root)
        // Initialize the UI before recording: record() updates logView.
        if (documentStartSupported) {
            record("PROBE_READY", "https://anixo.buzz", details = JSONObject().put("mode", "document-start"))
        } else {
            record("PROBE_LIMITED", "https://anixo.buzz", details = JSONObject().put("reason", "DOCUMENT_START_SCRIPT unsupported; use ARM PROBE after page load"))
        }
        loadAddress()
    }

    private inner class ProbeBridge {
        @JavascriptInterface
        fun onResponse(url: String, pageUrl: String, status: Int, contentType: String, body: String) {
            val uri = try { android.net.Uri.parse(url) } catch (_: Exception) { null }
            val host = uri?.host.orEmpty().lowercase(Locale.ROOT)
            val path = uri?.path.orEmpty()
            if (host != "anixo.buzz") return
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
                val segmentUrls = Regex("(?m)^https?://[^\\r\\n]+")
                    .findAll(body).map { it.value.trim() }.toList()
                val durations = Regex("#EXTINF:([0-9.]+)")
                    .findAll(body).mapNotNull { it.groupValues[1].toDoubleOrNull() }.toList()
                val hosts = segmentUrls.mapNotNull {
                    try { android.net.Uri.parse(it).host } catch (_: Exception) { null }
                }.distinct()
                val fingerprintInput = segmentUrls.joinToString("\\n")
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
        setOnClickListener { action() }
    }
    private fun weightParams() = LinearLayout.LayoutParams(0, dp(44), 1f).apply {
        setMargins(2, 3, 2, 5)
    }
    private fun loadAddress() {
        val value = address.text.toString().trim()
        val uri = try { android.net.Uri.parse(value) } catch (_: Exception) { null }
        val validPath = Regex("^/e/[0-9]+/[0-9]+/(sub|dub)/?$").matches(uri?.path.orEmpty())
        val validUrl = uri != null &&
            uri.scheme.equals("https", true) &&
            uri.host.equals("anixo.buzz", true) &&
            (uri.port == -1 || uri.port == 443) &&
            uri.userInfo == null &&
            validPath
        if (!validUrl) {
            Toast.makeText(this, "Use an Anixio episode URL: https://anixo.buzz/e/{id}/{episode}/sub or /dub", Toast.LENGTH_LONG).show()
            return
        }
        web.stopLoading()
        record("EPISODE_LOAD", redactUrl(value), details = JSONObject()
            .put("episodePath", uri!!.path)
            .put("note", "Loading selected Anixio episode; previous capture logs retained"))
        web.loadUrl(value)
    }
    private fun togglePause() {
        capturePaused = !capturePaused
        pauseButton.text = if (capturePaused) "RESUME LOG" else "PAUSE LOG"
        Toast.makeText(this, if (capturePaused) "Log capture paused; playback continues" else "Log capture resumed", Toast.LENGTH_SHORT).show()
    }
    private fun cycleFilter() {
        eventFilter = when (eventFilter) { "ALL" -> "KEY"; "KEY" -> "HLS"; else -> "ALL" }
        filterButton.text = "FILTER: $eventFilter"
        refreshLog()
    }
    private fun matchesFilter(event: JSONObject): Boolean {
        val type = event.optString("type")
        return when (eventFilter) {
            "KEY" -> type in setOf("EPISODE_LOAD", "PLAYER_NAVIGATION", "PAGE_START", "PAGE_FINISH", "API_RESPONSE", "HTTP_ERROR", "LOAD_ERROR", "PROBE_READY", "PROBE_LIMITED")
            "HLS" -> type == "API_RESPONSE" && event.optJSONObject("details")?.optString("classification") in setOf("HLS_MASTER", "HLS_MEDIA")
            else -> true
        }
    }
    private fun record(type: String, url: String, method: String = "", details: JSONObject = JSONObject()) {
        if (capturePaused) return
        runOnUiThread {
            if (capturePaused) return@runOnUiThread
            val event = JSONObject().put("time", timeFormat.format(Date()))
                .put("type", type).put("url", redactUrl(url)).put("method", method).put("details", details)
            synchronized(events) {
                events.add(event)
                if (events.size > 400) events.removeAt(0)
            }
            refreshLog()
        }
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
            val suffix = if (type == "API_RESPONSE" && detail != null) {
                val classification = detail.optString("classification")
                if (compactMode) {
                    val segments = detail.optInt("segmentCount")
                    val duration = detail.optDouble("totalDurationSeconds")
                    val fingerprint = detail.optString("playlistFingerprint")
                    " [$classification · ${detail.optInt("status")}" +
                        (if (classification == "HLS_MEDIA") " · $segments seg · ${"%.1f".format(Locale.US, duration)}s · ${fingerprint.take(10)}]" else "]")
                } else " [$classification · ${detail.optInt("status")}]"
            } else ""
            "${event.optString("time")}  $type$suffix\n${event.optString("method")} ${event.optString("url")}"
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

    // Clipboard-safe export: each copied part is a valid JSON array. Long playlist
    // bodies are split into separate records with exportBodyPart/exportBodyParts.
    private fun prepareChunkedExport(hlsOnly: Boolean) {
        val snapshot = synchronized(events) { events.toList() }
        val selected = if (hlsOnly) snapshot.filter { event ->
            val type = event.optString("type")
            val classification = event.optJSONObject("details")?.optString("classification")
            (type == "API_RESPONSE" && (classification == "HLS_MASTER" || classification == "HLS_MEDIA")) ||
                type in setOf("EPISODE_LOAD", "PLAYER_NAVIGATION", "PAGE_START", "PAGE_FINISH")
        } else snapshot

        val records = mutableListOf<JSONObject>()
        selected.forEach { event ->
            val originalBody = event.optJSONObject("details")?.optString("body")
            if (!originalBody.isNullOrEmpty() && originalBody.length > 3500) {
                val parts = originalBody.chunked(3500)
                parts.forEachIndexed { index, bodyPart ->
                    val piece = JSONObject(event.toString())
                    piece.optJSONObject("details")?.put("body", bodyPart)
                    piece.put("exportBodyPart", index + 1)
                        .put("exportBodyParts", parts.size)
                    records.add(piece)
                }
            } else {
                records.add(JSONObject(event.toString()))
            }
        }

        val chunks = mutableListOf<String>()
        var current = mutableListOf<JSONObject>()
        records.forEach { record ->
            val candidate = JSONArray()
            current.forEach { candidate.put(it) }
            candidate.put(record)
            if (current.isNotEmpty() && candidate.toString().length > 7000) {
                val completed = JSONArray()
                current.forEach { completed.put(it) }
                chunks.add(completed.toString(2))
                current = mutableListOf()
            }
            current.add(record)
        }
        if (current.isNotEmpty()) {
            val completed = JSONArray()
            current.forEach { completed.put(it) }
            chunks.add(completed.toString(2))
        }

        exportChunks = chunks
        exportChunkIndex = 0
        exportLabel = if (hlsOnly) "HLS" else "LOG"
        if (exportChunks.isEmpty()) {
            Toast.makeText(this, "No events to export", Toast.LENGTH_SHORT).show()
        } else {
            copyNextChunk()
        }
    }

    private fun copyNextChunk() {
        if (exportChunks.isEmpty()) {
            Toast.makeText(this, "Tap COPY HLS or COPY LOG first", Toast.LENGTH_SHORT).show()
            return
        }
        if (exportChunkIndex >= exportChunks.size) {
            Toast.makeText(this, "All $exportLabel parts copied; tap COPY $exportLabel to restart", Toast.LENGTH_LONG).show()
            return
        }
        val partNumber = exportChunkIndex + 1
        val content = exportChunks[exportChunkIndex]
        val manager = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        manager.setPrimaryClip(ClipData.newPlainText("Yozora $exportLabel part $partNumber", content))
        exportChunkIndex++
        Toast.makeText(
            this,
            "$exportLabel part $partNumber/${exportChunks.size} copied",
            Toast.LENGTH_SHORT
        ).show()
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    override fun onDestroy() {
        web.stopLoading()
        web.destroy()
        super.onDestroy()
    }
}
