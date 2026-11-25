# KRONOS Environment Setup Script for Windows PowerShell
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KRONOS - Virtual Environment and Dependency Setup" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[*] Creating Python virtual environment in .venv..." -ForegroundColor Yellow
    python -m venv .venv
    if (-not (Test-Path $VenvPython)) {
        Write-Host "[!] Failed to create virtual environment. Ensure Python is installed." -ForegroundColor Red
        exit 1
    }
}

Write-Host "[*] Upgrading pip and installing required dependencies..." -ForegroundColor Yellow
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r backend/requirements.txt

Write-Host "[*] Running system diagnostics..." -ForegroundColor Yellow
& $VenvPython scripts/diagnostics.py

Write-Host "`n[+] Environment setup completed successfully!" -ForegroundColor Green
