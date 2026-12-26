# Checkpoint
**0.3.1 · Reliability, Performance & User Experience Update**

Checkpoint saves the applications, files, tabs, window positions and next steps for a project in independent slots. Save files in their editors before leaving. A checkpoint contains metadata, and optionally a thumbnail, rather than copies of your work.

Windows x64 has local build and fixture coverage. Linux and macOS adapters are implemented and awaiting native builds. Read the [capability matrix](CROSS_PLATFORM_STATUS.md), [test results](TESTING_REPORT.md), [installation guide](docs/install.md) and [Arabic quick start](docs/guide-ar-0.3.md).

## Run on Windows 10 or 11

The versioned local delivery folder `release/0.3.1` contains the unsigned per-user installer and portable distribution. Both use the same local database. Back up existing data before upgrading. See the [implementation report](IMPLEMENTATION_REPORT.md). For portable use, extract the complete ZIP first. Keep `WebView2Loader.dll` next to `checkpoint.exe`. Run `checkpoint.exe` normally, without administrator privileges. The portable build uses the same Windows account data directory as the installed build.

Use the per-user setup executable in `src-tauri/target/release/bundle/nsis` if built, or launch `src-tauri/target/release/checkpoint.exe`. Install the Microsoft Edge WebView2 Evergreen Runtime first. This build skips the runtime downloader. Local builds are unsigned. Verify the source and build on a machine you trust.

For source builds install Node.js 24 LTS with npm, stable Rust via rustup, Visual Studio Build Tools with Desktop development with C++ and the Windows SDK, and WebView2. Install Git and VS Code for optional editor metadata. In PowerShell at the project root run

```powershell
npm.cmd ci
npm.cmd run tauri dev
npm.cmd run tauri build -- --bundles nsis
```

The local development machine also has an ignored, project-only GNU build environment. Run `. ./tools/local.ps1` in PowerShell before Cargo or Tauri commands when using that toolchain. Avoid mixing MSVC and GNU artifacts in one target directory.

If PowerShell script files are disabled, these commands select the same local tools for the current terminal only. They do not change execution policy.

```powershell
$env:CARGO_HOME = "$PWD\.tools\cargo"
$env:RUSTUP_HOME = "$PWD\.tools\rustup"
$env:Path = "$env:CARGO_HOME\bin;$PWD\.tools\mingw64\bin;$env:Path"
npm.cmd run tauri dev
```

## First session

1. Pick the capture categories. Browser and editor items require [companion setup](docs/integrations.md). Approving quick and automatic capture is optional.
2. Open Edit project and associate a folder, application names or browser domains. The default scope selects project resources only. You can also add a file in the capture preview. Its first ten numbered slots are independent. Click an empty slot or press Ctrl+Shift+S. Review windows and folders, add local documents or terminal directories and deselect private items.
3. Enter the name, stopping point and next task. Protect the save to prevent changes until explicitly unlocked. Save. Repeat in another slot.
4. Click a save for the resizable inspector. Choose Health to check resources or Restore to review availability. Choose the mode, check the list and open only trusted resources. Never rely on Checkpoint to preserve unsaved work.
5. Use the overflow menu for editing, history, comparison, export or removal. Recovery uses a free slot. Quick and automatic saves have their own rolling histories. Set the automatic interval separately for each project in Settings.

## What changed in 0.3.1

- Refresh the capture preview to update running resources while keeping eligible manual additions. Choose the target project next to Quick save.
- Settings → Restore offers an optional safety quick save. It follows the selected project scope. Approximate positioning and unconfirmed launches have separate report counts.
- Use Recently Deleted to recover a selection or to review permanent removal. Undo is available briefly after moving records to the trash or changing project archive status.
- Use Settings → Storage to see SQLite and backup file sizes, check the next scheduled attempt or open the application data folder. For performance results and measurement limits see [Performance](PERFORMANCE_REPORT.md).
- Settings → Appearance accepts local JPEG and PNG backgrounds. Apply commits an optimized copy. Solid and performance presets disable the wallpaper.
- Both companions should match the desktop version. Review transfers in the intended profile or trusted workspace.

## Daily use

Ctrl+K opens keyboard search. Use Up, Down and Enter to select a project, checkpoint, help topic or action. Ctrl+Alt+S requests a quick save. Edit a project to set roots, executable names, browser domains and exclusions. Set a scope before enabling automation. An empty project scope excludes ambiguous resources. Review the [integration guide](docs/integrations.md) before using Brave, Chrome, Edge or VS Code.

Use the floating Assistant button or Ctrl+Shift+A for offline guidance. Minimize it to keep your place. In Settings → Appearance, select Glass Dark, Glass Light or System. Enable Transparency, leave Performance mode off and choose Apply. The blur and opacity sliders adjust the translucent panes. Solid themes and reduced-transparency settings remain available. No model, internet connection or key is required. [Optional models](docs/assistant.md) require manual configuration and request review. Open Settings → Diagnostics for a sanitized report. The [troubleshooting guide](docs/troubleshooting.md) explains partial results.

## Local data and recovery

On Windows the database is `%LOCALAPPDATA%\app.checkpoint.local\checkpoint.sqlite`. Use Settings → Storage → Create backup to create a consistent account-bound SQLite backup. Store it privately. In Settings → Storage, review a local backup or an encrypted portable archive. Recovery adds projects. It leaves your current library intact. See [backup and recovery](docs/recovery.md) and [schema migrations](docs/migrations.md). For portability use a unique passphrase of 12–512 UTF-8 bytes and keep a separate copy of the actual files.

See [development](docs/development.md), [architecture](docs/architecture.md), [security](SECURITY.md), [privacy](docs/privacy.md), [known limitations](docs/limitations.md) and [testing](docs/testing.md).


A transfer waits for the matching companion to confirm individual items. Review incomplete items before trying again. See the [issue tracker](BUG_TRACKER.md) and [release preparation](docs/release.md).
