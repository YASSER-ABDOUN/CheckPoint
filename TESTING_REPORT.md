# Checkpoint 0.3.1 verification

Windows x64 GNU environment, development-v0.3.1. The initial commit was 04b7b47648d78b05a98a9624c1639a05a377e78b. Tests used synthetic data, temporary SQLite files, disposable browser contexts and local processes. No production database, real workspace, credential, external AI request or browser/OS registration was used.

## Baseline and current evidence

| Check | Baseline | Current result |
| --- | --- | --- |
| npm.cmd run build | Pass | Pass, strict TypeScript and Vite |
| npm.cmd run lint | Pass | Pass |
| npm.cmd test | 16 passed | 22 passed in five files |
| cargo fmt --check | Pass | Pass after cargo fmt |
| cargo clippy --all-targets --offline -- -D warnings | Pass | Pass |
| cargo test --locked | 26 unit and 1 integration passed | 36 unit and 1 integration passed. Four opt-in tests excluded by the default command |
| node tests/urls.mjs | Pass | 31 shared JS/Rust rows with IDs, normalized outputs and rejection categories passed |
| node tests/browser-delivery.mjs | Pass | Window, profile, global policy and partial failure passed |
| node tests/git-scope.mjs | Pass | Repository boundaries, drives, path comparison and case fixtures passed |
| node tests/editor-window.mjs | Added | Target workspace, replay and trust checks passed in a simulated extension host |
| node tests/companions.mjs | Separate release fixture | Native protocol passed using disposable Windows DPAPI state, synthetic profiles, reviewed invalid batches, retry and replay |
| node tests/ui-smoke.mjs | Expanded | Production assets passed with mock IPC and isolated headless Chrome |
| Windows restore fixture | Opt-in | Passed with two isolated windows, a headless process and cancellation. No user windows were targeted |
| Synthetic performance | Added scale suite | Both opt-in benchmarks passed. See [measurements](PERFORMANCE_REPORT.md) |
| npm.cmd audit | Zero findings | Zero reported vulnerabilities |
| cargo audit --no-fetch | Three maintenance advisories | Same three warnings. See [dependency review](SECURITY.md) |

## Windows binaries

Both debug and release builds with custom-protocol reached Home twice in fresh fixture profiles and closed via the UI Automation window pattern. The launcher checks for a running Checkpoint instance before starting and uses isolated application data and WebView2 storage. The corresponding harness is tests/desktop-smoke.ps1. The release executable contained the final index-DFQ6ixOv.css and index-DGtOsGgc.js asset names. The executable, NSIS setup version and Windows Installer database ProductVersion all reported 0.3.1.

Use `cargo build --locked --features custom-protocol` and `cargo build --release --features custom-protocol --locked` in src-tauri. From the root run `npm.cmd run tauri bundle -- --bundles nsis --ci` and repeat with msi. The local CLI was invoked directly from node_modules. Neither installer was executed. Packaging uses `node tools/package-release.mjs`, which extracts the resulting archive to an isolated directory and checks digests of all included files.

The final lifecycle pass also tested 140 expired receipts in two batches, an active transfer, expired inbound payloads, final acknowledgement retention, unrelated keys and a marker for a missing backup. The queue rechecks the project and permissions after obtaining the writer. The opt-in benchmarks and debug startup were recorded before this final maintenance change.

## Reproduction

Use [development instructions](docs/development.md). Run npm, node and packaging commands at the repository root, Rust commands in src-tauri. Run the UI suite after building the frontend, and the native companion fixture after the Windows release executable exists. Keep the current user's browser and editor out of interactive tests. The Windows protocol fixture supplies a temporary LOCALAPPDATA before the child starts.

The UI matrix covers English, French and Arabic, glass and solid in dark and light modes, and 840×560, 900×600, 1024×768, 1280×720, 1366×768, 1440×900, 1920×1080 and 2560×1440. All 96 cases passed the overflow and Home title assertions. The script also exercises capture, appearance, navigation, assistant cancellation and paging. In the final run, synthetic storage showed a 7.0 KiB total without double-counting records. A six-letter Arabic phrase enabled review without confirmation, mismatched confirmation disabled export and an exact match enabled it. Revert restored the assistant setting. After applying Hide, its shortcut left the panel unmounted. This evidence covers the web layer. Native APIs, focus order with screen readers and whole-window GPU cost require separate testing.

