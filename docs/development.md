# Development

The 0.3.1 suites also include `node tests/editor-window.mjs`, `node tests/companions.mjs` after building the Windows release binary, and `node tests/ui-smoke.mjs` after the production frontend build. Inside src-tauri use `cargo test --locked --bin checkpoint -- --ignored --nocapture measure_scale benchmark_library --test-threads=1` for the isolated synthetic benchmarks. Do not run every ignored test indiscriminately. Some require interactive native applications.


Use the prerequisites and run commands in the root README. The Vite server uses loopback port 1420. A web browser alone cannot call the native backend. Use Tauri dev for real functionality.

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
node tests/urls.mjs
node tests/git-scope.mjs
node tests/browser-delivery.mjs
node tests/ui-smoke.mjs
Set-Location src-tauri
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo test --locked --bin checkpoint isolated_restore_windows -- --ignored --nocapture
cargo test --locked --bin checkpoint benchmark_library -- --ignored --nocapture
cargo audit
Set-Location ..
npm.cmd audit
npm.cmd run tauri build -- --bundles nsis
```

The fixture smoke requires Google Chrome and a built frontend. Install cargo-audit with cargo install cargo-audit --locked if needed. The first build needs network access for package registries and installer tools. Bundled assets include Inter and JetBrains Mono from Fontsource. See their package licenses and the dependency lockfiles. Distribution licensing and signing need review before publication.

Keep build products, local tools, real databases and test screenshots out of source control. Use disposable Windows profiles for end-to-end native tests. Do not use a production profile as a test fixture.

Use node tests/companions.mjs after building the release executable. The native fixture sets LOCALAPPDATA to a disposable directory. The optional tests/desktop-smoke.ps1 checks the executable with Windows UI Automation and a disposable WebView2 profile. Close the app before that check. No live workspace scan is required. See [test results](testing.md).

The installer is per-user and expects Evergreen WebView2 on the target. Exit Checkpoint and finish companion transfers before upgrading. Preserve the user data directory. Re-register integrations after executable path changes. Before removal, disable launch at sign-in, unregister companion hosts and remove the optional provider key. Back up first. Uninstall through Windows Settings. Delete only intentionally retired user data after verifying backups. Signing and upgrade tests are prerequisites for public distribution.

The native workflow uses read-only repository access. It builds on Windows, Ubuntu and two macOS runner architectures. It does not publish releases or send packages externally. Run native packaging on the relevant host as described in the [installation guide](install.md). The opt-in two_workspaces test requires its own disposable environment.
