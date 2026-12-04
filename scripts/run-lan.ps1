#requires -Version 5.1
<#
  LAN development launcher for the Parking System.

  - Reads the ports from the existing project configuration (server/.env PORT, client Vite port).
  - Detects the machine's private LAN IPv4 address.
  - Adds the LAN frontend origin to CLIENT_ORIGIN for the backend process only.
  - Starts backend and frontend in separate PowerShell windows (logs stay visible).
  - Prints localhost and LAN URLs and waits for both services to answer.

  Nothing here changes business logic, auth, the Prisma schema or CORS rules. CORS stays an
  explicit allow-list; only the detected LAN frontend origin is added for this run.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Read-DotEnvValue {
  param([string]$Path, [string]$Key)
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  $pattern = "^\s*" + [regex]::Escape($Key) + "\s*="
  $line = Get-Content -LiteralPath $Path | Where-Object { $_ -match $pattern } | Select-Object -Last 1
  if (-not $line) { return $null }
  $value = ($line -split "=", 2)[1].Trim()
  return $value.Trim('"').Trim("'")
}

function Test-PrivateIPv4 {
  param([string]$Address)
  if ($Address -match '^10\.') { return $true }
  if ($Address -match '^192\.168\.') { return $true }
  if ($Address -match '^172\.(1[6-9]|2[0-9]|3[0-1])\.') { return $true }
  return $false
}

function Get-LanIPv4 {
  # Prefer the interface that owns the default route.
  try {
    $route = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction Stop |
      Where-Object { $_.NextHop -ne "0.0.0.0" } |
      Sort-Object RouteMetric |
      Select-Object -First 1
    if ($route) {
      $candidate = Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
        Select-Object -First 1 -ExpandProperty IPAddress
      if ($candidate -and (Test-PrivateIPv4 $candidate)) { return $candidate }
    }
  } catch { }

  # Fallback: any private address, preferring Wi-Fi/Ethernet adapters.
  try {
    $all = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
      Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and (Test-PrivateIPv4 $_.IPAddress) }
    $preferred = $all |
      Where-Object { $_.InterfaceAlias -match 'Wi-?Fi|Ethernet|LAN' } |
      Select-Object -First 1 -ExpandProperty IPAddress
    if ($preferred) { return $preferred }
    $first = $all | Select-Object -First 1 -ExpandProperty IPAddress
    if ($first) { return $first }
  } catch { }

  # Last resort: UDP route lookup (does not send data).
  try {
    $socket = New-Object System.Net.Sockets.Socket(
      [System.Net.Sockets.AddressFamily]::InterNetwork,
      [System.Net.Sockets.SocketType]::Dgram,
      [System.Net.Sockets.ProtocolType]::Udp
    )
    $socket.Connect("8.8.8.8", 80)
    $address = $socket.LocalEndPoint.Address.ToString()
    $socket.Close()
    if ($address -and $address -notmatch '^(127\.|0\.0\.0\.0)') { return $address }
  } catch { }

  return $null
}

function Get-ListeningProcesses {
  param([int[]]$Ports)
  $found = @()
  foreach ($port in $Ports) {
    $found += Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
  }
  return $found
}

$backendPort = 4000
$configuredBackendPort = Read-DotEnvValue (Join-Path $root "server\.env") "PORT"
if ($configuredBackendPort -and $configuredBackendPort -match '^\d+$') {
  $backendPort = [int]$configuredBackendPort
}

$frontendPort = 5173
$viteConfig = Get-Content -LiteralPath (Join-Path $root "client\vite.config.ts") -Raw
if ($viteConfig -match 'port\s*:\s*(\d+)') {
  $frontendPort = [int]$Matches[1]
}

$lanIp = Get-LanIPv4

# Preserve any origins already configured in server/.env, then add loopback + the detected LAN origin.
$origins = New-Object System.Collections.Generic.List[string]
$configuredOrigins = Read-DotEnvValue (Join-Path $root "server\.env") "CLIENT_ORIGIN"
if ($configuredOrigins) {
  foreach ($origin in ($configuredOrigins -split ',')) {
    $clean = $origin.Trim().TrimEnd('/')
    if ($clean) { $origins.Add($clean) }
  }
}
$origins.Add("http://localhost:$frontendPort")
$origins.Add("http://127.0.0.1:$frontendPort")
if ($lanIp) { $origins.Add("http://${lanIp}:$frontendPort") }
$clientOrigin = (($origins | Select-Object -Unique) -join ',')

$busy = Get-ListeningProcesses @($backendPort, $frontendPort)
if ($busy) {
  Write-Host ""
  Write-Host "ERROR: one or more required ports are already in use." -ForegroundColor Red
  $busy | Select-Object LocalAddress, LocalPort, OwningProcess | Format-Table -AutoSize | Out-String | Write-Host
  Write-Host "Close the app that owns these ports (Ctrl+C in its window), or stop the PIDs above," -ForegroundColor Yellow
  Write-Host "then run run_all.bat again. No duplicate processes were started." -ForegroundColor Yellow
  exit 1
}