## Failures found and retested

- First initialization wrote an unnecessary empty pin entry. The unregistered host integration exposed the extra row. Empty pin state now removes the entry and the integration passed.
- The assistant left focus in an editor after Escape. The following Ctrl+K timed out. Focus now returns to the launcher. The new assertion and the palette interaction passed.
- Arabic text wrapped inside the Home heading at minimum width even though the page had no horizontal overflow. Updated sizing and the test to catch title clipping specifically. Inspected the corrected 840×560 rendering.
- Strict Clippy flagged a needless lazy option fallback. Replaced it and reran with warnings denied.

## Scope limits

The opt-in full workspace scenario and real browser registration exercises remain unrun. The latter would modify operating-system registration state. Installer execution, upgrades over an existing profile, uninstallation, smart-screen reputation, external providers, VS Code activation in a real second window, accessibility devices, mixed DPI and native Unix builds remain manual. The [issue tracker](BUG_TRACKER.md) distinguishes fixtures, implementation evidence and unverified behavior.

---

# Checkpoint 0.3.0 verification

25 December 2026 · Windows x64 GNU environment · Unsigned local preview

## How to read these results

Only disposable databases, synthetic resources and isolated companion profiles were used. The normal desktop was never used as a capture fixture. The active profile's database was never opened for testing. Browser UI tests load the production frontend with controlled IPC responses. The Windows activation and native messaging tests use real native code. See [the per-finding ledger](BUG_TRACKER.md), [the capability matrix](CROSS_PLATFORM_STATUS.md) and [development commands](docs/development.md).

## Automated results

| Check | Observed result |
|---|---|
| npm.cmd run build | Passed TypeScript and Vite production build |
| npm.cmd run lint | Passed |
| npm.cmd test | 16 passed across four files. Previous version baseline was nine. |
| cargo fmt --check | Passed |
| cargo clippy --locked --all-targets -- -D warnings | Passed on the Windows host |
| cargo test --locked | 26 unit tests and one Windows integration test passed. Three opt-in cases excluded from default run. |
| Separate Win32 exercise | Passed. A compiled disposable child provides real windows, a headless case and cancellation. |
| Separate synthetic benchmark | Passed, including cold and warm protected search |
| Interactive two_workspaces | Not run. Needs a separate desktop with temporary browser and editor profiles. |
| node tests/urls.mjs | Passed the same 13 positive and negative URL cases as Rust |
| node tests/git-scope.mjs | Passed nested repository, sibling, selected file, workspace folder and no-repository fixtures |
| node tests/browser-delivery.mjs | Passed four duplicate policies, individual claim and acknowledgement ordering, and a simulated window failure |
| node tests/companions.mjs | Passed isolated native host checks for wrong origins, invalid resources, encryption, repeated delivery and receipt handling |
| node tests/brave-smoke.mjs | Passed a disposable Brave profile with pregranted permissions, temporary host registration and a synthetic restore mailbox |
| node tests/ui-smoke.mjs | Passed the rendered layout matrix and controlled interaction scenarios |
| Windows release build | Passed for x64. NSIS and MSI generated locally. No installer was executed. |
| npm.cmd audit | Reported zero vulnerabilities in this run |
| cargo audit | Reported three unmaintained dependency warnings. Review zbus_names RUSTSEC-2026-0371, zvariant RUSTSEC-2026-0370 and zvariant_derive RUSTSEC-2026-0372 before public distribution. |

The initial bundle invocation returned Windows sharing violation 32. Separate retries with direct console output completed. An intermediate retry warned that __TAURI_BUNDLE_TYPE was absent. The final rebuilt NSIS and MSI both completed with code 0 without this warning. Windows file properties and a read-only MSI query confirm version 0.3.0. The updater is not enabled or tested. Review this before adding any updater.

## UI and consent

The matrix covered 1024×768, 1280×720, 1366×768, 1440×900, 1920×1080 and 2560×1440. Glass Dark, Glass Light, Solid Dark and Solid Light each ran in English, French and Arabic for 72 captures. Layout assertions checked the sidebar, header, main pane, collection and inspector. Sampled screenshots revealed a repeated heading and a conflicting translation for next task, both corrected. Additional runs used a collapsed sidebar, reduced effects, a long project name, a 1,000-entry test source, the expanded assistant, the empty state, save, restore preview, keyboard navigation, grid and RTL.

