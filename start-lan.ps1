# Launch LAN Sync Hub + Admin Frontend (5173) + Biller Frontend (5174)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting POS LAN Sync Hub on http://0.0.0.0:8000 ..." -ForegroundColor Cyan
Start-Process -FilePath "python" -ArgumentList "-m uvicorn main:app --app-dir `"$root\services\api`" --host 0.0.0.0 --port 8000" -WorkingDirectory $root

Write-Host "Starting Admin Frontend on http://0.0.0.0:5173 ..." -ForegroundColor Cyan
Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm --prefix `"$root\Frontend`" run dev" -WorkingDirectory $root

Write-Host "Starting Biller Frontend on http://0.0.0.0:5174 ..." -ForegroundColor Cyan
Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm --prefix `"$root\BillerFrontend`" run dev" -WorkingDirectory $root

Write-Host "`nAll 3 services launched. Open:" -ForegroundColor Green
Write-Host "  Admin:  http://localhost:5173/#/billing"
Write-Host "  Biller: http://localhost:5174/#/billing"
Write-Host "  Click 'LAN Sync' / 'LAN Live' in the top bar to copy your WiFi IP URL for other devices."
