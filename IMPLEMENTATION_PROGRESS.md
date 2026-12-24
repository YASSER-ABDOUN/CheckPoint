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
