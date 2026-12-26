# Checkpoint v0.3.1 · Reliability, Performance & User Experience Update

Local Windows x64 engineering preview · December 2026. Earlier 0.3.0 results follow the current report for traceability.

## 1. Executive summary

The upgrade extends the existing Tauri 2 desktop app. Checkpoint keeps references to supported resources, their layouts and selected context. Save files in their original editors. The program cannot preserve unsaved contents, terminal processes or application memory. The current branch contains the local implementation and tests. No remote operation, installation, signing or public release was performed.

## 2. Starting commit

development-v0.3.1 started at 04b7b47648d78b05a98a9624c1639a05a377e78b, the same commit as the supplied development-v0.3.0 baseline. The initial working tree was clean. A full Git bundle was created and verified in ignored .tools before changes.

## 3. Baseline

The frontend built and passed lint and 16 Vitest cases. URL, browser and Git fixtures passed. Rust formatting, strict Clippy, 26 native unit tests and one Windows integration passed. Three opt-in tests were excluded.

## 4. Confirmed issues

[The regression ledger](BUG_TRACKER.md) records 23 issue groups for this cycle, including two visual or keyboard regressions found during implementation. It separates source evidence, synthetic verification and native limitations. Historical counts are independent.

## 5. P0 corrections

CP31-01 through CP31-04 cover migration ownership, reviewed selection loss, preview ownership and atomic deletion. A stale target aborts the entire batch. Purge operates on eligible trash records. Explicit full local data removal remains a separate destructive workflow.

## 6. P1 corrections

CP31-23 adds bounded expiry and cleanup of orphaned transfer and backup state. CP31-05 through CP31-17 cover file replacement, passphrase policy, retry deadlines, restore states, duplicate reservations, URL rules, selective revocation, editor routing, pinning, comparison direction, shortcuts, preference conflicts and provider feedback. Hardware and provider checks are identified separately in the ledger.

## 7. P2 improvements

CP31-18 through CP31-22 cover navigation context, health classification, cache limits, keyboard focus and localized title layout. The update also adds background controls and storage analysis.

## 8. Independent findings

The fresh database integration caught an unnecessary empty pin record. The minimum-width Arabic screenshot exposed broken word wrapping that did not trigger an overflow warning. The assistant Escape path left keyboard focus in a hidden editor. Each now has a regression check.

## 9. Already working

The prior implementation already separated retrieving a transfer from claiming a resource. Browser grouping already incorporated profile identity. Executable trust, distinct native window matching, bounded placement checks, reduced transparency and offline help were retained.

## 10. Not reproduced

The claim that Node's path.relative always mishandles Windows case could not be reproduced in the platform comparison fixtures. Direct equality checks were replaced where relevant. Case-sensitive macOS volume behavior remains a manual test.

## 11. UI changes

Home offers a quick-save target. Project cards add latest capture time, counts and scheduling state. The inspector progressively reveals resources. Restore shows per-state totals, optional safety save and independent attempts. Settings adds dirty-state feedback, revision-safe Apply, Revert and an optional local background preview. Existing glass, solid and reduced-motion modes remain available.

## 12. Controls

Added Open data folder, storage refresh, background selection, selective globals, assistant visibility, per-item and selected permanent deletion, Empty trash, timed Undo, select visible, clear filters, backup confirmation and retry controls. Back and Forward reflect history availability. The provider test requests the model list after consent.

## 13. Architecture

React renders scoped results. Pure selection, tag and restore transitions live in model.ts and restoration.ts. store.ts coordinates IPC, navigation and undo. Rust owns file selection, image decoding, encrypted state, migrations and privileged actions. The browser host checks origins and profiles. Editor startup processes approved slots in a matching trusted folder.

## 14. Database

Schema 4 adds capture_order with cascading ownership. Existing scripts remain unchanged. Migration checks and default creation share a transaction. A verified pre-migration copy precedes changes to existing supported databases. Capture timestamps survive organization edits. Metadata-only toggles avoid copying a full version. See [migration guidance](docs/migrations.md).

## 15. Performance

[Measurements](PERFORMANCE_REPORT.md) cover synthetic libraries from 10 through 10,000 checkpoints, full versus paged load, exact tags, journal modes and rendering. Large protected searches still take seconds. WAL remains experimental pending crash and sidecar testing.

## 16. Privacy

