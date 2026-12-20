<#
.SYNOPSIS
  Ensure POSDatabaseService (or existing PostgreSQL service) is set to Automatic with recovery.
#>
param(
  [string]$ServiceName = "POSDatabaseService"
)

$ErrorActionPreference = "Stop"

$svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if (-not $svc) {
  $pg = Get-Service -Name "postgresql-*" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pg) {
    Write-Host "Found existing PostgreSQL service '$($pg.Name)'. Configuring Automatic startup..."
    Set-Service -Name $pg.Name -StartupType Automatic
    if ($pg.Status -ne "Running") { Start-Service -Name $pg.Name }
    & sc.exe failure $pg.Name reset= 3600 actions= restart/5000/restart/10000/restart/30000 | Out-Null
    return
  }
  throw "Neither '$ServiceName' nor a 'postgresql-*' service was found."
}

Set-Service -Name $ServiceName -StartupType Automatic
if ($svc.Status -ne "Running") { Start-Service -Name $ServiceName }
& sc.exe failure $ServiceName reset= 3600 actions= restart/5000/restart/10000/restart/30000 | Out-Null
Write-Host "'$ServiceName' configured and running."
