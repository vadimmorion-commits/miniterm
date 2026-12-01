# Publish the current build as a GitHub release; running copies offer it as an update.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Notes "what changed"
# Bump "version" in src-tauri\tauri.conf.json (and Cargo.toml / package.json) BEFORE running.
param([string]$Notes = '')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$ver  = (Get-Content (Join-Path $root 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json).version
$tag  = "v$ver"
$exe  = Join-Path $root 'src-tauri\target\release\miniterm.exe'
$repo = 'vadimmorion-commits/miniterm'
if (-not (Test-Path $exe)) { throw "Build first: npx tauri build --no-bundle" }
$prev = (gh api user --jq .login) 2>$null
gh auth switch --user vadimmorion-commits | Out-Null
try {
  if (-not $Notes) { $Notes = "MiniTerm $tag" }
  gh release create $tag $exe --repo $repo --title "MiniTerm $tag" --notes $Notes
  Write-Host "Released $tag"
} finally {
  if ($prev -and $prev -ne 'vadimmorion-commits') { gh auth switch --user $prev | Out-Null }
}
