# One-folder build: compiles into C:\Work\miniterm-target (always the same flags, so no duplicate artifacts),
# then copies only miniterm.exe to C:\Work\miniterm-builds and keeps the newest 2 exes (a running one is never deleted).
# Disk rule: at most two folders for builds (miniterm-target + miniterm-builds). Use -Installer to also make the NSIS setup.
param([switch]$Installer)
$ErrorActionPreference = 'Stop'
$repo   = Resolve-Path (Join-Path $PSScriptRoot '..')
$target = 'C:\Work\miniterm-target'
$out    = 'C:\Work\miniterm-builds'
$ver    = (Get-Content (Join-Path $repo 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json).version

# privacy: no user name / local paths inside the exe
$env:RUSTFLAGS = '--remap-path-prefix=C:\Users\vadym.zub=C:\home --remap-path-prefix=C:\Work=C:\src'
$env:CARGO_TARGET_DIR = $target

# a build must not squeeze the rest of the machine out of memory (the window and the browser start paging and everything lags):
# run at below-normal priority (children inherit it) and limit parallel rustc jobs to what the free memory allows (~1.5 GB each)
(Get-Process -Id $PID).PriorityClass = 'BelowNormal'
$freeGb = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
$cores  = [Environment]::ProcessorCount
$jobs   = [Math]::Max(2, [Math]::Min([Math]::Floor($cores / 2), [Math]::Floor($freeGb / 1.5)))
if (-not $env:CARGO_BUILD_JOBS) { $env:CARGO_BUILD_JOBS = "$jobs" }
Write-Host ("build: {0} parallel jobs (cores {1}, free RAM {2:N1} GB), below-normal priority" -f $env:CARGO_BUILD_JOBS, $cores, $freeGb)

# never build over a running exe from the target folder
Get-Process miniterm -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$target*" } | ForEach-Object { throw "miniterm from $target is running (pid $($_.Id)); close it first" }

Push-Location $repo
try {
  if ($Installer) { npx tauri build --bundles nsis } else { npx tauri build --no-bundle }
  if ($LASTEXITCODE -ne 0) { throw "tauri build failed ($LASTEXITCODE)" }
} finally { Pop-Location }

New-Item -ItemType Directory -Force $out | Out-Null
$name = "miniterm-$ver-$(Get-Date -Format 'yyyyMMdd-HHmm').exe"
Copy-Item (Join-Path $target 'release\miniterm.exe') (Join-Path $out $name) -Force
if ($Installer) { Get-ChildItem (Join-Path $target 'release\bundle\nsis') -Filter *.exe | ForEach-Object { Copy-Item $_.FullName (Join-Path $out $_.Name) -Force } }

# keep the newest 2 exes (+ the setup), skip anything that is running
$running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$out*" } | ForEach-Object { $_.Path })
Get-ChildItem $out -Filter 'miniterm-*.exe' | Sort-Object LastWriteTime -Descending | Select-Object -Skip 2 |
  Where-Object { $running -notcontains $_.FullName } | Remove-Item -Force
Write-Host "built: $(Join-Path $out $name)"
Get-ChildItem $out | Select-Object Name, @{n='MB';e={[math]::Round($_.Length/1MB,1)}}
