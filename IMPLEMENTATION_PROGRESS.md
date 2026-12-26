# 0.3.1 · Reliability, Performance & User Experience Update

Branch development-v0.3.1 from 04b7b47648d78b05a98a9624c1639a05a377e78b. Clean initial tree. Full Git recovery bundle verified in ignored .tools. The implementation below supersedes the historical 0.3.0 notes.

## Work log
- **Baseline** Read the source, reports, guides, CI and release checks. Build, lint, 16 Vitest, 26 Rust unit and one integration test passed. Three Rust opt-in exercises omitted from baseline. No real profiles or registrations. Next, serialize migrations and protect writes.
- **Database and capture** Schema 4 records capture order. Concurrent migrations and rollback, pinning, tags and atomic purge unit fixtures passed. The integration fixture caught an unnecessary empty pins record on fresh startup. Corrected it and queued a rerun. Capture now reconciles reviewed items with scoped scan results. Next, test backup and restore paths.
- **Backup & storage** 31 native units and one isolated Windows integration passed, including safe replacement, rollback, retries, concurrent migrations and additive recovery. Empty pin state no longer leaves a record on first run. Added file vs record accounting and a fixed data-folder action. Next verify schedules and preview in the UI.
- **Restore** Separate partial placement, confirmation and explicit unconfirmed retry. Duplicate reservations now follow a transfer slot. Optional safety quick save, previous-to-current diff and stale transfer tests added. Next validate browser and editor handoffs.
- **Companions** Shared JS/Rust international URL and domain fixtures passed, as did browser delivery and native tests. Changed the VS Code flow to hand off opaque slot IDs to trusted target windows. Real multi-window interaction remains a manual check. Next verify editor paths and mixed browser batches.
- **Library** Atomic bulk status changes use the displayed revision and deletion time. Undo uses committed revisions. Recover preserves a free original slot. Clear filters, exact tags, project quick save and global trash review added. Next run build and navigation tests.
- **Preferences & assistant** Per-action global registration limited to new, quick, restore and optional assistant. Added keyboard layout fallback, settings snapshot conflict checks, atomic schedule saves and opt-out rendering. Fixed-host provider test requests the model list upon confirmation only. Next compile, measure the synthetic workload and run the visual matrix.
- **Performance & visuals** Debug benchmark covered 10–10,000 checkpoints and separate DELETE/WAL copies. At 10,000, the old 4,096-entry cache repeatedly evicted rows on consecutive scans. Raised its caps to 12,288 rows / 12 MiB of encrypted bytes. Added bounded PNG/JPEG background selection. UI smoke exposed lost focus when dismissing the assistant. Fixed Escape and added a focus assertion before Ctrl+K. Next rerun 96 layout combinations and Rust suites.
- **Verification** The expanded 96-case UI matrix passed. Added editor-window, capture merge, multilingual passphrase, keyboard and selective revocation fixtures. Added secret-buffer clearing using the already locked zeroize library, current slot retry updates and dirty settings guards. Next complete formatting, strict checks, production builds and packaging.
- **Visual review** Visual inspection of the 840×560 Arabic screenshot found that the Home heading wrapped inside words despite passing the general overflow test. Gave the heading a natural flex basis and added a one-line assertion. Also guarded stale health/compare responses. Next rerun the visual suite and rebuild with the changed assets.
- **Regression run** 22 Vitest, 34 native units, one isolated Windows integration, two opt-in performance runs, URL, browser, Git and editor-window fixtures passed. Native companion protocol tests passed on synthetic data. The revised Arabic heading was checked visually and the 96-case suite passed again. Next verify the refreshed native binary, installer versions and isolated startup before staging.
- **Native verification** Debug and release builds each reached Home twice with separate temporary profiles. The native two-window reuse, headless and cancellation exercise passed. Release, NSIS and MSI version metadata verified as 0.3.1 and current production assets confirmed. No installation, signing or remote publication. Next stage and verify the portable archive and user-facing paths.
- **Lifecycle review** Found that transfer receipts could accumulate after acknowledgement. Added bounded receipt retirement, inbox and preview expiry, missing ownership-marker cleanup and a queue-time permission recheck. The first verified staging set is preserved until a refreshed build is ready. Next repeat native checks and packaging.
- **Retention verification** Strict Rust checks passed. 36 unit tests and one Windows integration passed. The new cleanup fixture checked two bounded batches, active slots, one-day receipt retention and unrelated keys. Preserved all 40 files in the prior staging set under ignored .tools after digest verification. Next verify refreshed executable and the extended storage, password and assistant fixture.
- **Final Windows checks** The optimized EXE, NSIS and MSI all reported 0.3.1. Verified embedded asset names, native companion protocols, 96 layout variants with mock IPC, first launch and restart on a disposable Windows profile. Next, stage the local preview and verify file hashes.
- **Local delivery** Verified all 36 portable files by extracting the final ZIP and comparing their hashes. Verified SHA-256 for both installers and the ZIP in release/0.3.1. Final Windows startup reached Home in 3.096 s and 1.769 s including UI Automation polling. See PERFORMANCE_REPORT.md for both release runs. git diff --check passed. Changes remain local and uncommitted on development-v0.3.1. No signing or push. Next, validate the installer lifecycle with a synthetic 0.3.0 library in a disposable Windows account, then test live extension handoff and the other native targets per IMPLEMENTATION_REPORT.md.

