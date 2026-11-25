# ==============================================================================
# KRONOS Remote IoT Laboratory Launcher (Wrapper for Laptop B)
# ==============================================================================
param(
    [string]$ServerHost = "127.0.0.1",
    [string]$PairingCode = "",
    [switch]$AutoStream = $false
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$remoteLabStart = Join-Path $rootDir "remote_iot_lab\start.ps1"

if (Test-Path $remoteLabStart) {
    & $remoteLabStart -ServerHost $ServerHost -PairingCode $PairingCode -AutoStream:$AutoStream
} else {
    Write-Host "[!] Error: remote_iot_lab\start.ps1 not found." -ForegroundColor Red
}
