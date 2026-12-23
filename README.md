# Inspector 0.1.39 — export failure diagnostics

Baseline: supplied `spicychat-inspector-v0.1.38-followup-chrome.zip` and its dev tests. GitHub main was 0.1.37 at source inspection. The Chrome ZIP contains the full updated extension; the cumulative changed-files ZIP includes all replacements from the prior 0.1.38 follow-up archive plus this update. No deletions. Tests are separate. No GitHub, QoL or APK changes.

## Run

- `node export-failure-039.test.cjs <extension-dir> [spicychat-inspector-2026-12-18T05-12-17-789Z.json.gz]`
- `node inspector-038-followup.test.cjs <extension-dir>`
- `node toolkit-stats.test.cjs <extension-dir>/diagnostic-generation-research.js`
- `node toolkit-followup.test.cjs <extension-dir>/diagnostic-generation-research.js`
- `node lore-editor.test.cjs <extension-dir>`
- `node --check` each extension JS file.

Results: 18 export regression groups passed, including the actual 13,090-event recording (12,943 projected events) and the real summary formatter with mocked DOM insertion. All four earlier Node regression suites passed. The prior source-version test now uses the current exporter version rather than a fixed 0.1.38 manifest. Existing real-Chromium DOM tests could not run because Chromium's executable is missing. The Toolkit DOM harness was not rerun (it also requires BeautifulSoup and the earlier saved HTML fixture). Installed Chrome/Firefox verification remains pending.

## Replay evidence

