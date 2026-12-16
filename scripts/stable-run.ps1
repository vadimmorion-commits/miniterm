# Start the stable copy (your everyday MiniTerm). Does nothing if it is already running.
$exe = 'C:\Work\miniterm-stable\miniterm.exe'
$run = Get-Process miniterm -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $exe }
if ($run) { Write-Host "Stable already running (pid $($run.Id))"; exit 0 }
Start-Process $exe
