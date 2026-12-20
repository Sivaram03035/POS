<#
.SYNOPSIS
  Initialize PostgreSQL database, dedicated user, and run Alembic migrations safely.
.DESCRIPTION
  Never overwrites an existing production database. If the database already exists,
  creates a pre-migration backup before running migrations.
#>
param(
  [string]$PgBinDir = "",
  [string]$DbHost = "127.0.0.1",
  [int]$DbPort = 5432,
  [string]$DbName = "pos",
  [string]$DbUser = "pos_app",
  [Parameter(Mandatory = $true)][string]$DbPassword,
  [string]$SuperUser = "postgres",
  [string]$SuperPassword = "",
  [string]$PosServerExe = "",
  [string]$BackupDir = "database\backup"
)

$ErrorActionPreference = "Stop"

function Find-PgBin {
  if ($PgBinDir -and (Test-Path (Join-Path $PgBinDir "psql.exe"))) { return $PgBinDir }
  $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
  if ($cmd) { return Split-Path $cmd.Source -Parent }
  $candidates = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
  if ($candidates) { return Split-Path $candidates[0].FullName -Parent }
  throw "PostgreSQL (psql.exe) not found. Install PostgreSQL or pass -PgBinDir."
}

$bin = Find-PgBin
$psql = Join-Path $bin "psql.exe"
$pgDump = Join-Path $bin "pg_dump.exe"

if ($SuperPassword) { $env:PGPASSWORD = $SuperPassword }

Write-Host "Checking PostgreSQL connectivity on ${DbHost}:${DbPort}..."
& $psql -h $DbHost -p $DbPort -U $SuperUser -d postgres -c "SELECT 1;" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Cannot connect to PostgreSQL as $SuperUser." }

# Create role if missing
$roleExists = & $psql -h $DbHost -p $DbPort -U $SuperUser -d postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DbUser';"
if ($roleExists.Trim() -ne "1") {
  Write-Host "Creating database user '$DbUser'..."
  & $psql -h $DbHost -p $DbPort -U $SuperUser -d postgres -c "CREATE USER `"$DbUser`" WITH PASSWORD '$DbPassword';" | Out-Null
}

# Create database if missing
$dbExists = & $psql -h $DbHost -p $DbPort -U $SuperUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DbName';"
if ($dbExists.Trim() -ne "1") {
  Write-Host "Creating database '$DbName'..."
  & $psql -h $DbHost -p $DbPort -U $SuperUser -d postgres -c "CREATE DATABASE `"$DbName`" OWNER `"$DbUser`";" | Out-Null
} else {
  Write-Host "Database '$DbName' already exists. Taking pre-migration backup..."
  New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
  $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
  $backupFile = Join-Path $BackupDir "${DbName}_pre_migrate_${stamp}.dump"
  & $pgDump -h $DbHost -p $DbPort -U $SuperUser -Fc -f $backupFile $DbName
  if ($LASTEXITCODE -ne 0) { throw "Pre-migration backup failed. Aborting." }
  Write-Host "Backup saved: $backupFile"
}

& $psql -h $DbHost -p $DbPort -U $SuperUser -d $DbName -c "GRANT ALL PRIVILEGES ON DATABASE `"$DbName`" TO `"$DbUser`";" | Out-Null

$env:DATABASE_URL = "postgresql+psycopg2://${DbUser}:${DbPassword}@${DbHost}:${DbPort}/${DbName}"

if ($PosServerExe -and (Test-Path $PosServerExe)) {
  Write-Host "Running Alembic migrations via pos-server.exe --migrate..."
  & $PosServerExe --migrate
  if ($LASTEXITCODE -ne 0) { throw "Database migration failed." }
}

Write-Host "Database initialization complete."
