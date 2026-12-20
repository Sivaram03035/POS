<#
.SYNOPSIS
  Stop and uninstall POSBackendService cleanly.
#>
param(
  [Parameter(Mandatory = $true)][string]$ServiceExe,
  [string]$ServiceName = "POSBackendService"
)

$ErrorActionPreference = "Stop"

$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if (-not $existing) {
  Write-Host "Service '$ServiceName' is not installed."
  return
}

if ($existing.Status -eq "Running") {
  Write-Host "Stopping '$ServiceName'..."
  Stop-Service -Name $ServiceName -Force
}

if (Test-Path $ServiceExe) {
  & $ServiceExe uninstall
} else {
  & sc.exe delete $ServiceName | Out-Null
}
Write-Host "'$ServiceName' removed."