The final production assets passed the UI matrix. The refreshed glass UI also has rendered checks for panel alpha, backdrop filters, theme changes through Settings, system mode, forced colors, reduced transparency, performance mode, low-core blur capping, zero blur and grid-menu boundaries in all three languages. The first pass exposed a lingering transparency transition on the assistant control. It now changes material immediately. Additional 840×560 checks covered Home, Appearance and capture in all three languages. A new assertion checks horizontal clearance between the floating assistant and the Appearance values at this size. Review tall text and unusual accent colors on the target display.

A local 1366×768 headless Chrome check hid text and icons to sample the background at selected Home labels and compared their rendered colors. With the default teal accent, sampled minimum contrast was 5.85:1 in Glass Light and 5.93:1 in Glass Dark at the default opacity setting. At the 68% setting it was 5.10:1 and 4.96:1 respectively after adjusting muted text and navigation colors. These samples cover the fixture and do not constitute an accessibility certification.

The assistant tests isolate IPC. They verify that context and reviewed diagnostics are independently opt-in, paths and keys stay out of the structured report, edited prompts invalidate a delayed preview, and cancellation ignores a late response. No cloud key, live Ollama model or external inference was used. A synthetic stream cannot establish provider timeout behavior.

## Performance observations

The Rust benchmark builds 100 synthetic projects, 1,000 saves and 11,000 references with thumbnail payloads in a temporary SQLite file. Timings are single debug-build samples, sensitive to concurrent compilation and filesystem caching. The full legacy read serialized 10,799,101 bytes. The first 40 summaries serialized 267,488 bytes. Measurements exclude IPC and UI debounce.

| Operation | Observed |
|---|---|
| Earlier protected search, before caching | 943.9 ms |
| Updated query under concurrent builds | 1,156 ms first search and 284.7 ms next search |
| Updated page read under concurrent builds | 226.6 ms for page one versus 14.64 s for a full read |
| Final run, first page | 92.7 ms versus 7.75 seconds for a full read |
| Final run, full protected query | 573.5 ms for first use, 127.9 ms for another query against the warm cache |
| Windows host startup in a disposable profile | 3,775 ms on first launch and 1,988 ms on second launch for the final release executable. Earlier sample 5,637 ms and 1,734 ms. |
| Native process idle memory | 26.8 and 26.5 MiB working set. Both samples measured 0.00% of one core for the native host only. |
| Win32 two-window reuse | 981.9 ms in one isolated run and 1.88 s under build load |
| Initial preview browser scroll test | 30 animation-frame intervals across 329 CSS pixels. Glass dark 500–500.1 ms, solid dark 733.5–850.1 ms across two headless runs. |

In the final glass browser run, 30 frame intervals over 327 CSS pixels took 500.1 ms in Glass Dark and 1,233.6 ms in Solid Dark during concurrent native compilation. These timings vary with host load.

The first launch includes onboarding, UI Automation and polling. The idle sample excludes WebView2 child processes and measures the native host over four seconds. A zero CPU delta means no CPU time was measured in that interval. The frame sample uses headless Chrome with a fixture. It does not establish native GPU frame rates or show that one material is consistently faster. Cold startup under three seconds and first protected search below 200 ms are not established.

## Open checks

- Run the native workflow and install packages on real Windows 11, X11, Wayland and both Mac architectures. Check native permission denial, keyring retrieval, file associations, re-linking, display changes, upgrade, rollback and uninstall.
- Exercise Revit 2026, background single-instance apps, slow window placement, changed executable identity, detachable drives and mixed DPI on actual hardware.
- Verify Chrome and Edge registration, Brave upgrades, VS Code worktrees, interruption after claim, multiple profiles and multi-browser partial failures. Inspect automatic capture and backup recovery after OS suspend, low disk space or power loss.
- Test real model reachability and timeouts, screen readers, high contrast and long localized content. Review shortcut conflicts and native-language companion text.
- Complete licensing, code signing, macOS notarization and dependency review before distribution.
