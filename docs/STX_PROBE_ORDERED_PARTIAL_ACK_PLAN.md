# STX Probe Ordered Partial-Acknowledgement Plan

Date: 2027-01-01
Base: feat/stx-probe-connectivity-engine at 38417d8246b0919540bc80b9f1847a65bde6498f.

## Problem

The Lab receiver processes inbox batches in order. If a later batch fails to import, the current connectivity engine throws before acknowledging any earlier successful batches. Those earlier batches are already durably imported in the Lab but remain in the receiver inbox alongside the failed batch and later batches. This makes delivery appear partially complete while the pending count does not reflect the successfully completed prefix.

The previous analysis/render failure is already handled on the current connectivity-engine branch: optional analysis and rendering errors are captured separately after durable import. This change targets actual import failures and ACK progress.

## Bounded fix

1. Preserve strict inbox order. Process batches sequentially and stop at the first malformed or failed import; do not skip ahead to later batches.
2. After the successful prefix is imported, ACK only that prefix. Leave the failed batch and all later batches pending for the next poll.
3. Return explicit failed batch metadata to the Lab connector instead of throwing away the successful-prefix result.
4. Show a truthful PARTIAL SYNC status with acknowledged count, remaining pending count, and the failing batch/stage/message.
5. On the next poll, retry the failed batch first. Stable batch IDs and importer idempotency prevent duplicate evidence if the previous ACK response was lost.

## Acceptance criteria

- A failed first batch leaves the entire inbox pending.
- If batch 2 fails after batch 1 succeeds, only batch 1 is ACKed; batch 2 and all later batches remain pending.
- Retry imports batch 2 and later batches in order, without duplicating batch 1.
- ACK network failure preserves receiver retry semantics.
- Existing offline, lost-response, stable-ID, workspace, and diagnostics tests continue to pass.
- Lab UI displays partial progress and does not claim full receipt while batches remain pending.

## Out of scope

No out-of-order imports, event dropping, capture-policy changes, sender changes, receiver storage redesign, production deployment, or merge.
