# Promote the freshly built exe to the "stable" copy you work in.
# Works even while the stable copy is running: the running file is renamed to *.old,
# the new one is put in place, and you simply restart the app when convenient.
$src = Join-Path $PSScriptRoot '..\src-tauri\target\release\miniterm.exe'
$dir = 'C:\Work\miniterm-stable'
$dst = Join-Path $dir 'miniterm.exe'
if (-not (Test-Path $src)) { Write-Error "Not built yet: $src"; exit 1 }
New-Item -ItemType Directory -Force $dir | Out-Null
Remove-Item "$dst.old" -Force -ErrorAction SilentlyContinue
if (Test-Path $dst) { Rename-Item $dst 'miniterm.exe.old' -Force }
Copy-Item $src $dst -Force
Write-Host "Stable updated: $dst  (restart the app to use it)"
