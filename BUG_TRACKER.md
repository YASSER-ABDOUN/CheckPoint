# Checkpoint 0.3.0 regression ledger

The finding describes the audited 0.2 behavior. Automated coverage is scoped to the evidence in the final column. An implemented change still needs hands-on validation where listed. Native results are recorded in [the test report](TESTING_REPORT.md).

| ID | Observed finding | Status | Verification |
|---|---|---|---|
| 01 | Incorrect restoration status after Retry | Automated tests passed | Ledger updates only retried items. Vitest verifies that pending and cancelled entries still prevent completion. |
| 02 | Custom scope silently disables automatic saving | Automated tests passed | scope_v3 and reusable_custom_schedule cover exact references, category setup and the scheduler state. Desktop timer verification remains open. |
| 03 | Inconsistent capture scope defaults | Automated tests passed | Migration, scope and quick selection tests exercise the project default and legacy empty scopes. |
| 04 | Screenshots retained after deselection | Automated tests passed | Selection revokes render tickets. Rust rejects mismatched or privacy-blocked thumbnails. Test a delayed screenshot manually. |
| 05 | Incomplete local data deletion | Implemented | Selective deletion and protected ownership information replace blanket removal. Rotation tests check external and replaced files. Manual OS-level reset remains open. |
| 06 | Git metadata from unrelated repositories | Automated tests passed | The editor uses the closest selected repository root. git-scope.mjs checks nested, sibling and unowned files. Real worktrees need testing. |
| 07 | CP-205 Layout unconfirmed | Native validation required | Bounded stable geometry polling replaces a single delay. Win32 fixture passed. Real Revit 2026 and monitor topologies are pending. |
| 08 | Existing single-instance application detection | Native validation required | Activation observes eligible windows and reuse. Exercise actual tray-only and single-instance broker applications. |
| 09 | Multiple windows from the same application | Automated tests passed | The isolated Win32 exercise reuses two distinct same-app windows. Geometry affects matching. |
| 10 | Requested, queued and confirmed status confusion | Automated tests passed | Requests, claims and confirmations are distinct. TS ledger, host and receipt tests cover unconfirmed outcomes. |
| 11 | Cancelled resources treated as failed | Automated tests passed | Cancelled items use a separate resume path. Win32 interruption and retry fixtures passed. |
| 12 | Limited document format support | Implemented | Reviewed documents use an extended allowlist. Verify real file associations and missing handlers separately. |
| 13 | Arabic URLs and valid encoded URLs rejected | Automated tests passed | Shared URL corpus covers Arabic, IDNs, encoded spaces, auth paths and query secrets in both implementations. |
| 14 | Intentional duplicate browser tabs removed | Automated tests passed | The new browser-delivery.mjs fixture exercises the allow, same-window, profile and selected-set policies. |
| 15 | Browser restoration requests lost too early | Automated tests passed | The host retains a transfer after retrieval, rejects duplicate claims and requires individual acknowledgements. Partial cancellation and expiry have Rust fixtures. |
| 16 | Confusing integration expiration behavior | Implemented | Handshake time, capture freshness and transfer expiry are separate. Review the visible countdown after a long idle session. |
| 17 | One browser failure affects other browsers | Implemented | Browser and profile groups submit independently. Host routing and a disposable Brave run passed. Concurrent multi-browser interaction is pending. |
| 18 | Duplicate resources missing from comparisons | Automated tests passed | Comparison pairs matching occurrences individually. A duplicated tab now counts twice. |
| 19 | Browser identity missing from comparisons | Automated tests passed | Browser and profile participate in matching. Vitest distinguishes Edge and Brave. |
| 20 | Window layout differences ignored | Automated tests passed | Small placement noise is tolerated. Coordinate and state changes alter comparison results. |
| 21 | Incomplete metadata comparison | Automated tests passed | Details, tab context and editor metadata participate in comparison. Notes have explicit regression coverage. |
| 22 | Comparison limited to loaded checkpoints | Implemented | Selector searches the backend and pages by 40. Detail records load on demand. Verify archived and cross-project comparisons in the desktop. |
| 23 | Search ignores long notes | Automated tests passed | A protected full-text row replaces snippet-only matching. The long-note test includes French accents and Arabic vowel marks. |
| 24 | Home may show incomplete or empty results | Automated tests passed | Home excludes deleted and archived projects before taking recent results. deep_search verifies trash filtering. |
| 25 | Availability filters check loaded resources only | Implemented | Two workers traverse matching IDs with cancellation and progress. Unchecked rows remain unknown. Check large disconnected-drive sets on-device. |
| 26 | Automatic save failure recovery | Automated tests passed | The retry_window test verifies backoff, expiry and separation of success from last change. Real sleep and resume need separate verification. |
| 27 | Temporary backup files left behind | Automated tests passed | The temporary snapshot guard removes owned partials on early return. The fixture leaves an external file intact. Power-loss testing is pending. |
| 28 | Inconsistent export and import size limits | Automated tests passed | Encrypted format limits use shared constants and checked arithmetic. Boundary and overflow tests passed. |
| 29 | Excessive memory usage during backup | Implemented | SQLite copies stream. Portable export processes entries separately and encrypts in place. Archive decryption and preview still use memory proportional to archive size. |
| 30 | Empty checkpoints | Automated tests passed | Next and save are disabled for empty selections. The native capture guard rejects empty input. |
| 31 | AI Assistant lacks real conversation context | Automated tests passed | assistant-consent.test.tsx verifies that prior messages require a separate sharing option before entering the model request. |
| 32 | Limited offline search | Automated tests passed | Local ranking handles fuzzy, normalized multilingual and error-code terms. Revit, Arabic and French fixtures passed. |
| 33 | Insufficient AI diagnostic context | Automated tests passed | The consent fixture checks display-name attachment and the absence of private paths and keys. Review the displayed body before sending. |
| 34 | AI response timeouts | Native validation required | Different connection, first token, idle and total timers replace a single network limit. Real slow local inference and unavailable provider cases remain. |
| 35 | Delayed AI cancellation | Automated tests passed | Active async jobs are aborted. UI fixture checks that a late answer after cancellation is discarded. No live provider test. |
| 36 | AI question and response race conditions | Automated tests passed | Token and sequence checks separate review and send. The delayed prepare fixture proves edits invalidate the preview. |
