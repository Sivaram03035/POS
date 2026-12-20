<#
.SYNOPSIS
  Configure Windows Firewall to allow inbound POS Backend traffic on LAN/WiFi.
#>
param(
  [int]$Port = 8000,
  [int]$DiscoveryPort = 41234,
  [string]$RuleName = "POS Backend API (LAN)"
)

$ErrorActionPreference = "Stop"

# WiFi networks are frequently classified as Public, so allow all profiles on
# these two POS-specific ports only.
$profiles = @("Private", "Domain", "Public")
$discoveryRuleName = "$RuleName (Discovery)"

foreach ($name in @($RuleName, $discoveryRuleName)) {
  $existing = Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue
  if ($existing) {
    Remove-NetFirewallRule -DisplayName $name
  }
}

New-NetFirewallRule `
  -DisplayName $RuleName `
  -Direction Inbound `
  -Protocol TCP `
  -LocalPort $Port `
  -Action Allow `
  -Profile $profiles | Out-Null

New-NetFirewallRule `
  -DisplayName $discoveryRuleName `
  -Direction Inbound `
  -Protocol UDP `
  -LocalPort $DiscoveryPort `
  -Action Allow `
  -Profile $profiles | Out-Null

Write-Host "Firewall rules configured for TCP $Port and UDP $DiscoveryPort (Private, Domain, Public profiles)."
