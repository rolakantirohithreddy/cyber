# KRONOS Combined Operations Launcher (Backend + Frontend)
param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5173,
    [switch]$NoBrowser = $false
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KRONOS Security Operations Center - Full Stack Launcher" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$RootDir = $PSScriptRoot
$VenvPython = Join-Path $RootDir ".venv\Scripts\python.exe"
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$FrontendPackageJson = Join-Path $FrontendDir "package.json"
$FrontendModules = Join-Path $FrontendDir "node_modules"
$FeatureColsPath = Join-Path $RootDir "backend\app\services\ml_model\feature_columns.json"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found at $VenvPython. Run .\setup_env.ps1 first." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $FeatureColsPath)) {
    Write-Host "[!] Missing trained ML model metadata at $FeatureColsPath." -ForegroundColor Red
    exit 1
}

if (-not (Get-Command "npm" -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Node.js / npm is required for the frontend." -ForegroundColor Red
    exit 1
}

if ((Test-Path $FrontendPackageJson) -and (-not (Test-Path $FrontendModules))) {
    Write-Host "[*] Installing frontend dependencies..." -ForegroundColor Yellow
    npm --prefix $FrontendDir install
}

$backendBound = Get-NetTCPConnection -LocalPort $BackendPort -State Listen -ErrorAction SilentlyContinue
if ($backendBound) {
    Write-Host "[!] Port $BackendPort is already in use (PID $($backendBound[0].OwningProcess)). Stop the existing backend or use -BackendPort." -ForegroundColor Red
    exit 1
}

$frontendBound = Get-NetTCPConnection -LocalPort $FrontendPort -State Listen -ErrorAction SilentlyContinue
if ($frontendBound) {
    Write-Host "[!] Port $FrontendPort is already in use (PID $($frontendBound[0].OwningProcess)). Stop the existing frontend or use -FrontendPort." -ForegroundColor Red
    exit 1
}

Write-Host "[1/2] Starting KRONOS FastAPI Backend on http://127.0.0.1:$BackendPort ..." -ForegroundColor Green
$backendProc = Start-Process -FilePath $VenvPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$BackendPort" `
    -WorkingDirectory $BackendDir `
    -PassThru

$ready = $false
Write-Host "[*] Waiting for backend ML & SHAP initialization (/health/ready)..." -ForegroundColor Yellow
for ($i = 0; $i -lt 90; $i++) {
    if ($backendProc.HasExited) {
        Write-Host "[!] Backend process exited prematurely with code $($backendProc.ExitCode)." -ForegroundColor Red
        exit 1
    }
    try {
        $resp = Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/health/ready" -TimeoutSec 2 -ErrorAction Stop
        if ($resp -and ($resp.status -eq "ready" -or $resp.status -eq "degraded")) {
            $ready = $true
            break
        }
    } catch {}
    Start-Sleep -Seconds 1
}

if (-not $ready) {
    Write-Host "[!] Backend readiness probe timed out after 45s. Stopping backend process..." -ForegroundColor Red
    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    exit 1
}
Write-Host "[+] Backend is READY (PID $($backendProc.Id))." -ForegroundColor Green

$frontendProc = $null
if (Test-Path $FrontendPackageJson) {
    Write-Host "[2/2] Starting KRONOS React Frontend on http://localhost:$FrontendPort ..." -ForegroundColor Green
    $frontendProc = Start-Process -FilePath "npm.cmd" `
        -ArgumentList "--prefix", "`"$FrontendDir`"", "run", "dev", "--", "--port", "$FrontendPort" `
        -WorkingDirectory $RootDir `
        -PassThru

    $feReady = $false
    for ($i = 0; $i -lt 30; $i++) {
        if ($frontendProc.HasExited) {
            Write-Host "[!] Frontend process exited prematurely." -ForegroundColor Red
            Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
            exit 1
        }
        try {
            $fe = Invoke-WebRequest -Uri "http://127.0.0.1:$FrontendPort/" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($fe.StatusCode -eq 200) {
                $feReady = $true
                break
            }
        } catch {}
        Start-Sleep -Seconds 1
    }
    if (-not $feReady) {
        Write-Host "[!] Warning: Frontend did not respond on port $FrontendPort within 30s." -ForegroundColor Yellow
    } else {
        Write-Host "[+] Frontend is ONLINE (PID $($frontendProc.Id))." -ForegroundColor Green
    }
}

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host " KRONOS Services Online:" -ForegroundColor Cyan
Write-Host " - Landing & UI   : http://localhost:$FrontendPort" -ForegroundColor White
Write-Host " - Backend API    : http://127.0.0.1:$BackendPort" -ForegroundColor White
Write-Host " - API Docs       : http://127.0.0.1:$BackendPort/docs" -ForegroundColor White
Write-Host " - Readiness      : http://127.0.0.1:$BackendPort/health/ready" -ForegroundColor White
Write-Host " Press Ctrl+C in this window to stop all KRONOS services." -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

if ((-not $NoBrowser) -and (Test-Path $FrontendPackageJson)) {
    Start-Process "http://localhost:$FrontendPort"
}

try {
    while ($true) {
        if ($backendProc.HasExited) {
            Write-Host "[!] Backend exited unexpectedly (code $($backendProc.ExitCode))." -ForegroundColor Red
            break
        }
        if ($frontendProc -and $frontendProc.HasExited) {
            Write-Host "[!] Frontend exited unexpectedly (code $($frontendProc.ExitCode))." -ForegroundColor Red
            break
        }
        Start-Sleep -Seconds 2
    }
} finally {
    Write-Host "`n[*] Stopping KRONOS managed services..." -ForegroundColor Yellow
    if ($frontendProc -and (-not $frontendProc.HasExited)) { Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue }
    if ($backendProc -and (-not $backendProc.HasExited)) { Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "[+] Cleanup complete." -ForegroundColor Green
}
