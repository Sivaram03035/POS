<#
.SYNOPSIS
  Run the packaged backend's one-time interactive database setup, elevated.
.DESCRIPTION
  The setup writes backend\.env next to pos-server.exe. Under Program Files that
  requires administrator rights, which the installer already requests.
#>
param(
  [string]$BackendExe = (Join-Path (Split-Path $PSScriptRoot -Parent) "backend\pos-server.exe")
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackendExe)) {
  throw "Backend executable not found: $BackendExe"
}

$exeDir = Split-Path $BackendExe -Parent
try {
  Start-Process -FilePath $BackendExe -ArgumentList "--setup" -WorkingDirectory $exeDir -Verb RunAs -Wait
}
catch {
  throw "Database setup needs administrator rights so the password can be saved to backend\\.env. $($_.Exception.Message)"
}
