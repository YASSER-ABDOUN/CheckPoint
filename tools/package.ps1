$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'Frontend failed' }
    cargo build --locked --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
    if ($LASTEXITCODE) { throw 'Native build failed' }
    & .\node_modules\.bin\tauri.cmd bundle --bundles nsis --ci
    if ($LASTEXITCODE) { throw 'Installer build failed' }
    Get-ChildItem -Path src-tauri/target/release/bundle/nsis/*.exe | Get-FileHash -Algorithm SHA256
} finally {
    Pop-Location
}
