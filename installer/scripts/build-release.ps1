<#
.SYNOPSIS
  Automated build and release script for POS Desktop Suite.
#>
param(
  [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path

Write-Host "1. Building Admin & Biller frontends..."
npm --prefix (Join-Path $Root "frontend") run build
if ($LASTEXITCODE -ne 0) { throw "Admin frontend build failed" }

npm --prefix (Join-Path $Root "billerfrontend") run build
if ($LASTEXITCODE -ne 0) { throw "Biller frontend build failed" }

Write-Host "2. Building FastAPI backend (pos-server.exe)..."
# Stop any running pos-server.exe so PyInstaller can clean/replace dist files.
Get-Process -Name 'pos-server' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

$backendDist = Join-Path $Root "services\api\dist\pos-server"
if (Test-Path $backendDist) {
  Write-Host "  Cleaning previous backend output..."
  for ($i = 0; $i -lt 5; $i++) {
    try {
      Remove-Item -Path $backendDist -Recurse -Force -ErrorAction Stop
      break
    } catch {
      if ($i -eq 4) { throw ("Could not clean " + $backendDist + ": " + $_.Exception.Message) }
      Start-Sleep -Seconds 2
    }
  }
}

Push-Location (Join-Path $Root "services\api")
.\.venv\Scripts\pyinstaller.exe --noconfirm pos-server.spec
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "PyInstaller build failed" }
Pop-Location

Write-Host "2b. Staging backend runtime files (.env and companion APK)..."
if (Test-Path $backendDist) {
  $envSource = Join-Path $Root "services\api\.env"
  if (Test-Path $envSource) {
    Copy-Item -Path $envSource -Destination (Join-Path $backendDist ".env") -Force
  }

  $apkSource = Join-Path $Root "frontend\public\downloads\pos-add-product.apk"
  if (Test-Path $apkSource) {
    $apkDir = Join-Path $backendDist "downloads"
    New-Item -ItemType Directory -Force -Path $apkDir | Out-Null
    Copy-Item -Path $apkSource -Destination (Join-Path $apkDir "pos-add-product.apk") -Force
  }
}

Write-Host "3. Packaging Electron apps (fresh build/pack-ui output; avoids locked app.asar)..."
Push-Location (Join-Path $Root "admin-desktop")
npx electron-builder --dir '-c.directories.output=build/pack-ui'
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "admin-desktop pack failed" }
Pop-Location

Push-Location (Join-Path $Root "biller-desktop")
npx electron-builder --dir '-c.directories.output=build/pack-ui'
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "biller-desktop pack failed" }
Pop-Location

$ReleaseDir = Join-Path $Root "release"
New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null

if (-not $SkipInstaller) {
  $makensis = Get-Command makensis.exe -ErrorAction SilentlyContinue
  $makensisPath = if ($makensis) { $makensis.Source } elseif (Test-Path "C:\Program Files (x86)\NSIS\makensis.exe") { "C:\Program Files (x86)\NSIS\makensis.exe" } elseif (Test-Path "C:\Program Files\NSIS\makensis.exe") { "C:\Program Files\NSIS\makensis.exe" } else { $null }
  if ($makensisPath) {
    Write-Host "4. Building POS-Setup.exe with NSIS..."
    & $makensisPath (Join-Path $Root "installer\POS-Setup.nsi")
    if ($LASTEXITCODE -ne 0) { throw "NSIS build failed" }

    $SetupExe = Join-Path $ReleaseDir "POS-Setup.exe"
    if (Test-Path $SetupExe) {
      $hash = (Get-FileHash $SetupExe -Algorithm SHA256).Hash
      "$hash  POS-Setup.exe" | Out-File -FilePath (Join-Path $ReleaseDir "checksums.txt") -Encoding utf8
      Write-Host "Release ready: $SetupExe (SHA256: $hash)"
    }
  } else {
    Write-Warning "makensis.exe not found. Install NSIS to compile installer\POS-Setup.nsi into release\POS-Setup.exe."
  }
}
