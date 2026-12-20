<#
.SYNOPSIS
  Restore a PostgreSQL backup using pg_restore.
#>
param(
  [Parameter(Mandatory = $true)][string]$BackupFile,
  [string]$PgBinDir = "",
  [string]$DbHost = "127.0.0.1",
  [int]$DbPort = 5432,
  [string]$DbName = "pos",
  [string]$DbUser = "postgres",
  [string]$DbPassword = "",
  [switch]$ConfirmRestore
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmRestore) {
  throw "Destructive operation: pass -ConfirmRestore to restore '$BackupFile' into '$DbName'."
}
if (-not (Test-Path $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

function Find-PgRestore {
  if ($PgBinDir -and (Test-Path (Join-Path $PgBinDir "pg_restore.exe"))) { return Join-Path $PgBinDir "pg_restore.exe" }
  $cmd = Get-Command pg_restore.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\pg_restore.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
  if ($candidates) { return $candidates[0].FullName }
  throw "pg_restore.exe not found."
}

$pgRestore = Find-PgRestore
if ($DbPassword) { $env:PGPASSWORD = $DbPassword }

& $pgRestore -h $DbHost -p $DbPort -U $DbUser -d $DbName --clean --if-exists $BackupFile
if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE" }

Write-Host "Database '$DbName' restored from $BackupFile"
