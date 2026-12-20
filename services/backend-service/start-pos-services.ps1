<#
.SYNOPSIS
  Start POS Database and Backend services (or launch pos-server.exe if service is not installed).
#>
param(
  [string]$BackendExe = ""
)

$ErrorActionPreference = "Stop"

function Get-PosService {
  param([string[]]$Names)
  foreach ($name in $Names) {
    $svc = Get-Service -Name $name -ErrorAction SilentlyContinue
    if ($svc) { return $svc }
  }
  return $null
}

function Start-PosServiceOrExe {
  param(
    [object]$Service,
    [string[]]$Names,
    [string]$Exe,
    [string]$Label
  )

  if ($Service) {
    if ($Service.Status -eq "Running") {
      Write-Host "$Label service '$($Service.Name)' is already running."
      return
    }
    try {
      Write-Host "Starting $Label service '$($Service.Name)'..."
      Start-Service -Name $Service.Name -ErrorAction Stop
      return
    } catch {
      Write-Warning "Could not start '$($Service.Name)': $($_.Exception.Message). Trying another name or local executable..."
      foreach ($name in $Names) {
        if ($name -eq $Service.Name) { continue }
        $alt = Get-Service -Name $name -ErrorAction SilentlyContinue
        if (-not $alt -or $alt.Status -eq "Running") { continue }
        try {
          Write-Host "Starting $Label service '$($alt.Name)'..."
          Start-Service -Name $alt.Name -ErrorAction Stop
          return
        } catch {
          Write-Warning "Could not start '$($alt.Name)': $($_.Exception.Message)."
        }
      }
    }
  }

  if ($Exe -and (Test-Path $Exe)) {
    Write-Host "$Label service unavailable; launching $Exe..."
    Start-Process -FilePath $Exe -WorkingDirectory (Split-Path $Exe -Parent)
    return
  }

  Write-Warning "No running $Label service and no usable executable. The POS API will not be reachable over LAN."
}

# Current installers use POSDatabaseService / POSBackendService; older releases
# used DepartmentStorePOS_PostgreSQL / DepartmentStorePOS_API.
$dbNames = @("POSDatabaseService", "DepartmentStorePOS_PostgreSQL")
$apiNames = @("POSBackendService", "DepartmentStorePOS_API")

$db = Get-PosService -Names $dbNames
if (-not $db) {
  $db = Get-Service -Name "postgresql-*" -ErrorAction SilentlyContinue | Select-Object -First 1
}
Start-PosServiceOrExe -Service $db -Names $dbNames -Exe "" -Label "Database"

$api = Get-PosService -Names $apiNames
Start-PosServiceOrExe -Service $api -Names $apiNames -Exe $BackendExe -Label "Backend"
