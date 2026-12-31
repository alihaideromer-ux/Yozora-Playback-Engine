package app.yozora.bridge

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import android.content.Context
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class ProbeEventStoreTest {
    @Test
    fun pendingBatchSurvivesStoreRecreationAndOnlyAcknowledgedBatchIsRemoved() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val databaseName = "probe-outbox-test-" + UUID.randomUUID().toString() + ".db"
        var store = ProbeEventStore(context, databaseName)

        try {
            repeat(8) { index ->
                store.enqueue(
                    JSONObject()
                        .put("eventId", "synthetic-event-" + (index + 1))
                        .put("capturedAt", index + 1L)
                        .put("sessionId", "synthetic-session")
                        .put("type", "SYNTHETIC_TEST")
                )
            }

            assertEquals(8, store.pendingCount())
            val originalBatch = requireNotNull(store.nextBatch(6))
            assertEquals(6, originalBatch.events.size)
            val originalIds = originalBatch.events.map { it.getString("eventId") }

            // Reopening the database simulates process teardown/recreation.
            store.close()
            store = ProbeEventStore(context, databaseName)
            val recoveredBatch = requireNotNull(store.nextBatch(6))
            assertEquals(originalBatch.id, recoveredBatch.id)
            assertEquals(originalIds, recoveredBatch.events.map { it.getString("eventId") })
            assertEquals(8, store.pendingCount())

            assertEquals(6, store.acknowledgeBatch(recoveredBatch.id))
            assertEquals(2, store.pendingCount())

            val remainingBatch = requireNotNull(store.nextBatch(6))
            assertEquals(2, remainingBatch.events.size)
            assertNotEquals(recoveredBatch.id, remainingBatch.id)
        } finally {
            store.close()
            context.deleteDatabase(databaseName)
        }
    }
}

