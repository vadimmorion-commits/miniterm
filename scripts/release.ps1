# Publish the current build as a GitHub release; running copies offer it as an update.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Notes "what changed"
#
# Versions: if the current version is already released (or -Bump minor|major|patch is given), the FIRST run
# only bumps it in tauri.conf.json, Cargo.toml and package.json and stops. Rebuild (npx tauri build --no-bundle),
# then run the script again: it publishes the new version.
param([string]$Notes = '', [string]$Bump = '')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$conf = Join-Path $root 'src-tauri\tauri.conf.json'
$exe  = Join-Path $root 'src-tauri\target\release\miniterm.exe'
$repo = 'vadimmorion-commits/miniterm'
$ver  = (Get-Content $conf -Raw | ConvertFrom-Json).version
$tag  = "v$ver"
$prev = (gh api user --jq .login) 2>$null
gh auth switch --user vadimmorion-commits | Out-Null
try {
  $already = $false
  gh release view $tag --repo $repo 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) { $already = $true }

  if ($Bump -or $already) {
    if (-not $Bump) { $Bump = 'patch' }
    $p = @($ver.Split('.') | ForEach-Object { [int]$_ })
    switch ($Bump) {
      'major' { $p = @(($p[0] + 1), 0, 0) }
      'minor' { $p = @($p[0], ($p[1] + 1), 0) }
      default { $p = @($p[0], $p[1], ($p[2] + 1)) }
    }
    $new = $p -join '.'
    $targets = @(
      @{ f = $conf;                                         re = '("version"\s*:\s*")' + [regex]::Escape($ver) + '"' },
      @{ f = (Join-Path $root 'package.json');              re = '("version"\s*:\s*")' + [regex]::Escape($ver) + '"' },
      @{ f = (Join-Path $root 'src-tauri\Cargo.toml');      re = '(?m)^(version\s*=\s*")' + [regex]::Escape($ver) + '"' }
    )
    foreach ($x in $targets) {
      $t = [System.IO.File]::ReadAllText($x.f)
      $t = ([regex]$x.re).Replace($t, ('${1}' + $new + '"'), 1)
      [System.IO.File]::WriteAllText($x.f, $t, (New-Object System.Text.UTF8Encoding $false))
    }
    Write-Host "Version $ver -> $new in tauri.conf.json, package.json, Cargo.toml."
    Write-Host "Now rebuild (npx tauri build --no-bundle) and run this script again to publish v$new."
    return
  }

  if (-not (Test-Path $exe)) { throw "Build first: npx tauri build --no-bundle" }
  if (-not $Notes) { $Notes = "MiniTerm $tag" }
  gh release create $tag $exe --repo $repo --title "MiniTerm $tag" --notes $Notes
  Write-Host "Released $tag"
} finally {
  if ($prev -and $prev -ne 'vadimmorion-commits') { gh auth switch --user $prev | Out-Null }
}