# Checkpoint 0.3.0 work log
2026-12-25 • Baseline b72a9219297d51875495121be676dc1560780285. Clean tree. The previous delivery remains under release/0.2.0.

- [x] Stage 1 Audit and reproduce existing bugs.
- [x] Stage 2 Fix restoration, capture and data reliability.
- [x] Stage 3 Fix browser and VS Code integrations.
- [x] Stage 4 Extract platform-specific architecture.
- [x] Stage 5 Implement Linux and macOS integrations.
- [x] Stage 6 Build the Glassmorphism design system.
- [x] Stage 7 Redesign application screens.
- [x] Stage 8 Implement the floating AI Assistant.
- [x] Stage 9 Optimize performance and accessibility.
- [x] Stage 10 Windows test run and local distribution preparation. Native platform release gates remain open.

## Glass theme follow-up

- Extended the shared materials to the complete desktop UI, including project and timeline views, onboarding, settings, dialogs, popovers, notifications and the floating assistant. Added five localized appearance previews and a bundled, scalable background.
- Corrected grid menu clipping, isolated mixed-direction project names and dates, and removed the delayed transparency change on the assistant button. Preferences and storage formats are unchanged.
- The refreshed preview uses `release/0.3.0-glass` to preserve the first delivery. See [verification](TESTING_REPORT.md).

## Coverage
- PHASE 0 — AUDIT AND DEVELOPMENT WORKFLOW — Completed
- PHASE 1 — FIX ALL IDENTIFIED BUGS — In progress, see the 36 individual results
- PHASE 2 — CROSS-PLATFORM ARCHITECTURE — Implemented
- PHASE 3 — WINDOWS SUPPORT — Automated tests passed on x64 fixtures, native application checks remain
- PHASE 4 — LINUX SUPPORT — Native validation required
- PHASE 5 — macOS SUPPORT — Native validation required
- PHASE 6 — CROSS-PLATFORM DATA AND MIGRATIONS — Automated tests passed on the Windows fixtures, manual cross-OS imports pending
- PHASE 7 — COMPLETE GLASSMORPHISM FRONTEND REDESIGN — Automated tests passed
- PHASE 8 — NEW APPLICATION SHELL — Automated tests passed
- PHASE 9 — FLOATING AI ASSISTANT — Automated tests passed
- PHASE 10 — AI ASSISTANT INTELLIGENCE — Implemented, real provider validation required
- PHASE 11 — MOTION AND MICRO-INTERACTIONS — Implemented
- PHASE 12 — PERFORMANCE AND LOW-END HARDWARE — In progress, see the measured results
- PHASE 13 — INTERNATIONALIZATION AND ACCESSIBILITY — Automated tests passed on the language matrix, assistive technology review pending
- PHASE 14 — CODE QUALITY AND MAINTAINABILITY — Implemented
- PHASE 15 — TESTING — In progress, unavailable native environments are documented
- PHASE 16 — CROSS-PLATFORM CI AND DISTRIBUTION — Implemented, runner validation required
- PHASE 17 — VERSION AND DOCUMENTATION — Implemented

### Stage 1
Reviewed the existing guides and reports, Tauri entry points, capability boundaries, data model, migration scripts, platform APIs, native messages, assistant, UI and tests. The 0.2.0 frontend baseline passed 9 tests. Code inspection reproduces state reset on retry, divergent scope defaults, unbound screenshots, early transfer consumption, partial catalog filtering and global AI cancellation. See BUG_TRACKER.md for individual checks. Use isolated fixtures. No signing, publication or push.

