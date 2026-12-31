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
}
