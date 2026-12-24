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
# the one build folder used by scripts\build.ps1 (never src-tauri\target: it may hold an old or foreign build)
$exe  = 'C:\Work\miniterm-target\release\miniterm.exe'
$repo = 'vadimmorion-commits/miniterm'
$ver  = (Get-Content $conf -Raw | ConvertFrom-Json).version
$tag  = "v$ver"
# the release account's token is used for these commands only (GH_TOKEN); the globally active `gh` user is never switched,
# so other sessions that use gh at the same time keep their own account
$prevToken = $env:GH_TOKEN
$env:GH_TOKEN = (gh auth token --user vadimmorion-commits).Trim()
if (-not $env:GH_TOKEN) { throw 'no gh token for vadimmorion-commits' }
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

  if (-not (Test-Path $exe)) { throw "Build first: scripts\build.ps1" }
  # the exe must be the build of THIS version (a stale exe would be published under a new tag)
  $fv = (Get-Item $exe).VersionInfo.FileVersion
  if ($fv -and -not $fv.StartsWith($ver)) { throw "The exe is version $fv but the release is ${ver}: rebuild with scripts\build.ps1" }
  # the tag must point at the commit that is pushed, not at whatever the remote head is
  $sha = (git -C $root rev-parse HEAD).Trim()
  git -C $root fetch origin main --quiet 2>$null
  git -C $root merge-base --is-ancestor $sha origin/main 2>$null
  if ($LASTEXITCODE -ne 0) { throw "HEAD $sha is not pushed to origin/main yet: push first" }
  if (-not $Notes) { $Notes = "MiniTerm $tag" }
  # the SHA-256 of the exe is published next to it: running copies check the download against it before swapping
  $sumDir = Join-Path ([IO.Path]::GetTempPath()) ("mt-rel-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory $sumDir | Out-Null
  $sumFile = Join-Path $sumDir 'miniterm.exe.sha256'
  $hash = (Get-FileHash $exe -Algorithm SHA256).Hash.ToLower()
  [IO.File]::WriteAllText($sumFile, "$hash  miniterm.exe`n")
  try { gh release create $tag $exe $sumFile --repo $repo --target $sha --title "MiniTerm $tag" --notes $Notes }
  finally { Remove-Item $sumDir -Recurse -Force -ErrorAction SilentlyContinue }
  Write-Host "Released $tag"
} finally {
  $env:GH_TOKEN = $prevToken
}
