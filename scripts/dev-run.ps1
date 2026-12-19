# Start a DEV exe with its own data (separate WebView profile + store files), never touching the stable copy.
# Default exe: the newest build in C:\Work\miniterm-builds (made by scripts\build.ps1); or pass a path: dev-run.ps1 -Exe <path>.
# Stops only a previous instance of the same exe (by path).
param([string]$Exe)
if (-not $Exe) {
  $Exe = (Get-ChildItem 'C:\Work\miniterm-builds' -Filter 'miniterm-*.exe' | Where-Object { $_.Name -notmatch 'setup|release' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
}
if (-not $Exe -or -not (Test-Path $Exe)) { throw 'no exe found; run scripts\build.ps1 first' }
$Exe = (Resolve-Path $Exe).Path
Get-Process miniterm -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $Exe } | Stop-Process -Force
Start-Sleep -Milliseconds 500
$data = 'C:\Work\miniterm-dev-data'
New-Item -ItemType Directory -Force $data | Out-Null
$env:WEBVIEW2_USER_DATA_FOLDER = "$data\webview"
$env:MINITERM_DATA_DIR = "$data\store"
Start-Process $Exe
