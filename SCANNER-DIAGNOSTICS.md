# Shared scanner diagnostic contract (Inspector 0.1.40)

Inspector is a passive consumer of the existing QoL diagnostic v2 channel. No new network requests, scanner jobs, account lookups, private payload reads, or telemetry uploads are added. Existing tracing permission remains required.

## QoL producer integration

Each event uses `feature: "shared-scanner"`, a `type` from the table, and `scannerSchema: 1` in the diagnostic payload. Continue to send `shared-scanner-running` and `shared-scanner-waiting` with cumulative requests/completed/pending until older versions have migrated. Use native timestamps and increasing backgroundSeq with source "background" for background forwarding; every retransmission of the same event must retain these fields and identical payload. Use a local numeric runOrdinal within the producer lifetime, never an account/conversation ID, and optional sliceOrdinal/requestOrdinal. Run segments are reported within receiving documents, not magically joined across navigation/restarts.

| Event type | Useful fields |
|---|---|
| scanner-run-start | runOrdinal, mode |
| scanner-slice-end | runOrdinal, sliceOrdinal, durationMs, requestBudget, requests, completed, pending |
| scanner-request-end | runOrdinal, sliceOrdinal, requestOrdinal, task, endpointClass, status, outcome, requestMs, queueMs, retries, rows, bytes, cacheHits, cacheMisses, reused, duplicates |
| scanner-cache-end | runOrdinal, task, durationMs, cacheHits, cacheMisses, reused, duplicates (per-batch deltas, no HTTP attempt) |
| scanner-wait | runOrdinal, reason, plannedWaitMs, actualWaitMs |
| scanner-task-end | runOrdinal, task, outcome, durationMs, rows, uniqueBots |
| scanner-checkpoint-end | runOrdinal, task, outcome, checkpointMs, changedRecords, bytes |
| scanner-candidate-end | runOrdinal, task, durationMs, candidates, uniqueBots |
| scanner-ranking-end | runOrdinal, rankMs, recommendations |
| scanner-first-recommendations | runOrdinal, firstRecommendationMs, recommendations |
| scanner-sync-end | runOrdinal, outcome, syncMs, firstSyncMs, changedRecords, bytes |
| scanner-run-end | runOrdinal, outcome, elapsedMs, requests, completed, pending |

Emit request-end once for each actual attempt; request counters on these rows are per-attempt deltas, not totals. Use zero for a measured zero and omit unknown numbers. When retrying emit separate attempts. Cache-only lookups should not be represented as HTTP attempts; emit scanner-cache-end batches with disjoint cache-only deltas, or attach only actual request-related cache deltas to request events. First-recommendation timing starts at enabling/manual start and ends at first useful personalized cards rendered, not just candidate discovery. First-sync timing ends at a successful first acknowledged encrypted sync. Capture actual wait separately from planned wait. Emit one terminal when possible; an absent terminal remains unknown. No descriptions, names, keywords, profile contents, tokens, URLs, raw errors, IDs, message data or request/response bodies in scanner telemetry.

Allowed task labels: inventory, favorites, collections, reviews, metadata, deep-history, candidate-discovery, ranking, sync, account-verification.
Allowed modes: quick, manual, complete, idle, background, custom, receive-only.
Allowed outcomes: ok, completed, failed, cancelled, paused, partial, skipped, retry, unavailable.
Allowed waiting reasons: slice-budget, idle-delay, rate-limit, resource-pressure, generation, research-export, protected-tab, session-changed, offline, user-pause, checkpoint, backoff, scheduler, unknown.
Allowed endpoint classes: inventory, favorites, collections, public-metadata, history, account, archive-public, encrypted-sync, other.

Inspector reports legacy per-document observed counter deltas, request/min and wait-marker spacing. Detailed reports include attempt counts, status distribution, per-task request/queue p50/p95/max, explicit wait reasons and timings, checkpoint and rank/sync time, cache/reuse counts, and first result measurements. Timing totals can overlap. Legacy wait-marker intervals are not actual wait time. A missing terminal does not establish failure. Cross-document forwarding duplicates are collapsed if producer sequence/time and payload agree; conflicting identities are excluded.

## Further optimization diagnostics

The overview ranks accepted route-step wall-time/call counters and reports DOM patterns and retained event volume. Cumulative visit counters may cover earlier work than the retained raw records. Hidden My Chats batches target 2 seconds instead of 500 ms when not in high-detail mode, retain counts and bounded pattern examples, and flush on visibility/departure/route boundaries. Foreground, chat and high-detail capture keep 500 ms targets. Actual scheduled delay can exceed the target. Live browser timing and the new QoL producer contract still require verification.

## Suggested producer tests

- Quick onboarding from existing cache, partial sync, cold cache.
- Adaptive manual scanner, pause/resume, rate-limit backoff, account changes.
- One request-end per real attempt, no duplicate counters from forwarded copies.
- Time-to-first cards and partial encrypted sync even with deep history still pending.
- No private data in events. Verify using Inspector 0.1.40 and a fresh capture.
