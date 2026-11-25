# ==============================================================================
# KRONOS Command Center -- Master Production Startup Script (Laptop A)
# ==============================================================================
param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5173,
    [switch]$NoBrowser = $false
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host " KRONOS -- Cyber Intelligence Command Center (Laptop A)" -ForegroundColor Cyan
Write-Host " Explainable Multi-Agent AI Incident Response for IoT Networks" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

# 1. Verify Python Virtual Environment
$venvPython = Join-Path $rootDir ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "[!] Virtual environment not found at $venvPython!" -ForegroundColor Red
    exit 1
}

# 2. Verify Frontend Dependencies
$frontendDir = Join-Path $rootDir "frontend"
$nodeModules = Join-Path $frontendDir "node_modules"
if (-not (Test-Path $nodeModules)) {
    Write-Host "[*] Installing frontend dependencies in $frontendDir..." -ForegroundColor Yellow
    npm --prefix $frontendDir install
}

# 2.5 Verify Ports Free & ML Artifacts Present
$featureCols = Join-Path $rootDir "backend\app\services\ml_model\feature_columns.json"
if (-not (Test-Path $featureCols)) {
    Write-Host "[!] Missing trained ML model artifacts at $featureCols" -ForegroundColor Red
    exit 1
}
$busyBackend = Get-NetTCPConnection -LocalPort $BackendPort -State Listen -ErrorAction SilentlyContinue
if ($busyBackend) {
    Write-Host "[!] Port $BackendPort is already in use (PID $($busyBackend[0].OwningProcess))." -ForegroundColor Red
    exit 1
}
$busyFrontend = Get-NetTCPConnection -LocalPort $FrontendPort -State Listen -ErrorAction SilentlyContinue
if ($busyFrontend) {
    Write-Host "[!] Port $FrontendPort is already in use (PID $($busyFrontend[0].OwningProcess))." -ForegroundColor Red
    exit 1
}

# 3. Launch Backend Process
Write-Host "`n[*] Starting KRONOS FastAPI Backend on http://0.0.0.0:$BackendPort..." -ForegroundColor Yellow
$backendDir = Join-Path $rootDir "backend"
$backendJob = Start-Process -FilePath $venvPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$BackendPort" `
    -WorkingDirectory $backendDir `
    -PassThru

Write-Host "[+] Backend started (PID: $($backendJob.Id))." -ForegroundColor Green

# 4. Wait for Backend Readiness
Write-Host "[*] Waiting for backend ML engine initialization..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 1
    try {
        $resp = Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/health/ready" -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($resp -and $resp.status -eq "ready") {
            $ready = $true
            break
        }
    } catch {}
}

if ($ready) {
    Write-Host "[+] Backend is READY! ML Models loaded, Npcap ready, SQLite connected." -ForegroundColor Green
} else {
    Write-Host "[!] Warning: Backend initialization timed out or degraded. Proceeding..." -ForegroundColor Yellow
}

# 5. Launch Frontend Process
Write-Host "`n[*] Starting KRONOS Frontend Development Server on http://localhost:$FrontendPort..." -ForegroundColor Yellow
$frontendJob = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "--prefix", "$frontendDir", "run", "dev" `
    -WorkingDirectory $rootDir `
    -PassThru

Write-Host "[+] Frontend started (PID: $($frontendJob.Id))." -ForegroundColor Green

Write-Host "`n=================================================================" -ForegroundColor Cyan
Write-Host " KRONOS SERVICES RUNNING:" -ForegroundColor Green
Write-Host "   Frontend Console : http://localhost:$FrontendPort" -ForegroundColor Cyan
Write-Host "   Backend API Docs : http://localhost:$BackendPort/docs" -ForegroundColor Cyan
Write-Host "   Readiness Probe  : http://127.0.0.1:$BackendPort/health/ready" -ForegroundColor Cyan
Write-Host "   Password Reset   : .venv\Scripts\python.exe scripts/reset_password_local.py --email <email> --verify --confirm" -ForegroundColor White
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host " Press Ctrl+C in this terminal window to stop all services.`n" -ForegroundColor Yellow

if (-not $NoBrowser) {
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:$FrontendPort"
}

# Monitor child processes until user exits
try {
    while ($true) {
        if ($backendJob.HasExited) {
            Write-Host "[!] Backend process exited unexpectedly." -ForegroundColor Red
            break
        }
        if ($frontendJob.HasExited) {
            Write-Host "[!] Frontend process exited unexpectedly." -ForegroundColor Red
            break
        }
        Start-Sleep -Seconds 2
    }
} finally {
    Write-Host "`n[*] Shutting down KRONOS processes..." -ForegroundColor Yellow
    if (-not $backendJob.HasExited) { Stop-Process -Id $backendJob.Id -Force -ErrorAction SilentlyContinue }
    if (-not $frontendJob.HasExited) { Stop-Process -Id $frontendJob.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "[+] All KRONOS services stopped safely." -ForegroundColor Green
}
