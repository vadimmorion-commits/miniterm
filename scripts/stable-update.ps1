# Promote the freshly built exe to the "stable" copy you work in.
# Works even while the stable copy is running: the running file is renamed to *.old,
# the new one is put in place, and you simply restart the app when convenient.
# Takes the exe from the one build folder of scripts\build.ps1 (or pass -Src <exe>).
param([string]$Src = 'C:\Work\miniterm-target\release\miniterm.exe')
$ErrorActionPreference = 'Stop'
$dir = 'C:\Work\miniterm-stable'
$dst = Join-Path $dir 'miniterm.exe'
if (-not (Test-Path $Src)) { Write-Error "Not built yet: $Src"; exit 1 }
$conf = (Get-Content (Join-Path $PSScriptRoot '..\src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json).version
$fv = (Get-Item $Src).VersionInfo.FileVersion
if ($fv -and -not $fv.StartsWith($conf)) { Write-Error "The exe is version $fv but the source is ${conf}: rebuild with scripts\build.ps1"; exit 1 }
New-Item -ItemType Directory -Force $dir | Out-Null
# older *.old files are removed when possible (a running one stays locked: it is skipped, not an error)
Get-ChildItem $dir -Filter 'miniterm.exe.old*' -ErrorAction SilentlyContinue | ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }
$old = $null
if (Test-Path $dst) {
  $old = "miniterm.exe.old." + (Get-Date -Format 'yyyyMMddHHmmss')
  Rename-Item $dst $old -Force
}
try {
  Copy-Item $Src $dst -Force
} catch {
  if ($old) { Rename-Item (Join-Path $dir $old) 'miniterm.exe' -Force }   # roll back: never leave stable without an exe
  Write-Error "Copy failed, the previous stable copy was restored: $_"
  exit 1
}
Write-Host "Stable updated to $fv : $dst  (restart the app to use it)"
