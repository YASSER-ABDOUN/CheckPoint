# Testing Checkpoint

## Local verification on Windows 10 x64

- Production frontend build, TypeScript strict checking, ESLint, five Vitest tests and isolated browser UI smoke passed. Browser smoke used fixture IPC. Reviewed the dark home view at 1366 × 768 and Arabic settings at 900 × 600.
- Rust formatting, Clippy with warnings denied, six default unit tests and the native permission integration test passed. The optional desktop exercise passed separately using the Windows 10 Notepad executable in CHECKPOINT_FIXTURE_CODE. Chrome and Notepad were detected along with two Explorer folders. The test reopened the database, reused the fixture resources and verified that the second save stayed identical. VS Code declined to start a fresh profile while an update was in progress. No user session was closed.
- The optimized executable reached Home twice through Windows UI Automation using an isolated data profile. The observed times were 3,706 ms including onboarding and 4,512 ms on the second launch, including process startup, accessibility automation and polling. These measurements do not establish a performance target.
- Run `node tests/companions.mjs` after a release build for the host protocol test. Both protocols passed with synthetic data, temporary DPAPI preferences, wrong-type rejection and one-time restore queues. Live browser and editor extension UI round trips are still outstanding.
- npm audit reported zero vulnerabilities. cargo audit reported no vulnerabilities after upgrading libsqlite3-sys to 0.39.1. Three unmaintained package warnings remain for zbus_names, zvariant and zvariant_derive in the cross-platform lockfile. None appeared in the Windows x64 GNU cargo tree.
- The NSIS installer was built and hashed. Installing, upgrading, uninstalling, Windows 11, multiple physical monitors, assistive technology, light mode visual review, recovery from backups and older-laptop performance still need validation.

Run the commands in development.md after installing dependencies. Rust tests use temporary folders, protected records and synthetic data. The Win32 fixture creates its own small STATIC window for thumbnail and disconnected monitor testing. The integration test runs the binary with a temporary LOCALAPPDATA directory and verifies that disabled or unregistered companions cannot stage references.

The Playwright UI smoke uses a headless Chrome profile with an isolated in-memory IPC fixture. It exercises capture with the keyboard, create, success, restore preview, project navigation, palette access and Arabic RTL at laptop widths. It does not start real workspace applications. To run the release WebView2 startup test use tests/desktop-smoke.ps1 with no other Checkpoint instance running. It creates separate desktop and WebView2 profile folders under .tools and closes only the test process's window.

## Opt-in workspace exercise

Use a disposable Windows desktop with Chrome and VS Code installed. The ignored test opens two Explorer directories and creates fresh test profiles. It records only the specified new application PIDs and filters Explorer paths to the temporary workspace. The two app windows are requested to close at the end. No normal editor or browser profile should participate. The test verifies two saves after reopening SQLite and reuse of the first workspace while preserving the second. Browser tabs use about:blank, which is deliberately ineligible for the HTTP(S) companion.

```powershell
$env:CHECKPOINT_FIXTURE_CODE = 'C:\path\to\Code.exe'
$env:CHECKPOINT_FIXTURE_CHROME = 'C:\path\to\chrome.exe'
cargo test --manifest-path src-tauri/Cargo.toml --bin checkpoint two_workspaces -- --ignored --nocapture
```

## Manual extension and release checks

1. In a disposable user profile install the companions using docs/integrations.md. Use a small local Git project with two saved files, VS Code split editors and a modified document. Create regular and private browser windows with nonsensitive test URLs. Pin and group tabs. Open two local Explorer folders.
2. Stage selected regular tabs and editor references, review each in the capture dialog and save to slot 1. Change notes and capture another selection to slot 2. Quit from the tray and restart. Verify project, timestamps, notes, layout and isolation.
3. Restore slot 1, choose the companion modes and complete the browser and editor review steps. Check tab pins, groups, editor focus, scroll, folder reuse and that slot 2 did not change. Test cancellation, missing and moved paths, rejected executable files, excluded sites, stale inbox and disconnected monitors.
4. Verify backup recovery in the same test account. Reject a wrong export password, damaged file and unsupported schema. Confirm imported local paths are unavailable until remapped.
5. Test installer, upgrade and uninstall in disposable Windows 10 and 11 VMs. Test without administrator rights, with offline WebView2, keyboard and assistive technology. Measure idle utilization, startup, database growth and restore timings separately. Do not use fixture timings as minimum-hardware performance guarantees.
