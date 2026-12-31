package app.yozora.bridge

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import android.content.Context
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID
import java.util.concurrent.Executors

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

    @Test
    fun stxRelayEndpointMatchesActiveLabReceiver() {
        assertEquals(
            "https://feat-stx-probe-connectivity.yozora-engine-pr-preview.pages.dev/api/stx-probe/",
            StxRelayConfig.RELAY_BASE
        )
    }
    @Test
    fun serialCaptureWriterPersistsBurstInOrderWithoutDroppingEvents() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val databaseName = "probe-writer-burst-" + UUID.randomUUID().toString() + ".db"
        val store = ProbeEventStore(context, databaseName)
        val writer = Executors.newSingleThreadExecutor()

        try {
            val writes = (1..100).map { index ->
                writer.submit<Boolean> {
                    store.enqueue(
                        JSONObject()
                            .put("eventId", "burst-event-" + index)
                            .put("capturedAt", index.toLong())
                            .put("sessionId", "burst-session")
                            .put("type", "SYNTHETIC_BURST")
                    )
                }
            }
            writes.forEach { assertEquals(true, it.get()) }

            assertEquals(100, store.pendingCount())
            val firstBatch = requireNotNull(store.nextBatch(40))
            assertEquals(40, firstBatch.events.size)
            assertEquals(
                (1..40).map { "burst-event-" + it },
                firstBatch.events.map { it.getString("eventId") }
            )
            assertEquals(100, store.pendingCount())
        } finally {
            writer.shutdown()
            writer.awaitTermination(5, java.util.concurrent.TimeUnit.SECONDS)
            store.close()
            context.deleteDatabase(databaseName)
        }
    }

}