- Actual Speed interruption: `session-changed`, HTTP 200, history page 2, limit 200, retry 0, 601 of 4,209 conversations, 600 staged, 0 verified ZIP parts/conversations, no retry. Dedicated event #3788856; failed outlier #3788857; interruption boundary #3788867. Same document/tab successful token endpoint response #3788853 occurred 109 ms before the failed outlier ended. Identity and token rotation are unverified. No authentication/bearer material copied.
- All three observed single-chat failures (#3795558, #3795594, #3795602) classified checkpoint-preflight with pages 0, HTTP 0, action get. No file operation-end or clipboard receipt observed in this recording. Native Android app-private receipts and OS exit reasons cannot be established from Inspector's page traces.
- Unchanged full projection event count, network response count, long-task count and duration. Retained historical producer stamps stay at 0.1.38; re-export with current version 0.1.39 preserves provenance.

## Summary fields

- `researchExport.runDiagnostics.retainedSpeedFailures` — independent retained marker inventory; no assumed run when startup is absent. Counts overlap the per-run fields.
- `recent[*].structured.speedFailureEvidence`, `recentNonCompletedRuns[*].speedFailureEvidence` — history and discovery failures, explicit interruptions/cancellations, recent original-event references, operation association and token-endpoint observations. The existing `recentFailureOutliers` is enriched only for unique same-time, same-scope, non-retried matching failures. Missing timestamps, overlapping runs, duplicate/conflicting identities and unmatched events stay explicit. The token response observation is temporal, not proof of a token rotation or account change. `reportedVerifiedConversationsSource` is present when an accepted explicit terminal supplies a previously unavailable count.
- `qolChatExportEvidence` schema 3 — stages, failureStages, recentFailures with local event IDs, separate files/clipboard counters, outputReceiptCoverage, recentOutputReceipts. Field labels are based on explicit producer events; broad file-pipeline errors have unknown substage. A verified active chain and a verified local file are distinct.
- No change to collection of Android OS logs or QoL/Inspector integration. If QoL later emits verified same-account token-transition and recovery-result fields or APK-native output receipts, define a fixed categorical schema with the producer before introducing an Inspector parser. This release reports only existing observations.

Load the full extension or replace the cumulative changed files, reload Inspector and then reload any SpicyChat tabs used for live capture so producer stamps agree. Existing retained events need not be cleared. Open the Inspector overview or export the retained recording once to see the revised analysis. Report-only changes operate on retained data. No injected export actions, automatic retries, authorization changes, storage writes or extra runtime probes.

---

# Inspector 0.1.38 — December 16 follow-up

Baseline: supplied `spicychat-inspector-v0.1.38-chrome.zip`. The cumulative replacement archive is relative to the original supplied v0.1.37 Chrome build. The manifest stays 0.1.38. No deletions. No Toolkit or GitHub modifications.

Source-backed rendering contract: OnyxMizuna/SAI-Toolkit `main` manifest 1.3.5, `content.js` blob `9d22d51509d1a7ad10f23c88bd6683ce3ba4211c`, function `generationDisplayLines`. Labels Tokens (configured maximum), Temp, Top P and Top K; compact display is four numeric values separated by ` | `. Model may be a separate unlabelled line; ambiguous model-only content remains unknown. Preserve actual output-count and duration witnesses from legacy formats. No raw values or model text from DOM retained in this classifier.

Run:
- `node inspector-038-followup.test.cjs <extension-dir> [counter-recording.json.gz] [desktop-recording.json.gz]`
- `node toolkit-stats.test.cjs <extension-dir>/diagnostic-generation-research.js`
- `node toolkit-followup.test.cjs <extension-dir>/diagnostic-generation-research.js`
- `python test_toolkit_dom.py <extension-dir> <saved-counter-html> [original-counter-recording.json.gz]`
- `node lore-editor.test.cjs <extension-dir> [december-16-recording.json.gz]`
- `python test_lore_editor_dom.py <extension-dir>`
- `node --check` all extension JS files.

Historical replay: 71,124 Counter and 57,981 desktop retained records. Toolkit: 3,848 legacy observations, 2,000 exact native and 1,976 exact QoL joins. 3,043 of 3,239 absent observations were hidden (93.95%). Historical classifications cannot be reconstructed from field-only observations; all remain legacy, no retroactive correction. 969 content/bridge and 969 bridge/receipt mismatch rows (overlapping relationships, not 1,938 unique rows), latest comparable rows agree. Desktop: 43 unavailable route scopes, 42 attributed to QoL 0.3.29, one to 0.3.30; original missing/redacted origin unknowable from retained nulls. No scope acceptance change. Counter mean measured callback wall time 0.240 ms under v0.1.37 (1,674 callbacks), 1.339 ms under v0.1.38 (12,935 callbacks); not controlled CPU comparison. New timing counters are absent historically; no claim of live speedup.

New evidence: `generationResearch.toolkit.observationContext`, `classificationRevisions`, `lateVisibleStates`, `transitionContext`; `captureHealth.toolkitObserver`; `diagnosticConsistencyWarnings` (runtime-source-mismatch relationships, status historical-only/latest-mismatch/latest-mixed/latest-unknown); `qolRoutePerformance.unavailableOrigins`, `rejectionsByVersion`. Full export runtime warnings use the existing exact raw-row collector, not the lossy projection. Visible 8-second witness uses existing scheduled generation followups; late/skipped/coalesced followups, capture-disabled mode and unmounted messages may have no witness. Hidden and early observations are not confirmed failures; Toolkit private processing and persistence remain unobservable. Toolkit v1.3.5 initializes on visibility return according to source; no inference that every hidden observation was deferred.

Offline tests use real Chromium DOM mutations and synthetic Toolkit markup. The original HTML's 25 ID-only containers remain correctly classified. Full installed-extension/live performance, Firefox, repository CI and real Lorebook-import verification are still pending. Existing recording can be retained; clear only for a clean controlled benchmark if desired.

---

# Inspector v0.1.38 — Toolkit follow-up

Baseline: cumulative uploaded v0.1.37 Lorebook Chrome package. Replacement archive is cumulative relative to original v0.1.37 Chrome package; full Chrome package contains the existing Lorebook and Toolkit improvements. No removed files. Version synchronized.

## Run
- `node toolkit-followup.test.cjs <extension-dir>/diagnostic-generation-research.js`
- Run the earlier regression commands below. Updated Toolkit Chromium harness checks direct same-batch stats replacement, unchanged-state deduplication, removal/reinsertion, inference field validity and the exact native/QoL joins against the original HTML and Counter recording.

## Report
`generationResearch.toolkit.eventMatches`, `inferenceCounts`, `recentEmissions` (100), `recentEventAnomalies` (50), `transitions`, `recentTransitions` (100), `recentAffected` (100). `toolkitQolGenerationEvidence` is projected in the existing compact QoL export path. Inference settings report only fixed keys and absent/valid/invalid/mixed, with legacy unknown separate. Broad numeric validity is not native policy validation. History-load events do not add inference maps. Native response receipt time, observer timestamp, QoL event timestamps, and lifecycle times are distinct clocks/evidence; equal timestamps do not establish ordering. Page IDs identify Inspector instances, not guaranteed document changes. A same-page event is not evidence of Toolkit content-script processing, storage, or success. Missing retained matches, cross-transport duplicate candidates and different-instance transitions are not proof of failures. Unknown/unreadable payloads and sampling limits are explicit. Direct-node counters do not infer every intermediate DOM state.

Actual 94135/94136 payloads and Toolkit IndexedDB are not part of the supplied source materials; tests simulate comparable event/DOM states, not a reproduction of the actual write failure. The original 25 historical messages all join to both native and QoL evidence. Live installed-extension, Firefox and full repository CI verification remain pending. No new permissions, requests, polling, observer instances, raw event retention, or private storage access. GitHub untouched.

---

# Inspector 0.1.37 — Lorebook lifecycle and Toolkit regression tests

Baseline: uploaded `spicychat-inspector-v0.1.37-toolkit-stats-chrome.zip`.
Three modified files relative to that build: content.js, inspector.js, CHANGELOG.md.
The cumulative replacement package also includes diagnostic-generation-research.js from the earlier Toolkit changes. No files deleted. No version bump.

## Run

- `node lore-editor.test.cjs <extension-dir> [december-16-recording.json.gz]`
- `python test_lore_editor_dom.py <extension-dir>` (Playwright + Chromium)
- `node toolkit-stats.test.cjs <extension-dir>/diagnostic-generation-research.js`
- `python test_toolkit_dom.py <extension-dir> <saved-counter-html> [counter-recording.json.gz]` (Playwright, Chromium, BeautifulSoup, lxml)
- `node --check` each extension JS file.

## Evidence

December 16 replay: 81,892 events, 362 import-form observations, 48 active visible and 33 active hidden samples, including 17 hidden with QoL pause marker. Legacy sample descriptors: 459 direct control additions, 613 removals; top-pattern evidence: 2,007 expansion class writes. 730 legacy batches with evidence. Dedicated observation count zero because the new capture did not exist in the recording.
12 existing terminal groups retained: 11 agreeing pairs, one disagreement (summary not-started, operation interrupted; offset 0 ms; reported 3 processed, 3 remaining). No causal or completion inference.

## Live verification

Load the cumulative update or complete Chrome build. Open an entry, switch tabs away and back; compare editor lifecycle samples and same-editor epoch transitions. Start or resume a legitimate import in a background tab; review hidden samples and terminal pairs. Use the existing Generation Research Toolkit report after generation/regeneration when available. No need to clear recordings. Existing raw recordings are not retroactively changed. The analysis report exposes `lorebookImportResearch.editorLifecycle` and `terminalResearch.terminalPairStatusCounts` / `recentConflictingTerminalPairs`.

Limits: exact direct-node observations only within existing mutation record and node limits; not all subtree removals, no continuous measurement, class writes not necessarily toggles. DOM shape outside fixture and live visibility scheduling require verification. Historical sampled and dedicated counts overlap; never sum. No independent native write or job execution proof. Offline harnesses stub emit and exercise the actual source blocks with real DOM mutations; not installed-extension end-to-end tests. No private field values retained by the new witness. No new polling, observer instance, network request or permission. No changes to QoL/Toolkit behavior.

### Shared scanner diagnostics (0.1.40)
See [SCANNER-DIAGNOSTICS.md](SCANNER-DIAGNOSTICS.md) for QoL producer integration, legacy reporting limits, and validation.