Required capture permissions and project scope are checked before writing. URL exceptions are limited to contextual developer routes. Revoked slots are cleared individually. A privacy switch invalidates prohibited transfers and AI requests. Only approved local files can supply wallpapers. Portable encryption stays compatible. Never share local data or the verified Git bundle as part of a distribution.

## 17. Integrations

Capture content and transfer receipts now have separate expiration periods. The browser reports safe counts and retries failed slots. VS Code uses an opaque transfer ticket for window handoff and flags unsupported tabs. Companion protocol tests use a disposable profile. Actual browser toolbars and a live multi-window editor still need validation.

## 18. Dependencies

Removed unused motion and its unused transitives. Promoted tempfile to a runtime dependency and referenced the already locked zeroize directly. The Rust audit reports three transitive maintenance notices on the Linux single-instance path. [Security notes](SECURITY.md) link the advisories.

## 19. Files added

- src-tauri/migrations/004.sql
- src/Wallpaper.tsx
- tests/editor-window.mjs
- tests/upgrade.test.ts
- PERFORMANCE_REPORT.md

## 20. Files removed

No tracked source files removed. Generated outputs and the recovery bundle remain ignored.

## 21. Modified areas

Package and Cargo manifests and locks, Tauri config, both companions, release staging, Rust assistant, backup, bridge, catalog, commands, database, main, model, platform adapters, scheduler, security and tests. Frontend capture, library, restore, settings, support, shared components, knowledge, main, materials, model, restore transitions, store and translations. Updated repository reports, README, roadmap, changelog, security guidance and relevant user and contributor guides. Use `git diff --name-only` and `git status --short` for the current file list including new files.

## 22. Tests added

Six concurrent connections across four schema states, incompatible schema rollback, atomic bulk operations, capture dates, selective revocation, replacement failure, retry timing, credentials policy, bounded raster inputs, URL contract, editor handoff, hardware key fallback, reviewed capture reconciliation, stale ledger results and title layout checks.

## 23. Tests executed

See [the testing report](TESTING_REPORT.md) for actual commands and isolation details. Windows reuse and both benchmark tests were run separately from the default Rust suite.

## 24. Results

The frontend build, lint, 22 Vitest tests, native format and strict lint, 36 Rust unit tests and one integration passed. The two benchmark tests and the opt-in Windows reuse fixture also passed. Browser delivery, shared URL, Git path, simulated editor handoff and native protocol checks passed. The headless matrix passed 96 layout combinations. Both native debug and release builds reached Home twice using temporary profiles. The release executable and NSIS and MSI installers reported 0.3.1. The final release binary contained the current CSS and JavaScript asset names.

## 25. Screenshots

The current synthetic captures are available locally in .tools, including review-840-ar-dark.png, review-1366-en-dark.png, assistant.png and stress.png. These ignored files are outside the distribution. The pre-fix minimum-width capture was inspected before its rerun and was overwritten by the harness. There is no archived before/after pair.

## 26. Measurements

The 1,000-checkpoint multi-resource fixture used 273,921 bytes for its initial library response and 10,956,101 bytes for the eager payload. The 10,000-entry protected search took 5.45 s in a debug run under load. The release desktop smoke reached Home in 5.326 s on first launch including onboarding and 2.534 s on repeat launch including polling. These measurements do not establish a sub-two-second target on the reference hardware. See the [performance report](PERFORMANCE_REPORT.md).

## 27. Remaining known gaps

Large protected searches, interrupted handoffs, cross-profile duplicate visibility, UI state across every filter combination, free-space estimates and dedicated temporary-file review remain limited. A root error screen offers retry. There is no automatic database reconstruction. The assistant uses a fixed dock. See [limitations](docs/limitations.md).

## 28. Unverified native behavior

Linux and macOS builds, live providers, enterprise restrictions, real multi-profile browsers, live VS Code activation, screen-reader output, mixed-DPI placement, system shortcut reservation, cold startup on reference hardware and real installer lifecycle tests remain unverified.

## 29. Manual acceptance checklist

- Use a disposable Windows account with WebView2. Check installer first launch, upgrade from a synthetic 0.3.0 library, rollback using its copy and uninstall with data preserved.
- Review Arabic, French and English at high scaling with a keyboard and screen reader. Check shortcut conflict recovery without taking over user shortcuts.
- Try mixed-DPI and missing-monitor placement with disposable windows. Review partial reports, timeout, cancellation, resume and safety-save failure.
- Test a disposable browser profile and two trusted editor windows, then revoke a single exclusion during delivery. Check failed-only retries.
- Exercise locked destination, low storage, sleep, backup recovery and interrupted transfer cases. Check model listing and cancellation only with explicitly approved test providers.

