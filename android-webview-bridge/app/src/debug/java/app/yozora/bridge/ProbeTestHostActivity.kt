package app.yozora.bridge

import android.app.Activity
import android.os.Bundle
import android.view.ViewGroup
import android.widget.FrameLayout

/**
 * Lightweight host used only by the debug instrumentation build.
 * Keeps browser startup, SQLite, sync workers, and the full Inspect UI
 * out of the WebView lifecycle feasibility test.
 */
class ProbeTestHostActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(FrameLayout(this).apply {
            id = android.R.id.content
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        })
    }
}
