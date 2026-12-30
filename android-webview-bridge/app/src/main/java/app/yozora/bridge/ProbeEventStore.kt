package app.yozora.bridge

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONObject
import java.util.UUID

data class ProbeEventBatch(
    val id: String,
    val events: List<JSONObject>
)

/**
 * Durable local outbox for probe evidence.
 *
 * A batch ID is assigned once and retained with its events until the receiver
 * confirms the complete batch. Retrying after process death therefore reuses
 * the same ID instead of creating a new logical upload.
 */
class ProbeEventStore(
    context: Context,
    databaseName: String = "yozora_probe_outbox.db"
) : SQLiteOpenHelper(
    context.applicationContext,
    databaseName,
    null,
    1
) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE probe_events (
                event_id TEXT PRIMARY KEY NOT NULL,
                created_at INTEGER NOT NULL,
                payload TEXT NOT NULL,
                batch_id TEXT
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX probe_events_pending ON probe_events(batch_id, created_at)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Schema migrations are added explicitly; never discard captured evidence.
    }

    @Synchronized
    fun enqueue(event: JSONObject): Boolean {
        val eventId = event.optString("eventId")
        require(eventId.isNotBlank()) { "Probe event is missing eventId" }
        val values = ContentValues().apply {
            put("event_id", eventId)
            put("created_at", event.optLong("capturedAt", System.currentTimeMillis()))
            put("payload", event.toString())
        }
        val insertedRow = writableDatabase.insertWithOnConflict(
            "probe_events",
            null,
            values,
            SQLiteDatabase.CONFLICT_IGNORE
        )
        return insertedRow != -1L
    }

    /**
     * Returns the oldest pending batch, assigning a stable ID to new batches.
     * Existing assigned batches are always returned first and are never split.
     */
    @Synchronized
    fun nextBatch(limit: Int): ProbeEventBatch? {
        require(limit in 1..40) { "Batch size must be between 1 and 40" }
        val db = writableDatabase
        db.beginTransaction()
        try {
            var batchId: String? = null
            db.rawQuery(
                "SELECT batch_id FROM probe_events WHERE batch_id IS NOT NULL ORDER BY created_at, rowid LIMIT 1",
                null
            ).use { cursor ->
                if (cursor.moveToFirst()) batchId = cursor.getString(0)
            }

            if (batchId == null) {
                val eventIds = mutableListOf<String>()
                db.rawQuery(
                    "SELECT event_id FROM probe_events WHERE batch_id IS NULL ORDER BY created_at, rowid LIMIT ?",
                    arrayOf(limit.toString())
                ).use { cursor ->
                    while (cursor.moveToNext()) eventIds.add(cursor.getString(0))
                }
                if (eventIds.isEmpty()) {
                    db.setTransactionSuccessful()
                    return null
                }
                batchId = UUID.randomUUID().toString()
                val values = ContentValues().apply { put("batch_id", batchId) }
                eventIds.forEach { eventId ->
                    db.update("probe_events", values, "event_id = ?", arrayOf(eventId))
                }
            }

            val events = mutableListOf<JSONObject>()
            db.rawQuery(
                "SELECT payload FROM probe_events WHERE batch_id = ? ORDER BY created_at, rowid",
                arrayOf(batchId)
            ).use { cursor ->
                while (cursor.moveToNext()) {
                    events.add(JSONObject(cursor.getString(0)))
                }
            }
            db.setTransactionSuccessful()
            return ProbeEventBatch(batchId!!, events)
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun acknowledgeBatch(batchId: String): Int {
        return writableDatabase.delete("probe_events", "batch_id = ?", arrayOf(batchId))
    }

    @Synchronized
    fun pendingCount(): Int {
        readableDatabase.rawQuery("SELECT COUNT(*) FROM probe_events", null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }
}
