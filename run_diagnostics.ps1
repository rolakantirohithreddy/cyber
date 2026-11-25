# KRONOS Pre-Flight Diagnostics Runner
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Running KRONOS System Pre-Flight Diagnostics" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found. Please run .\setup_env.ps1 first." -ForegroundColor Red
    exit 1
}

$env:PYTHONPATH = "backend"
& $VenvPython scripts/diagnostics.py
exit $LASTEXITCODE
