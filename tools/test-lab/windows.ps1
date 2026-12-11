# 孤帆 Test Lab worker for a Windows gaming laptop. Served by the hub with its address filled in; run in PowerShell:
#   iex (curl.exe -sk __HUB__/lab/windows.ps1 | Out-String)
# Trusts the hub's LAN certificate for this Windows user (Windows asks once), then opens a dedicated Chrome profile on
# the lab page, which keeps taking jobs. Set $LabDevice before running to change the device name; set $LabAtLogon = 1
# to start it again whenever you sign in.
$ErrorActionPreference = 'Stop'
$hub = '__HUB__'
$device = if ($LabDevice) { $LabDevice } else { 'razer' }
$dir = Join-Path $env:LOCALAPPDATA 'LonelySailLab'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$cert = Join-Path $dir 'hub.crt'
curl.exe -sk "$hub/lab/cert.crt" -o $cert
$thumb = (New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 $cert).Thumbprint
if (-not (Test-Path "Cert:\CurrentUser\Root\$thumb")) { Import-Certificate -FilePath $cert -CertStoreLocation Cert:\CurrentUser\Root | Out-Null }
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not $chrome) { throw 'Chrome not found' }
# Windows picks a laptop's GPU per executable, so the integrated GPU gets its own browser: Edge, set to Power saving
# (the same switch as Settings > System > Display > Graphics). Chrome stays on the discrete GPU. Both pages share one
# GPU lock on the hub (machine=$device), so they never measure at the same time.
$gpuPrefs = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'
New-Item -Path $gpuPrefs -Force | Out-Null
Set-ItemProperty -Path $gpuPrefs -Name $chrome -Value 'GpuPreference=2;'
if (Test-Path $edge) { Set-ItemProperty -Path $gpuPrefs -Name $edge -Value 'GpuPreference=1;' }
# Background throttling off so an unfocused window still runs at the display rate; high-performance GPU on hybrid laptops.
$chromeArgs = @("--user-data-dir=$dir\profile", '--no-first-run', '--no-default-browser-check', '--start-maximized',
  '--force-high-performance-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', "$hub/lab?device=$device&machine=$device&auto")
Start-Process -FilePath $chrome -ArgumentList $chromeArgs
if (Test-Path $edge) {
  Start-Process -FilePath $edge -ArgumentList @("--user-data-dir=$dir\profile-igpu", '--no-first-run', '--no-default-browser-check', '--start-maximized',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    "$hub/lab?device=$device-igpu&machine=$device&auto")
}
if ($LabAtLogon) {
  $action = New-ScheduledTaskAction -Execute $chrome -Argument ($chromeArgs -join ' ')
  Register-ScheduledTask -TaskName 'LonelySail Test Lab' -Action $action -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Force | Out-Null
}
Write-Host "Test lab worker '$device' is on $hub. Keep the Chrome window open; plug in the charger for performance runs."
