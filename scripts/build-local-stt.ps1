# Builds the optional local recognition program (addons\local-stt, GPL-3.0) into the one cargo target folder and
# prints its SHA-256: put that value into src-tauri\src\local_stt.rs before publishing the file in a release.
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..')
# privacy: no user name / local paths inside the exe; static CRT: runs without the Visual C++ runtime
$env:RUSTFLAGS = "--remap-path-prefix=$env:USERPROFILE=C:\home --remap-path-prefix=C:\Work=C:\src -C target-feature=+crt-static"
$env:CARGO_TARGET_DIR = 'C:\Work\miniterm-target'
(Get-Process -Id $PID).PriorityClass = 'BelowNormal'
if (-not $env:CARGO_BUILD_JOBS) { $env:CARGO_BUILD_JOBS = '4' }
cargo build --release --manifest-path (Join-Path $repo 'addons\local-stt\Cargo.toml')
if ($LASTEXITCODE -ne 0) { throw "cargo build failed ($LASTEXITCODE)" }
$exe = 'C:\Work\miniterm-target\release\tinyasr-server.exe'
Write-Host ("{0}  {1:N1} MB  sha256 {2}" -f $exe, ((Get-Item $exe).Length / 1MB), (-join ([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($exe)) | ForEach-Object { $_.ToString('x2') })))
