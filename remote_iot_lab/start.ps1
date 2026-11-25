# ==============================================================================
# KRONOS Remote IoT Laboratory -- One-Click Startup Script (Laptop B)
# ==============================================================================
param(
    [string]$ServerHost = "",
    [string]$PairingCode = "",
    [switch]$AutoStream = $false
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$venvPython = Join-Path $scriptDir ".venv\Scripts\python.exe"

# If local .venv doesn't exist, check root .venv or system python
if (-not (Test-Path $venvPython)) {
    $rootVenv = Join-Path $scriptDir "..\.venv\Scripts\python.exe"
    if (Test-Path $rootVenv) {
        $venvPython = $rootVenv
    } else {
        $venvPython = "python"
    }
}

$agentScript = Join-Path $scriptDir "agent.py"

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host " Launching KRONOS Remote IoT Laboratory Agent..." -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

$argsList = @($agentScript)

if ($ServerHost -ne "") {
    if (-not ($ServerHost.StartsWith("http://") -or $ServerHost.StartsWith("https://"))) {
        $ServerHost = "http://$ServerHost"
    }
    if (-not ($ServerHost -match ':\d+$')) {
        $ServerHost = "${ServerHost}:8000"
    }
    $argsList += "--server"
    $argsList += $ServerHost
}

if ($PairingCode -ne "") {
    $argsList += "--code"
    $argsList += $PairingCode
}

if ($AutoStream) {
    $argsList += "--auto-stream"
}

& $venvPython $argsList
