package app.yozora.bridge

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.view.ViewGroup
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
            text = "YOZORA  /  MOBILE BRIDGE"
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
        controls.addView(makeButton("OPEN") { loadAddress() }, weightParams())
        controls.addView(makeButton("CLEAR LOG") { synchronized(events) { events.clear() }; refreshLog() }, weightParams())
        controls.addView(makeButton("COPY JSON") { copyDiagnostics() }, weightParams())
        root.addView(controls)

        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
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
        root.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(TextView(this).apply {
            text = "REQUEST TIMELINE"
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
        loadAddress()
    }

    private fun makeButton(label: String, action: () -> Unit) = Button(this).apply {
        text = label
        textSize = 10f
        setOnClickListener { action() }
    }
    private fun weightParams() = LinearLayout.LayoutParams(0, dp(44), 1f).apply {
        setMargins(2, 3, 2, 5)
    }
    private fun loadAddress() {
        val value = address.text.toString().trim()
        if (!value.startsWith("https://")) {
            Toast.makeText(this, "HTTPS URL required", Toast.LENGTH_SHORT).show()
            return
        }
        web.loadUrl(value)
    }
    private fun record(type: String, url: String, method: String = "", headers: JSONObject = JSONObject()) {
        runOnUiThread {
            val event = JSONObject().put("time", timeFormat.format(Date()))
                .put("type", type).put("url", url).put("method", method).put("headers", headers)
            synchronized(events) {
                events.add(event)
                if (events.size > 400) events.removeAt(0)
            }
            refreshLog()
        }
    }
    private fun refreshLog() {
        val snapshot = synchronized(events) { events.toList() }
        logView.text = snapshot.takeLast(45).joinToString("\n") {
            "${it.optString("time")}  ${it.optString("type")}\n${it.optString("method")} ${it.optString("url")}"
        }
    }
    private fun redactUrl(raw: String): String = try {
        val uri = android.net.Uri.parse(raw)
        val builder = uri.buildUpon().clearQuery()
        uri.queryParameterNames.forEach { name ->
            val sensitive = name.lowercase(Locale.ROOT).let {
                it.contains("token") || it.contains("key") || it.contains("auth") ||
                    it.contains("sig") || it.contains("secret") || it.contains("pass")
            }
            builder.appendQueryParameter(name, if (sensitive) "[REDACTED]" else uri.getQueryParameter(name))
        }
        builder.build().toString()
    } catch (_: Exception) { raw }
    private fun copyDiagnostics() {
        val json = JSONArray()
        synchronized(events) { events.forEach { json.put(it) } }
        val manager = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        manager.setPrimaryClip(ClipData.newPlainText("Yozora Bridge diagnostics", json.toString(2)))
        Toast.makeText(this, "Diagnostics copied (sensitive query values redacted)", Toast.LENGTH_LONG).show()
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    override fun onDestroy() {
        web.stopLoading()
        web.destroy()
        super.onDestroy()
    }
}
