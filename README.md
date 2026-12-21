# Checkpoint
**Save your work. Resume your world.**

Windows x64 desktop application for saving and reopening workspace references. Save files in their editors before leaving. A checkpoint contains metadata, and optionally a thumbnail, rather than copies of your work.

## Run on Windows 10 or 11

The local delivery folder `release` contains an x64 setup program, a portable ZIP with both companion extensions and a source archive. For portable use, extract the complete ZIP first. Keep `WebView2Loader.dll` next to `checkpoint.exe`. Run `checkpoint.exe` normally, without administrator privileges. The portable build uses the same Windows account data directory as the installed build.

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
2. Select a project in the sidebar. Its first ten numbered slots are independent. Click an empty slot or press Ctrl+Shift+S. Review windows and folders, add local documents or terminal directories and deselect private items.
3. Enter the name, stopping point and next task. Protect the save to prevent changes until explicitly unlocked. Save. Repeat in another slot.
4. Click a save to see **Where was I?** or choose Restore to review availability. Choose the mode, check the list and open only trusted resources. Never rely on Checkpoint to preserve unsaved work.
5. Use the overflow menu for editing, history, comparison, export or removal. Recovery uses a free slot. Quick and automatic saves have their own rolling histories. Set the automatic interval separately for each project in Settings.

## Local data and recovery

The database is `%LOCALAPPDATA%\app.checkpoint.local\checkpoint.sqlite`. Use Settings → Storage → Create backup to create a consistent account-bound SQLite backup. Store it privately. To recover, quit via the tray, stop companion transfers, and copy the whole existing data folder somewhere safe. Move the original database and matching journal files into a separate recovery folder. Copy the backup into the data directory as `checkpoint.sqlite` under the original Windows user profile. Relaunch and verify saves before removing any copies. Keep the original files if recovery fails. Database recovery never restores actual documents.

Use the export action and a unique passphrase of 12 or more characters for portable transfers. Choose a new file name. Review imports carefully and explicitly re-link local resources. Forgotten passphrases cannot be recovered.

See [development](docs/development.md), [architecture](docs/architecture.md), [security](SECURITY.md), [privacy](docs/privacy.md), [known limitations](docs/limitations.md) and [testing](docs/testing.md).