### Stage 2
Added a revision-checked restore ledger, bounded Win32 placement checks, project defaults, thumbnail validation, schedule state and selective cleanup. Windows Rust run passed 15 tests with 3 explicit opt-in cases. TypeScript found a missing Phase import, now corrected. Live application validation remains separate.

### Stage 3
Added scoped editor metadata, shared URL fixtures, explicit recipient validation and durable per-item acknowledgements. URL corpus passed Node and Rust. 17 Rust tests passed, 3 opt-in. Fixed a misplaced hook reported by the TypeScript build.

### Stage 4
Target-specific builds now select a shared Rust command boundary and OS capabilities. Windows cargo check --tests and production frontend build passed. Replaced WinHTTP with fixed, cancellable requests and separate timeouts.

### Stage 5
Added native X11/GIO and NSWorkspace/AX adapters, Keychain and Secret Service, local registrations and package targets. Native Unix compilation needs OS runners. Isolated Win32 restore passed. The opt-in synthetic test measured 69.6 ms for page one versus 4.96 s for legacy full loading before the new search table.

### Stage 6
Glass and solid material tokens, system appearance, adaptive contrast, density, blur and text settings added. Production build passed. Visual review follows.

### Stage 7
Library filtering now precedes paging. Search and comparison use metadata and protected full notes. Two workers check availability. Windows suite passed 18 tests including encrypted deep search, and frontend passed 9. Clippy flagged adjacent if statements before formatting.

### Stage 8
Replaced the dedicated assistant page with an accessible panel. Included editable conversation limits, explicit context and report consent, cancellation, provider preview and offline matching. Browser smoke passed 72 size, theme and locale combinations. First visual review found a duplicate recent heading and an ambiguous Next label, both adjusted.

