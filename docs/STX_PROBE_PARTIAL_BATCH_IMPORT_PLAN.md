# STX Probe Partial-Batch Import Reliability Plan

Date: 2027-01-01
Upstream: PR #37 head `2aff0f91170ed6d911f4cbcc5d9dab0111c6b91b`

## Reported failure

The Lab reported a specific batch failure:

`stage: analysis · providerData is not defined`

The connector had already imported the batch's request/resource/finding records and event records, but the subsequent analysis renderer threw a ReferenceError. Because the same try/catch covered persistence, analysis, and UI rendering, the connector withheld the receiver ACK. The inbox therefore continued to show the batch as pending even though the raw evidence had been durably stored. The same batch was retried on the next poll.

## Bounded fix

1. Add the workspace ID to evidence-intelligence reports and use `report.workspaceId` in the provider detail renderer. Remove the undefined `providerData` reference.
2. Separate the durable import stage from optional analysis and rendering. A batch is ACK-eligible only after `importBatch` has completed its workspace record and event persistence. Analysis/render errors must be reported separately and must not reclassify already-persisted evidence as undelivered.
3. Track successful, failed, and analysis-pending batches independently. Never let a later successful batch overwrite a failed batch's status. Show a truthful partial-sync status with the number of batches still pending and the failing stage.
4. Preserve retry behavior for actual import/persistence failures. Do not ACK a batch whose workspace evidence persistence failed.
5. Add regression tests for report workspace identity and for analysis/render failure not blocking ACK eligibility after durable import.

## Acceptance criteria

- The exact `providerData is not defined` failure is eliminated.
- A batch with successful durable import is acknowledged even if optional analysis or UI rendering fails.
- A batch whose import/persistence fails remains unacknowledged and is retried.
- When some batches succeed and others fail, the Lab reports partial sync and the remaining pending count instead of showing full success.
- Duplicate retries do not create duplicate evidence records.
- Existing receiver idempotency, redaction, workspace scoping, and real-device pairing behavior remain unchanged.

## Out of scope

No Android capture-policy changes, no event dropping, no receiver storage redesign, no production deployment, no merge, and no workspace reset.
