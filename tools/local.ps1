$root = Split-Path -Parent $PSScriptRoot
$env:CARGO_HOME = Join-Path $root '.tools\cargo'
$env:RUSTUP_HOME = Join-Path $root '.tools\rustup'
$compiler = Join-Path $root '.tools\mingw64\bin'
if (!(Test-Path (Join-Path $compiler 'gcc.exe'))) { throw 'Local GNU toolchain unavailable. Use the normal Rust MSVC environment.' }
$env:Path = "$env:CARGO_HOME\bin;$compiler;$env:Path"
