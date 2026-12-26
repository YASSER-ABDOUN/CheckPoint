# Checkpoint 0.3.1 verification

Run the additional editor-window harness alongside git-scope. Verify that a claimed folder waits for the trusted target window, a sibling path receives no files, and replay opens no duplicate. Test single and mixed invalid tabs, expired receipts, exact hostname matching, stale bulk selections, occupied slots, Unicode password byte boundaries and concurrent migration. Compare the current test report with the historical results before relying on platform support.


Start with [current results](../TESTING_REPORT.md) and [regression inventory](../BUG_TRACKER.md). Use only disposable profiles and isolated fixture databases. See [development commands](development.md). New regression coverage includes protected long-note search and timing, pre-migration copy and OS checks, exact custom selection, retry backoff, screenshot rejection, backup file replacement, duplicate policies, scoped Git metadata and explicit assistant context. The following 0.2.0 tests are historical evidence.

# Checkpoint 0.2.0 verification

Windows 10 x64, 24 December 2026. All tests used disposable data. Run the commands in [development](development.md).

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

## What the tests cover

- The default suite checks protected slots, overwrite rollback, duplicate suppression, concurrent project jobs, schema upgrades, altered data, expired or blocked transfers, two backup formats, unsupported items, URL modes, consent checks and local retrieval. An invalid image named Claude.exe returned Windows 216 on this host. The fixture checks that the method, error code and message survive. A synthetic Brave file changed its bytes and was moved, without launching a browser against user data.
- The native fixture creates a STATIC window to check placement and thumbnail capture. From src-tauri run cargo test --locked --bin checkpoint isolated_restore_windows -- --ignored --nocapture for two delayed temporary windows, window reuse, a no-window launch and cancellation. It compiles tests/desk-fixture.rs with rustc in a temporary directory. Test builds restrict enumeration to fixture PIDs.
- The library benchmark compares full decryption with 40 indexed summaries. It measured 9,137.35 ms and 178.50 ms respectively on synthetic data with 100 projects, 1,000 saves and 11,000 items. This is a single debug run. Startup checks reached Home in 5,503 and 4,101 ms including automation and polling.
- The visual fixture uses Playwright and Chrome with stubbed IPC. Screenshots and horizontal overflow checks cover 1366×768, 1920×1080, 1280×720 and 1024×768, light and dark, English, French and Arabic. Representative screenshots at all four sizes plus the assistant and grid were manually inspected. These checks do not validate live Tauri restore.
- The Brave-specific script requires the standard Program Files installation, a built release executable, rustc and temporary current-user registry access. A fresh Brave 159.1.101.68 profile found an isolated test host in the Google Chrome registry branch. The BraveSoftware branch returned host not found. The follow-up test copies the extension, substitutes a unique test host name, pregrants its optional tab permissions and adds a worker for discovery. A guard verifies the profile inherits the isolated LOCALAPPDATA before the real host is used. The test sends a synthetic tab, copies the encrypted capture to the matching outbox and reopens the stripped URL in Brave. A unique registry key is removed in finally. The settings registration flow, real permission dialog, grouping, multiple browser profiles and user interactions remain manual.
- No paid provider, local model, user API key, personal library or external deployment participated. Connection failure and rate-limit handling are not a substitute for an actual provider streaming test.

## Opt-in workspace exercise


Use a disposable Windows desktop with Chrome and VS Code installed. The ignored test opens two Explorer directories and creates fresh test profiles. It records only the specified new application PIDs and filters Explorer paths to the temporary workspace. The two app windows are requested to close at the end. No normal editor or browser profile should participate. The test verifies two saves after reopening SQLite and reuse of the first workspace while preserving the second. Browser tabs use about:blank, which is deliberately ineligible for the HTTP(S) companion.

```powershell
$env:CHECKPOINT_FIXTURE_CODE = 'C:\path\to\Code.exe'
$env:CHECKPOINT_FIXTURE_CHROME = 'C:\path\to\chrome.exe'
Set-Location src-tauri
cargo test --bin checkpoint two_workspaces -- --ignored --nocapture
```

## Manual extension and release checks

1. In a disposable user profile install the companions using docs/integrations.md. Use a small local Git project with two saved files, VS Code split editors and a modified document. Create regular and private browser windows with nonsensitive test URLs. Pin and group tabs. Open two local Explorer folders.
2. Stage selected regular tabs and editor references, review each in the capture dialog and save to slot 1. Change notes and capture another selection to slot 2. Quit from the tray and restart. Verify project, timestamps, notes, layout and isolation.
3. Restore slot 1, review the pending transfers and complete the browser and editor review steps. Check tab pins, groups, editor focus, scroll, folder reuse and that slot 2 did not change. Test cancellation, missing and moved paths, rejected executable files, excluded sites, stale inbox and disconnected monitors.
4. Verify backup recovery in the same test account. Reject a wrong export password, damaged file and unsupported schema. Confirm imported local paths are unavailable until remapped.
5. Test installer, upgrade and uninstall in disposable Windows 10 and 11 VMs. Test without administrator rights, with offline WebView2, keyboard and assistive technology. Measure idle utilization, startup, database growth and restore timings separately. Do not use fixture timings as minimum-hardware performance guarantees.