Write-Host ""
Write-Host "Parking System - LAN development startup" -ForegroundColor Cyan
Write-Host ("Project: {0}" -f $root) -ForegroundColor DarkGray
Write-Host ("Ports:   backend {0}, frontend {1} (read from project config)" -f $backendPort, $frontendPort) -ForegroundColor DarkGray
Write-Host ""

$backendCommand = @"
`$env:HOST = '0.0.0.0'
`$env:CLIENT_ORIGIN = '$clientOrigin'
Write-Host 'Backend: HOST=0.0.0.0 CLIENT_ORIGIN=$clientOrigin' -ForegroundColor DarkGray
npm run dev:server
"@

$frontendCommand = @"
`$env:VITE_API_PROXY_TARGET = 'http://127.0.0.1:$backendPort'
Write-Host 'Frontend: host 0.0.0.0, proxy -> http://127.0.0.1:$backendPort' -ForegroundColor DarkGray
npm run dev:client
"@

# Use the absolute path to the PowerShell host so the launcher works even when the
# WindowsPowerShell folder is missing from PATH.
$powershellExe = Join-Path $PSHOME "powershell.exe"
if (-not (Test-Path -LiteralPath $powershellExe)) { $powershellExe = "powershell.exe" }

Start-Process -FilePath $powershellExe -WorkingDirectory $root `
  -ArgumentList @("-NoExit", "-NoProfile", "-Command", $backendCommand)
Start-Process -FilePath $powershellExe -WorkingDirectory $root `
  -ArgumentList @("-NoExit", "-NoProfile", "-Command", $frontendCommand)

# Wait for both services so startup failures are reported clearly.
$deadline = (Get-Date).AddSeconds(45)
$backendReady = $false
$frontendReady = $false
while ((Get-Date) -lt $deadline -and (-not $backendReady -or -not $frontendReady)) {
  if (-not $backendReady) {
    try {
      $health = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://127.0.0.1:$backendPort/api/health"
      if ($health.StatusCode -eq 200) { $backendReady = $true }
    } catch { }
  }
  if (-not $frontendReady) {
    try {
      $page = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://127.0.0.1:$frontendPort/"
      if ($page.StatusCode -eq 200) { $frontendReady = $true }
    } catch { }
  }
  if (-not $backendReady -or -not $frontendReady) { Start-Sleep -Milliseconds 700 }
}

Write-Host ""
if ($backendReady -and $frontendReady) {
  Write-Host "Services are up." -ForegroundColor Green
} else {
  Write-Host "Startup check failed:" -ForegroundColor Red
  if (-not $backendReady) { Write-Host ("  - Backend did not answer on http://127.0.0.1:{0}/api/health" -f $backendPort) -ForegroundColor Red }
  if (-not $frontendReady) { Write-Host ("  - Frontend did not answer on http://127.0.0.1:{0}/" -f $frontendPort) -ForegroundColor Red }
  Write-Host "Read the backend/frontend windows that were opened for the real error." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Local:" -ForegroundColor Cyan
Write-Host ("  Frontend: http://localhost:{0}" -f $frontendPort)
Write-Host ("  Backend:  http://localhost:{0}" -f $backendPort)
Write-Host ""
if ($lanIp) {
  Write-Host "LAN:" -ForegroundColor Cyan
  Write-Host ("  Frontend: http://{0}:{1}" -f $lanIp, $frontendPort)
  Write-Host ("  Backend:  http://{0}:{1}" -f $lanIp, $backendPort)
  Write-Host ""
  Write-Host "Open the LAN Frontend URL on the other device(s). Admin and User use the same URL." -ForegroundColor Green
  Write-Host "If another device cannot connect, allow TCP $backendPort and $frontendPort on the Private firewall profile:" -ForegroundColor Yellow
  Write-Host ("  New-NetFirewallRule -DisplayName 'Parking System Backend ({0})' -Direction Inbound -Protocol TCP -LocalPort {0} -Action Allow -Profile Private" -f $backendPort) -ForegroundColor DarkGray
  Write-Host ("  New-NetFirewallRule -DisplayName 'Parking System Frontend ({0})' -Direction Inbound -Protocol TCP -LocalPort {0} -Action Allow -Profile Private" -f $frontendPort) -ForegroundColor DarkGray
} else {
  Write-Host "LAN:" -ForegroundColor Yellow
  Write-Host "  No private IPv4 address was detected. Connect to Wi-Fi/Ethernet and run again." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Keep the two service windows open. Close them (or press Ctrl+C in each) to stop the app." -ForegroundColor DarkGray

if (-not $backendReady -or -not $frontendReady) { exit 1 }
exit 0
