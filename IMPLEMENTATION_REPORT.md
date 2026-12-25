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