## 30. Run locally

For the portable build extract the full ZIP. From the project root in PowerShell run

```powershell
.\release\0.3.1\Checkpoint\checkpoint.exe
```

Keep WebView2Loader.dll next to the executable. For development with the ignored GNU environment use

```powershell
. ./tools/local.ps1
npm.cmd run tauri dev
```

For a clean machine follow [setup](README.md). Normal application launches use the current user's profile. Keep test launches isolated.

## 31. Release readiness

Unsigned Windows x64 preview for local review. Distribution beyond a controlled test requires the outstanding native qualification and signing decisions. No GitHub release, tag or push was requested or made.

## 32. Next priorities

Validate installer upgrades and recovery before wider distribution, run native companion and Unix acceptance, then improve incremental search for very large protected libraries. Track the Linux dependency transition in the parent plugin. Keep cloud, additional browser families, widgets, templates and auto-updates on the roadmap.

---

# Checkpoint 0.3.0 implementation and release report

25 December 2026 · Windows x64 local preview · Baseline b72a9219297d51875495121be676dc1560780285

## 1. Summary

The existing Tauri 2 and React application now tracks individual restoration attempts, protects search data, migrates older profiles, works with revised browser and editor companions, and offers a floating assistant. Windows has local packaging evidence. Linux and macOS have native source implementations and build jobs that still need real hosts. No release has been uploaded, installed into the active profile, signed, pushed or published.

## 2–5. Root causes, fixes and remaining findings

[The regression ledger](BUG_TRACKER.md) enumerates every finding, the change made, the evidence and outstanding checks. The underlying issues were loss of prior state on retry, mixing launch receipts with confirmation, inconsistent project defaults, mutable selection and thumbnail state, single-use companion queues, abbreviated search data, loaded-page filtering, and shared mutable state during AI requests.

- **26 findings** have targeted automated evidence. Coverage includes session retry accounting, data migration, individual delivery receipts, scoped Git metadata, Unicode URLs, duplicate counts, protected search, size checks, model privacy and late response suppression.
- **Seven implemented changes** still need broader validation. They cover selective removal, expanded file associations, connection status, multiple browser groups, comparison paging, availability checking and large archive memory.
- **Three findings** require native evidence from real application or provider environments. They cover CP-205 with real Revit, background single-instance applications and slow model timeouts. The two-window fixture verifies the local Win32 path only.

Remaining limits include live receipt display after closing a restore dialog, OS-specific file handler behavior, native provider streaming, power-loss recovery and unverified shell combinations. The app cannot recover unsaved edits, application memory, terminal sessions or missing files.

## 6–8. Desktop and assistant

The new shell has shared background materials, a collapsible project rail, compact command bar, filtered library and resizable inspector. The project preview keeps explicit selections and rejects empty checkpoints. Per-item restore rows expose attempt numbers, request method, timing, confirmation state and diagnostic text. Shared CSS layers vary opacity, blur and edge contrast over a local vector backdrop. Settings includes five visual theme choices. Library rows reuse their parent’s blur. Popup menus adapt to the space above or below their button. Solid, reduced transparency, forced-color and reduced-motion paths preserve interaction on older machines. CSS rendering containment reduces off-screen work. Fully unmounted row virtualization is still a potential improvement.

The panel opens at the logical bottom corner. Ctrl+Shift+A and the command palette work across main screens. The built-in guide uses multilingual ranking. The conversation is local to the session, and prior turns and diagnostic information enter an external preview only when selected. The Rust client binds the approved body to a one-time token. Stop aborts the asynchronous job. The UI ignores invalidated previews and late stream events.

## 9–12. Platform status

See the [feature-by-feature matrix](CROSS_PLATFORM_STATUS.md) and [native checks](TESTING_REPORT.md). Windows preserves DPAPI, Explorer, Shell, executable approval, package activation and fixed terminal operations. Linux uses GIO, X11 EWMH and Secret Service, with explicit restrictions on Wayland. macOS uses AppKit, NSWorkspace, Accessibility and Keychain. The latter adapters need native compiler, permission, upgrade and installation tests. No Unix package or native verification is implied by the Windows run.