### Stage 9
All 15 Vitest tests passed after including tests/*.test.ts. Isolated browser scenarios passed at 72 combinations plus the expanded panel, reduced effects, collapsed navigation, long project name, 1,000-row fixture and delayed AI replies. Native messaging, isolated Brave and 23 default Rust tests passed. Added a performance switch, off-screen rendering containment and incremental page reuse.


### Stage 10

Built Windows x64 locally and generated both installers. An initial packaging run returned Windows error 32. Rerunning the bundle commands serially with direct output succeeded. One retry warned that the binary did not expose the bundle type marker for updater use. The final full rebuild packaged both formats without the warning. Checkpoint does not enable an updater. An isolated release host reached Home twice. The 1,000-row full-text test initially took 943.9 ms. This led to one protected row per save with sort metadata, an 8 MiB session cache and a short debounce. The new build also guards cross-OS raw stores, applies app rules after identity derivation and verifies scheduled backup ownership against content. Final test totals include 16 frontend and 27 default Rust cases, two opt-in Rust exercises, and the 72-layout browser matrix. Final benchmark timings were 92.7 ms for page one, 573.5 ms for first search and 127.9 ms for a warm query. EXE, NSIS and MSI version metadata read 0.3.0. See [tests](TESTING_REPORT.md), [platform verification](CROSS_PLATFORM_STATUS.md) and [release checklist](docs/release.md).

## Previous version
# Checkpoint 0.2.0 implementation ledger
Started 2026-12-24. Work locally on main. No user data, profiles, or remotes are test fixtures.
- [x] 0. Read application, schema, commands, extensions, permissions, tests, guides and build setup. Clean starting Git tree.
- [x] 1–3, 8. Restore, repair, approval, health and display tests.
- [x] 4, 9. Per-browser protocols, Brave Windows probe and editor context.
- [x] 5–7, 10. Scoping, queues, integrity, recovery and synthetic benchmark.
- [x] 11–13. Library, inspector, palette and responsive shell.
- [x] 14–17. Assistant, translations, privacy, diagnostics.
- [x] 18–20. Packaging, QA matrix, documentation and release report.

## Audit and decisions
V1 reads every encrypted item and embedded thumbnail on each refresh. The webview drops simultaneous rolling jobs. Project roots never constrain scans. Manual overwrites and transfers need freshness checks. Local backups have no in-product verification or safe restore. Multiple browsers share a single mailbox. The transfer queue reports success before any browser acts. The app launch loop waits only three seconds for the initial PID and ignores OS errors. Unsigned images have no separate approval. Keep hashes and require local review for changed applications. No proof of a specific Claude OS error without a fresh failure. The dashboard wastes horizontal space on decoration, dialog-only detail views lose list context, the palette lacks arrow navigation, and mixed-language errors are common. Keep the Rust/React boundary and use isolated, reversible migrations and fixtures.

## Backend checkpoint
- Transactional schema v2 and deferred DPAPI catalog. Debug fixture 100 projects, 1,000 saves, 11,000 items passed. Old full read 9.137 s, 10,799,101 bytes. First 40 summaries 178.5 ms, 265,512 bytes.
- Windows 10 headless Brave 159.1.101.68 with fresh profile and short-lived HKCU test registrations. MV3 navigator.brave true. Native echo succeeded via Google Chrome registry branch, failed with host not found under BraveSoftware. Separate app.checkpoint.brave name avoids Chrome collision. Full extension workflow pending. See https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging .
- Approval review rejected a broad shell launch patch. Kept existing restricted terminal and document handling. Scoped changes to reviewed EXEs and process-derived packaged IDs. Offline WinVerifyTrust required two additional SDK feature gates. https://learn.microsoft.com/en-us/windows/win32/api/wintrust/nf-wintrust-winverifytrust
- Backend commands for explicit repair, bounded cancellation, isolated mailbox routing, transactional additive backup recovery, automatic scheduling and redacted diagnostics added. First check found a missing borrow in registration removal. Rechecking with tests. Next integrate frontend, provider consent, extensions, QA and docs.

## Build and verification
- [x] 1–3, 8 core. Added digest checks, publisher inspection, approval tickets, package activation, adaptive window detection, layout options, cancellation and partial reports. No arbitrary shell API. Real Claude, changed installers, DPI and elevation remain manual.
- [x] 4, 9 core. Brave routing probe passed through Chrome branch. Synthetic DPAPI protocol tests passed for separated mailboxes, wrong origins and Code. Added controlled tab requests, URL review, Git comparison and optional terminal folder references. Live profile tests outstanding.
- [x] 5–7, 10 core. Project filters, quick job queue, Rust interval checks, protected saves, additive SQLite and encrypted recovery. Rust tests 13 unit + 1 integration passed. Benchmark ran separately. Earlier compiler feature, borrow and Clippy issues fixed. Format and strict Clippy passed.
- [x] 11–13 core. Split library and inspector, dense compact grid, sidebar, palette and localized keyboard navigation. Visual matrix produced 24 Home screenshots. Checked the four target sizes, French and Arabic. Adjusted the clipped search label and English field keys.
- [x] 14–17 core. Local multilingual help and diagnostic codes, fixed-provider request preview, native credential storage and streaming implemented. No live provider call. Frontend build and lint passed after correcting comparison nullability and a test fixture type. 9 Vitest cases passed. A new assistant unmount test exposed a missing Tauri event cleanup stub in the simulated environment. Re-running after repairing the fixture.
- [x] 18–20. Local executable, installer, isolated smoke, package hashes and implementation report completed. No deployment.

## Final local validation
All changes remained local. Repaired the simulated Tauri listener cleanup and ran the matrix again with actual summary-to-detail fixture calls. Build, lint and 9 frontend tests passed. Fixed early test-process cleanup flagged by Clippy. The invalid image test initially expected 193. This Windows build returned 216 and surfaced the launch method and error text correctly. The revised test accepts both Windows bad-image outcomes. Final Rust formatting, strict Clippy, 14 unit tests, one integration test and the separate isolated window exercise passed. The large benchmark passed separately. The broader interactive desktop test remains manual.

Brave passed the real native-host capture and synthetic outbox restore test in a disposable profile. The release executable reached Home twice with a disposable data directory, in 5,503 and 4,101 ms including polling. Built an unsigned installer and staged the versioned directory. See docs/testing.md for fixture limitations, IMPLEMENTATION_REPORT.md for results, and ROADMAP.md for outstanding validations. Packaging verified all 23 files by extracting the archive to a fresh directory and comparing SHA-256 hashes. The portable ZIP and installer are in release/0.2.0 with SHA256SUMS.txt. The older 0.1.0 artifacts remain in place. Git whitespace validation passed.

## Open release gates
- [ ] Validate installed Brave updates, actual Claude and MSIX versions, real Chrome/Edge/Code permissions, mixed-DPI hardware, screen reader use and older laptop performance.
- [ ] Test optional live model streaming and cancellation using approved test credentials. Validate interactive installer upgrades and uninstall in a disposable VM. Review licensing, security and signing before distribution.
- [ ] Review remaining translated companion text, legacy browser profiles, advanced window cases and the limitations in docs/limitations.md. No push, publication or installation was performed.