@RunWith(AndroidJUnit4::class)
class ProbeTabFeasibilityTest {
    @Test
    fun switchingTwoWebViewsPreservesPageStateAndCaptureAttribution() {
        val instrumentation = androidx.test.platform.app.InstrumentationRegistry.getInstrumentation()
        val scenario = androidx.test.core.app.ActivityScenario.launch(MainActivity::class.java)
        val bridgeEvents = java.util.Collections.synchronizedList(mutableListOf<String>())
        val pageAReady = java.util.concurrent.CountDownLatch(1)
        val pageBReady = java.util.concurrent.CountDownLatch(1)
        val bridgeSignals = java.util.concurrent.CountDownLatch(2)
        lateinit var host: android.widget.FrameLayout
        lateinit var tabA: android.webkit.WebView
        lateinit var tabB: android.webkit.WebView

        fun fixture(label: String) = """
            <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>body{height:2400px;font-family:sans-serif}</style></head>
            <body><h1>$label</h1><script>
            window.tabMarker = '$label';
            window.backgroundTicks = 0;
            window.tickTimer = setInterval(function(){ window.backgroundTicks++; }, 100);
            </script></body></html>
        """.trimIndent()

        scenario.onActivity { activity ->
            host = android.widget.FrameLayout(activity)
            activity.addContentView(
                host,
                android.widget.FrameLayout.LayoutParams(
                    android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                    android.widget.FrameLayout.LayoutParams.MATCH_PARENT
                )
            )

            fun createTab(id: String, ready: java.util.concurrent.CountDownLatch): android.webkit.WebView {
                return android.webkit.WebView(activity).apply {
                    settings.javaScriptEnabled = true
                    addJavascriptInterface(object {
                        @android.webkit.JavascriptInterface
                        fun signal(value: String) {
                            bridgeEvents.add("$id:$value")
                            bridgeSignals.countDown()
                        }
                    }, "ProbeTest")
                    webViewClient = object : android.webkit.WebViewClient() {
                        override fun onPageFinished(view: android.webkit.WebView?, url: String?) {
                            ready.countDown()
                        }
                    }
                }
            }

            tabA = createTab("A", pageAReady)
            tabB = createTab("B", pageBReady)
            host.addView(tabA, android.widget.FrameLayout.LayoutParams(
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT
            ))
            tabB.visibility = android.view.View.GONE
            host.addView(tabB, android.widget.FrameLayout.LayoutParams(
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                android.widget.FrameLayout.LayoutParams.MATCH_PARENT
            ))
            tabA.loadDataWithBaseURL("https://tab-a.test/", fixture("A"), "text/html", "UTF-8", null)
            tabB.loadDataWithBaseURL("https://tab-b.test/", fixture("B"), "text/html", "UTF-8", null)
        }

        try {
            assertTrue("Tab A did not finish loading", pageAReady.await(10, java.util.concurrent.TimeUnit.SECONDS))
            assertTrue("Tab B did not finish loading", pageBReady.await(10, java.util.concurrent.TimeUnit.SECONDS))

            evaluate(tabA, "window.tabMarker='A-preserved'; window.scrollTo(0,420); 'ready'")
            evaluate(tabB, "window.tabMarker='B-preserved'; window.scrollTo(0,760); 'ready'")
            val ticksBeforeSwitch = evaluate(tabA, "window.backgroundTicks").toIntOrNull() ?: 0

            instrumentation.runOnMainSync {
                host.removeView(tabA)
                tabB.visibility = android.view.View.VISIBLE
            }
            Thread.sleep(500)
            val ticksWhileDetached = evaluate(tabA, "window.backgroundTicks").toIntOrNull() ?: 0
            instrumentation.runOnMainSync {
                host.removeView(tabB)
                host.addView(tabA, android.widget.FrameLayout.LayoutParams(
                    android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
                    android.widget.FrameLayout.LayoutParams.MATCH_PARENT
                ))
            }

            val stateA = evaluate(tabA, "window.tabMarker + '|' + Math.round(window.scrollY)")
            val stateB = evaluate(tabB, "window.tabMarker + '|' + Math.round(window.scrollY)")
            assertTrue("Tab A state was lost: $stateA", stateA.contains("A-preserved"))
            assertTrue("Tab B state was lost: $stateB", stateB.contains("B-preserved"))
            assertTrue("Tab A scroll position was not retained: $stateA", (stateA.substringAfter("|").toIntOrNull() ?: 0) > 300)
            assertTrue("Tab B scroll position was not retained: $stateB", (stateB.substringAfter("|").toIntOrNull() ?: 0) > 600)

            evaluate(tabA, "window.ProbeTest.signal('capture')")
            evaluate(tabB, "window.ProbeTest.signal('capture')")
            assertTrue("Bridge signals were not received", bridgeSignals.await(5, java.util.concurrent.TimeUnit.SECONDS))
            assertEquals(setOf("A:capture", "B:capture"), bridgeEvents.toSet())

            android.util.Log.i(
                "ProbeTabFeasibility",
                "background WebView timer advanced while detached=${ticksWhileDetached > ticksBeforeSwitch}; before=$ticksBeforeSwitch detached=$ticksWhileDetached"
            )
        } finally {
            instrumentation.runOnMainSync {
                tabA.stopLoading()
                tabB.stopLoading()
                host.removeView(tabA)
                host.removeView(tabB)
                tabA.destroy()
                tabB.destroy()
            }
            scenario.close()
        }
    }

    private fun evaluate(webView: android.webkit.WebView, script: String): String {
        val instrumentation = androidx.test.platform.app.InstrumentationRegistry.getInstrumentation()
        val latch = java.util.concurrent.CountDownLatch(1)
        val result = java.util.concurrent.atomic.AtomicReference("")
        instrumentation.runOnMainSync {
            webView.evaluateJavascript(script) {
                result.set(it.orEmpty().trim('"'))
                latch.countDown()
            }
        }
        assertTrue("JavaScript evaluation timed out", latch.await(5, java.util.concurrent.TimeUnit.SECONDS))
        return result.get()
    }
}

