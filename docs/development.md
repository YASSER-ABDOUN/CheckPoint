# Development

Use the prerequisites and run commands in the root README. The Vite server uses loopback port 1420. A web browser alone cannot call the native backend. Use Tauri dev for real functionality.

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
node tests/ui-smoke.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
npm.cmd audit
cargo audit --file src-tauri/Cargo.lock
npm.cmd run tauri build -- --bundles nsis
```

The fixture smoke requires Google Chrome and a built frontend. Install cargo-audit with cargo install cargo-audit --locked if needed. The first build needs network access for package registries and installer tools. Bundled assets include Inter and JetBrains Mono from Fontsource. See their package licenses and the dependency lockfiles. Distribution licensing and signing need review before publication.

Keep build products, local tools, real databases and test screenshots out of source control. Use disposable Windows profiles for end-to-end native tests. Do not use a production profile as a test fixture.