## 13. Database migration

Schema 3 adds protected per-owner search metadata and platform markers. Migration copies go beside older SQLite files and are checked before upgrade. Empty scopes narrow to project selection. Existing explicit scopes and numbered slots retain their meanings. Machine-specific trust is removed during portable transfer. Use [migration and rollback](docs/migrations.md) and [backup and recovery](docs/recovery.md) before moving data. All local fixture work used disposable libraries.

## 14–16. File and dependency inventory

New implementation files include the native workflow, browser launcher, migration 003, platform configuration overrides, native Linux C and Mac Objective-C bridges, Rust capabilities, Unix adapter and restore outcomes, frontend material styles, restoration model, regression fixtures, packaging utility and installation guides. Modified code spans the existing Rust desktop modules, Win32 adapter, both companions, manifests and lockfiles, React views, store, translations, tests, Vite configuration, security information and developer guides. See [file inventory](docs/changes-0.3.md).

The direct Rust changes introduce reqwest with native TLS, Tokio runtime, synchronization and timer features, unicode-normalization and percent-encoding. The build uses cc and pkg-config. Windows APIs are target-specific. Native Linux builds additionally require GTK, GIO, libsecret and X11. The Mac build links AppKit, Foundation, ApplicationServices and Security. The frontend keeps its existing framework and dependencies.

## 17–20. Checks, performance and manual work

[The test report](TESTING_REPORT.md) records the exact scope of automated tests, timings, warnings and omissions. The initial full protected search cost 943.9 ms on the 1,000-save fixture. Search metadata and filters now share an encrypted row, with bounded in-process reuse. The post-build fixture measured 573.5 ms for cold search and 127.9 ms for a warm search. The browser matrix included both directions, the four material combinations, six display sizes, a second stress fixture and a delayed provider simulation. Assess screen readers, mixed DPI, slow app response, GPU composition, live service behavior and cold startup on actual target hardware.

## 21. Local delivery

The refreshed glass preview is staged separately from the initial 0.3.0 build. Both use the same application version and profile. Exit the running instance before switching.

| Format | Absolute path |
|---|---|
| Per-user NSIS | `C:\Users\Admin\Desktop\CheckPoint\release\0.3.0-glass\Checkpoint_0.3.0_windows_x64_setup.exe` |
| MSI | `C:\Users\Admin\Desktop\CheckPoint\release\0.3.0-glass\Checkpoint_0.3.0_windows_x64_setup.msi` |
| Portable ZIP | `C:\Users\Admin\Desktop\CheckPoint\release\0.3.0-glass\Checkpoint_0.3.0_windows_x64_portable.zip` |
| Direct executable | `C:\Users\Admin\Desktop\CheckPoint\release\0.3.0-glass\Checkpoint\checkpoint.exe` |
| SHA-256 manifest | `C:\Users\Admin\Desktop\CheckPoint\release\0.3.0-glass\SHA256SUMS.txt` |

The executable, NSIS and MSI version properties were read back as 0.3.0. These are unsigned builds. Keep the portable executable beside WebView2Loader.dll. WebView2 Evergreen Runtime is required. Original Windows delivery folders remain intact.

## 22–23. Testing and release preparation

Use a fresh user account and a synthetic project. Follow the [Windows guide](docs/windows.md) or [Arabic quick start](docs/guide-ar-0.3.md). Save two independent slots and edit a note. Check comparison, approval, cancellation and a missing file. Open the assistant and try CP-205 offline. Preview a portable archive and restore into a new project. Keep real desktop data and credentials out of these exercises.

[Developer commands](docs/development.md) cover automated checks. [Preparing a private GitHub release](docs/release.md) covers review, platform builds, signatures, checksums, draft release and explicit authorization. The workflow has read-only repository permissions and no publishing step.

## Completion checklist

- [x] Existing local project upgraded and version metadata synchronized.
- [x] Per-finding status, source changes and targeted local tests documented.
- [x] Windows build, local packaging and isolated smoke checks.
- [x] CI configuration, desktop adapters, recovery and usage guides.
- [ ] Actual Linux and Mac runner results, signed native packages and cross-OS workflows.
- [ ] Real Revit, live AI, multi-browser, mixed-DPI and assistive technology validation.
- [ ] Clean VM installation, upgrade, uninstall, licensing and signing review.
