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
        val bridgeSignals = java.util.concurrent.CountDownLatch(2)
        lateinit var host: android.view.ViewGroup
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

        fun addTestBridge(webView: android.webkit.WebView, id: String) {
            webView.addJavascriptInterface(object {
                @android.webkit.JavascriptInterface
                fun signal(value: String) {
                    bridgeEvents.add("$id:$value")
                    bridgeSignals.countDown()
                }
            }, "ProbeTest")
        }

        scenario.onActivity { activity ->
            // Reuse the browser's real WebView as tab A. Launching two extra
            // WebViews alongside MainActivity's own WebView overloaded the
            // software-rendered CI emulator before either fixture could load.
            val field = MainActivity::class.java.getDeclaredField("web")
            field.isAccessible = true
            tabA = field.get(activity) as android.webkit.WebView
            host = tabA.parent as? android.view.ViewGroup
                ?: throw IllegalStateException("Main browser WebView has no parent")
            addTestBridge(tabA, "A")
            tabA.visibility = android.view.View.VISIBLE

            tabB = android.webkit.WebView(activity).apply {
                settings.javaScriptEnabled = true
                addTestBridge(this, "B")
            }
            tabB.visibility = android.view.View.GONE
            host.addView(tabB, android.view.ViewGroup.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                android.view.ViewGroup.LayoutParams.MATCH_PARENT
            ))
            tabA.loadDataWithBaseURL("https://tab-a.test/", fixture("A"), "text/html", "UTF-8", null)
        }

        try {
            awaitPageReady(tabA, "A")
            instrumentation.runOnMainSync {
                tabB.loadDataWithBaseURL("https://tab-b.test/", fixture("B"), "text/html", "UTF-8", null)
            }
            awaitPageReady(tabB, "B")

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
                host.addView(tabA, android.view.ViewGroup.LayoutParams(
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT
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
                tabB.stopLoading()
                tabA.stopLoading()
                host.removeView(tabB)
            }
            scenario.close()
        }
    }

    private fun awaitPageReady(webView: android.webkit.WebView, label: String) {
        val deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(20)
        var lastState = ""
        while (System.nanoTime() < deadline) {
            lastState = evaluate(webView, "document.readyState + '|' + (window.tabMarker || 'missing')")
            if (lastState == "complete|$label") return
            Thread.sleep(250)
        }
        throw AssertionError("Tab $label did not become ready; last JavaScript state=$lastState")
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
