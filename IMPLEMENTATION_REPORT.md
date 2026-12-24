# Checkpoint 0.2.0 implementation report

Windows 10 x64 • 24 December 2026 • unsigned local preview

## 1. Problems discovered

The original restore treated process creation as a proxy for a usable window, waited about three seconds and discarded the native launch error. Updated executables had no review path. A Brave update can invalidate a saved hash, while the original Claude message cannot identify its particular OS failure. Both browser integrations shared the same transfer slot. The frontend dropped overlapping rolling jobs. Project association did not restrict automation. The library decrypted every item and thumbnail on refresh. Local backups lacked verified, additive recovery. UI navigation relied on a large dashboard and modal details.

## 2. Repairs

Activation identifies eligible windows independently of the launch PID. Restore rehashes executable references, checks canonical local paths and approval, and separates new, reused, positioned and unconfirmed results. A changed identity needs local review. Approval binds a short-lived candidate to a revision and item. A permanent repair preserves a version. Cancellation leaves launched work running. Unconfirmed requests have separate status and avoid blind retries.

Automatic approval review rejected an early broad patch because it included shell and terminal execution. The implementation narrowed application activation to verified direct launches and locally observed package IDs. Existing restricted document and terminal behavior remains. No general path or script opener was added.

## 3. Features implemented

- Per-item preview, monitor changes, reviewed repair, selectable modes, adaptive timeouts, report and retry.
- Per-browser and per-profile mailboxes, Brave detection, registration and removal, reviewed URL modes, tab pacing and duplicate filtering. Optional editor Git comparison and terminal folder references.
- Root, domain and application ownership, exclusions, custom selection, serialized quick jobs, native scheduling, duplicate suppression, summary pagination, version integrity and backup recovery.
- Offline multilingual documentation retrieval, optional approved streaming via Ollama or OpenAI, DPAPI key storage, privacy mode and a diagnostics center.

## 4. Design decisions

The selected checkpoint stays next to the working list. A compact teal flag, restrained neutrals and a shared spacing scale replace the hero and decorative scene. The library has list and compact grid views, a separate activity timeline, multi-selection, filtering, project shortcuts and a draggable inspector. Ctrl+K provides fuzzy keyboard navigation. The status language distinguishes a sent request from a verified result. Localized logical directions support Arabic.

## 5. Files changed

| Area | Files |
| --- | --- |
| Native | src-tauri/src/main.rs, commands.rs, model.rs, db.rs, platform.rs, platform/activation.rs, platform/trust.rs, bridge.rs, security.rs, catalog.rs, backup.rs, scheduler.rs, assistant.rs |
| Desktop UI | src/main.tsx, Library.tsx, Capture.tsx, Restore.tsx, Settings.tsx, Support.tsx, knowledge.ts, model.ts, store.ts, locale.ts, strings.ts, style.css, assets/logo.svg |
| Packaging | .gitignore, package.json, package-lock.json, src-tauri/Cargo.toml, Cargo.lock, tauri.conf.json, icons/icon.ico and icon.png |
| Integrations | extensions/browser/{manifest.json,review.html,review.js}, extensions/vscode/{extension.js,package.json} |
| Validation | src/tests/upgrade.test.ts, src-tauri/src/tests.rs, platform/fixtures.rs, inline Rust regression modules, tests/{ui-smoke,companions,host-fixture,brave-smoke}.mjs, tests/desk-fixture.rs |
| Guides | README, SECURITY, ROADMAP, CHANGELOG, IMPLEMENTATION_PROGRESS, this report and docs covering architecture, development, integrations, privacy, recovery, migrations, troubleshooting, assistant, limitations, tests and Arabic use |

## 6. Database changes

[Migration 002](src-tauri/migrations/002.sql) adds the protected catalog and indexes transactionally. Existing save blobs remain in place. A summary is created lazily for each legacy row on its first library page. Revision checks cover ordered DPAPI blobs. New preference and resource properties use backward-compatible defaults. The active file remains %LOCALAPPDATA%\\app.checkpoint.local\\checkpoint.sqlite. Original backups are required for downgrade. Read [migration details](docs/migrations.md).

## 7. Dependencies

No new package or framework. Existing windows-sys feature gates now cover WinTrust, catalog/SIP helpers, package identity, credentials and WinHTTP. The project keeps its existing Argon2, AES-GCM, SHA-256, SQLite and DPAPI implementations. Versions and lockfiles were synchronized. The installer expects Evergreen WebView2 to be present.

## 8. Tests and results

