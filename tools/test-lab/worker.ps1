# LonelySail Test Lab worker loop, started hidden by windows.ps1 (and at sign-in with $LabAtLogon): opens the lab browsers, then
# asks the hub every 10 s whether to restart them. An agent sends `npm run lab -- restart <machine>` when a browser stops
# offering a GPU (Chrome turns it off for the session after GPU process crashes), so nobody has to reach the laptop.
param([string]$Device = 'razer')
$hub = '__HUB__'
$dir = Join-Path $env:LOCALAPPDATA 'LonelySailLab'
$PID | Set-Content (Join-Path $dir 'worker.pid')
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
# Background throttling off so an unfocused window still runs at the display rate; high-performance GPU on hybrid laptops.
# No limit on GPU process restarts: past three crashes Chrome otherwise drops WebGL and WebGPU until it is restarted.
$common = @('--no-first-run', '--no-default-browser-check', '--start-maximized', '--disable-gpu-process-crash-limit',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows')
function Start-LabBrowsers {
  Start-Process -FilePath $chrome -ArgumentList (@("--user-data-dir=$dir\profile", '--force-high-performance-gpu') + $common + "$hub/lab?device=$Device&machine=$Device&auto")
  if (Test-Path $edge) { Start-Process -FilePath $edge -ArgumentList (@("--user-data-dir=$dir\profile-igpu") + $common + "$hub/lab?device=$Device-igpu&machine=$Device&auto") }
}
# Only the browsers on the lab's own profiles: the owner's everyday Chrome and Edge stay open.
function Stop-LabBrowsers {
  Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" |
    Where-Object { $_.CommandLine -like "*--user-data-dir=$dir\profile*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
# Browsers a previous run left open would only take a new tab and keep their old switches.
Stop-LabBrowsers
Start-LabBrowsers
while ($true) {
  Start-Sleep -Seconds 10
  $order = curl.exe -sk --max-time 5 "$hub/lab/restart?machine=$Device"
  if ($order -eq 'restart') { Stop-LabBrowsers; Start-Sleep -Seconds 3; Start-LabBrowsers }
}
