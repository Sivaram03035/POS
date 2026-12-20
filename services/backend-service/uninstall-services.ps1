<#
.SYNOPSIS
  Remove POS backend services from both old and current release names.
#>
param(
  [string[]]$Names = @("POSBackendService", "DepartmentStorePOS_API")
)

foreach ($name in $Names) {
  $svc = Get-Service -Name $name -ErrorAction SilentlyContinue
  if (-not $svc) {
    continue
  }
  if ($svc.Status -ne "Stopped") {
    Write-Host "Stopping service '$name'..."
    Stop-Service -Name $name -Force -ErrorAction SilentlyContinue
  }
  & sc.exe delete $name | Out-Null
  Write-Host "Removed service '$name'."
}
