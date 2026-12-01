# Start the DEV build with its own data (separate WebView profile + store files),
# and stop only the previous DEV instance (by exe path) - never the stable copy.
$exe = (Resolve-Path (Join-Path $PSScriptRoot '..\src-tauri\target\release\miniterm.exe')).Path
Get-Process miniterm -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $exe } | Stop-Process -Force
Start-Sleep -Milliseconds 500
$data = 'C:\Work\miniterm-dev-data'
New-Item -ItemType Directory -Force $data | Out-Null
$env:WEBVIEW2_USER_DATA_FOLDER = "$data\webview"
$env:MINITERM_DATA_DIR = "$data\store"
Start-Process $exe