| Verification | Outcome |
| --- | --- |
| npm.cmd run build, npm.cmd run lint | Passed strict TypeScript, Vite and ESLint |
| npm.cmd test | 9 tests passed in 2 files |
| cargo fmt --check and cargo clippy --locked --all-targets -- -D warnings | Passed |
| cargo test --locked | 14 unit tests and 1 integration test passed. 3 opt-in tests skipped by default |
| Explicit isolated_restore_windows and benchmark_library runs | Both passed. The interactive two_workspaces exercise was left out |
| node tests/ui-smoke.mjs | Passed with simulated paged IPC, capture, restore preview, assistant search, inspector, palette, grid, 4 screen sizes × 2 themes × 3 languages |
| node tests/companions.mjs | Passed actual host protocol with synthetic DPAPI mailboxes, isolation and rejection cases |
| node tests/brave-smoke.mjs | Passed headless Brave with the real extension logic and actual desktop host, temporary origin registration and fixture outbox |
| Windows UI Automation | Two launches of the unsigned executable reached Home with a fresh database and isolated WebView2 profile |
| Release binary and Tauri NSIS | Built successfully for Windows x64 |

The UI matrix used in-memory IPC and synthetic workspace data. Real Win32 fixtures, native messages and startup checks are distinct from those simulations. [Test notes](docs/testing.md) describe the boundaries. The synthetic invalid Claude image proved error propagation and does not reproduce an installed Claude session.

## 9. Measurements

A debug benchmark used one synthetic database with 100 projects, 1,000 checkpoints and 11,000 resources.

| Operation | Elapsed | Serialized payload |
| --- | ---: | ---: |
| Legacy full-library materialization | 9,137.35 ms | 10,799,101 bytes |
| First page of 40 summaries | 178.50 ms | 265,512 bytes |

The first-page operation took about 98% less time in this run. The two operations return different amounts of data. This excludes rendering, later pages, first-time backfill and the selected full detail. Windows UI Automation reached Home in 5,503 ms on first launch including onboarding dismissal and 4,101 ms on restart. These include polling and accessibility overhead. No minimum-hardware, idle CPU or RAM claim is made.

## 10. Remaining limitations

[Current limits](docs/limitations.md) include different-executable broker handoffs, exact fullscreen, mixed-DPI and virtual desktops, access-denied applications, live transfer expiry, same-profile DPAPI requirements, a 128 MiB portable archive ceiling, and memory costs of full archive collection. Lists use bounded pages and search can load all summaries. No durable cross-restart job queue, arbitrary development task runner or automatic updater was added. Some OS diagnostics and companion text remain English. The assistant has in-memory history and cancellation at I/O boundaries. Reports summarize scheduled failures and the current restore. No live AI model or credential was used.

## 11. Validation still required

Test actual Claude Desktop installs, real Brave updates and MSIX association changes, elevated and background-only applications, multiple physical monitors and Windows 11. Exercise Chrome, Edge, Brave and VS Code interactive setup, grouping, permissions and multi-profile use. Confirm long sleep, low disk space, older hardware, keyboard-only screen readers, high contrast and locale changes with native speakers. Validate installer upgrade and uninstall, signing, licensing and optional provider integrations before wider distribution. No public deployment or Git push occurred.

## 12. Run

Open release/0.2.0/Checkpoint/checkpoint.exe. Keep WebView2Loader.dll alongside it. Alternatively, extract the entire portable zip or use the per-user setup executable. Back up an existing library first. See the [quick start](README.md) and [Arabic guide](docs/guide-ar-0.2.md).

## 13. Assistant

Open Assistant for offline help. From Settings → AI Assistant choose a provider, supply an installed Ollama model or an OpenAI model and native API key, then use Test connection. Review the exact body before sending. The [assistant guide](docs/assistant.md) explains endpoints and controls.

## 14. Brave

Load extensions/browser unpacked via brave://extensions. In Integrations enable tabs, Apply, select Brave and register its ID. Click Test connection in the extension. Send reviewed tabs, refresh desktop capture within 15 minutes, and review each restore in the original profile within 10 minutes. The [integration guide](docs/integrations.md) documents the separate host name and observed Windows registry branch.

## 15. Build and distribution

At the repository root install the prerequisites listed in README, run npm.cmd ci and npm.cmd run tauri build -- --bundles nsis. The local build used npm.cmd run build, then cargo build --release --locked --features custom-protocol from src-tauri, and the local Tauri CLI bundle --bundles nsis --ci from the root. See [build and audit instructions](docs/development.md). The independent release directory contains the unpacked desktop application, portable zip, per-user installer and SHA256SUMS.txt. Local checksums detect accidental changes. No Authenticode signing or automatic update channel is configured.
