# Checkpoint contributor instructions

- Read README.md and ROADMAP.md before changing behavior. Target x64 Windows with stable Rust, Tauri 2 and strict TypeScript. Use tools/local.ps1 only for the local ignored GNU environment.
- Run npm.cmd run build, npm.cmd test, npm.cmd run lint, cargo fmt, cargo clippy and cargo test. Rust commands run inside src-tauri. See docs/development.md for full commands and audits.
- React components render data. Keep selection and comparison helpers in src/model.ts, state and IPC in src/store.ts, and privileged actions in Rust. Match TypeScript names to Serde camelCase. Use semantic tokens, logical directions and translations in src/strings.ts.
- Keep native effects inside platform.rs and bridge.rs. Never add a generic path opener, script execution, arbitrary shell parameters or remote frontend content. Restore requests use saved IDs and item indices. Preserve DPAPI and strict portable import validation.
- Migrate SQLite transactionally. Do not repurpose numbered slots for quick or automatic saves. Keep exclusions opt-out-safe and capture opt-in. Never test against the user's open workspace or real database. Use temporary fixtures.
- Update tests, limitations and release status with feature changes. Keep generated local tooling and build outputs ignored. Do not publish or push without explicit permission.
