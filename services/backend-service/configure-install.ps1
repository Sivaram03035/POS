<#
.SYNOPSIS
  Configure POS database and backend during installation.
.DESCRIPTION
  Receives the PostgreSQL password from the NSIS installer, writes it to
  backend\.env, runs Alembic migrations, and prepares the backend for first use.
  PostgreSQL is expected to be already installed and running separately.

.PARAMETER PgPassword
  PostgreSQL superuser (postgres) password entered during installation.

.PARAMETER BackendExe
  Full path to pos-server.exe.

.PARAMETER DbHost
  PostgreSQL host (default: 127.0.0.1).

.PARAMETER DbPort
  PostgreSQL port (default: 5432).

.PARAMETER DbName
  Target database name (default: POS_Billing_system).

.PARAMETER DbUser
  Database user (default: postgres).
#>
param(
  [Parameter(Mandatory = $true)][string]$PgPassword,
  [Parameter(Mandatory = $true)][string]$BackendExe,
  [string]$DbHost = "127.0.0.1",
  [int]$DbPort = 5432,
  [string]$DbName = "POS_Billing_system",
  [string]$DbUser = "postgres"
)

$ErrorActionPreference = "Stop"

$exeDir = Split-Path $BackendExe -Parent
$envFile = Join-Path $exeDir ".env"

# On an upgrade, keep the existing database connection if it still works.
# Overwriting .env here can point the app at a different/empty database and
# look like all store data was reset.
$preserveExistingEnv = $false
if (Test-Path $envFile) {
  $existingHasDbUrl = Select-String -Path $envFile -Pattern '^\s*DATABASE_URL=' -Quiet
  if ($existingHasDbUrl) {
    Write-Host "Existing backend\.env found; checking saved database connection..."
    $env:POS_DB_WAIT_SECONDS = "5"
    & $BackendExe --check-db 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) {
      $preserveExistingEnv = $true
      Write-Host "Preserved existing database connection."
    } else {
      Write-Warning "Saved database connection is not usable; will write the password supplied during setup."
    }
    Remove-Item Env:\POS_DB_WAIT_SECONDS -ErrorAction SilentlyContinue
  }
}

if (-not $preserveExistingEnv) {
  # URL-encode the password for the DATABASE_URL (handles special characters)
  $encodedPassword = [Uri]::EscapeDataString($PgPassword)
  $dbUrl = "postgresql+psycopg2://${DbUser}:${encodedPassword}@${DbHost}:${DbPort}/${DbName}"

  # Write backend\.env (installer runs as admin, so Program Files is writable)
  $envContent = @"
DATABASE_URL=${dbUrl}
HOST=0.0.0.0
PORT=8000
ADMIN_SETUP_KEY=POS-SETUP-2026
"@
  Set-Content -Path $envFile -Value $envContent -Encoding UTF8
  Write-Host "Wrote backend\.env with database connection."

  # Verify PostgreSQL connectivity before migrating
  Write-Host "Checking PostgreSQL connectivity on ${DbHost}:${DbPort}..."
  $env:PGPASSWORD = $PgPassword
  $psql = Get-Command psql.exe -ErrorAction SilentlyContinue
  if (-not $psql) {
    $pgBin = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pgBin) { $psql = $pgBin.FullName }
  }
  if ($psql) {
    $test = & $psql -h $DbHost -p $DbPort -U $DbUser -d postgres -tAc "SELECT 1;" 2>$null
    if ($LASTEXITCODE -ne 0) {
      Write-Warning "Could not connect to PostgreSQL as ${DbUser}. Migrations may fail."
    } else {
      Write-Host "PostgreSQL connectivity confirmed."
    }
  } else {
    Write-Warning "psql.exe not found. Skipping connectivity check."
  }
}

# Run Alembic migrations to create the schema
Write-Host "Running database migrations..."
& $BackendExe --migrate
if ($LASTEXITCODE -ne 0) {
  throw "Database migration failed. Check that PostgreSQL is running and the password is correct."
}
Write-Host "Database migrations completed successfully."

Write-Host "Backend configured. The POS API will initialize the schema on first start."
Write-Host "Use 'POS Start Services' to launch the database and backend services."
