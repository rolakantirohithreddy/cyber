# KRONOS Environment Setup Script for Windows PowerShell
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KRONOS - Virtual Environment and Dependency Setup" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[*] Creating Python virtual environment in .venv..." -ForegroundColor Yellow
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    if (-not (Test-Path $VenvPython)) {
        Write-Host "[!] Failed to create virtual environment. Ensure Python is installed." -ForegroundColor Red
        exit 1
    }
}

Write-Host "[*] Upgrading pip and installing required dependencies..." -ForegroundColor Yellow
& $VenvPython -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $VenvPython -m pip install -r backend/requirements.txt
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& $VenvPython scripts/model.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[*] Running system diagnostics..." -ForegroundColor Yellow
& $VenvPython scripts/diagnostics.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n[+] Environment setup completed successfully!" -ForegroundColor Green
