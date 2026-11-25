# KRONOS FastAPI Backend Startup Script
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Starting KRONOS Security Operations Backend Server" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found. Please run .\setup_env.ps1 first." -ForegroundColor Red
    exit 1
}

$env:PYTHONPATH = "backend"
Write-Host "[*] Launching Uvicorn on http://127.0.0.1:8000 ..." -ForegroundColor Green
& $VenvPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
