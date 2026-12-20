<#
.SYNOPSIS
  Create a PostgreSQL backup using pg_dump (-Fc).
#>
param(
  [string]$PgBinDir = "",
  [string]$DbHost = "127.0.0.1",
  [int]$DbPort = 5432,
  [string]$DbName = "pos",
  [string]$DbUser = "postgres",
  [string]$DbPassword = "",
  [string]$BackupDir = "database\backup",
  [int]$KeepLast = 30
)

$ErrorActionPreference = "Stop"

function Find-PgDump {
  if ($PgBinDir -and (Test-Path (Join-Path $PgBinDir "pg_dump.exe"))) { return Join-Path $PgBinDir "pg_dump.exe" }
  $cmd = Get-Command pg_dump.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\pg_dump.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
  if ($candidates) { return $candidates[0].FullName }
  throw "pg_dump.exe not found."
}

$pgDump = Find-PgDump
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
if ($DbPassword) { $env:PGPASSWORD = $DbPassword }

$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "${DbName}_${stamp}.dump"

& $pgDump -h $DbHost -p $DbPort -U $DbUser -Fc -f $outFile $DbName
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

# Rotate old backups
Get-ChildItem -Path $BackupDir -Filter "${DbName}_*.dump" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $KeepLast |
  Remove-Item -Force -ErrorAction SilentlyContinue

Write-Host "Backup created: $outFile"
