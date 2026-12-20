<#
.SYNOPSIS
  Install and start POSBackendService using WinSW.
#>
param(
  [Parameter(Mandatory = $true)][string]$ServiceExe,
  [string]$ServiceName = "POSBackendService",
  [string]$DbServiceName = "POSDatabaseService"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $ServiceExe)) {
  throw "WinSW service executable not found: $ServiceExe"
}

$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "Service '$ServiceName' already exists (Status: $($existing.Status))."
  if ($existing.Status -ne "Running") {
    Start-Service -Name $ServiceName
  }
  return
}

$dbSvc = Get-Service -Name $DbServiceName, "DepartmentStorePOS_PostgreSQL" -ErrorAction SilentlyContinue |
  Where-Object { $_ } | Select-Object -First 1
if ($dbSvc -and $dbSvc.Status -ne "Running") {
  Write-Host "Starting dependency service '$($dbSvc.Name)'..."
  Start-Service -Name $dbSvc.Name
}

Write-Host "Installing '$ServiceName'..."
& $ServiceExe install
if ($LASTEXITCODE -ne 0) { throw "Failed to install $ServiceName" }

# Configure Windows Service Control Manager recovery
& sc.exe failure $ServiceName reset= 3600 actions= restart/5000/restart/10000/restart/30000 | Out-Null

Write-Host "Starting '$ServiceName'..."
Start-Service -Name $ServiceName
Write-Host "'$ServiceName' is running."
