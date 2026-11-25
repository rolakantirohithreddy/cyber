# ==============================================================================
# KRONOS Remote IoT Laboratory -- Setup Script (Laptop B)
# ==============================================================================
param(
    [string]$PythonPath = "python"
)

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host " KRONOS Remote IoT Laboratory Setup -- Laptop B Environment" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

# 1. Check Python installation
Write-Host "`n[*] Verifying Python runtime..." -ForegroundColor Yellow
try {
    $pyVersion = & $PythonPath --version 2>&1
    Write-Host "[+] Found Python: $pyVersion" -ForegroundColor Green
} catch {
    Write-Host "[!] Error: Python not found on PATH. Please install Python 3.10+." -ForegroundColor Red
    exit 1
}

# 2. Create isolated virtual environment
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$venvDir = Join-Path $scriptDir ".venv"

if (-not (Test-Path $venvDir)) {
    Write-Host "[*] Creating lightweight virtual environment in $venvDir..." -ForegroundColor Yellow
    & $PythonPath -m venv $venvDir
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[!] Failed to create virtual environment." -ForegroundColor Red
        exit 1
    }
    Write-Host "[+] Virtual environment created." -ForegroundColor Green
} else {
    Write-Host "[+] Virtual environment already exists at $venvDir." -ForegroundColor Green
}

# 3. Upgrade pip and install requirements
$venvPython = Join-Path $venvDir "Scripts\python.exe"
$reqFile = Join-Path $scriptDir "requirements.txt"

Write-Host "[*] Installing dependencies from $reqFile..." -ForegroundColor Yellow
& $venvPython -m pip install --upgrade pip -q
& $venvPython -m pip install -r $reqFile -q

if ($LASTEXITCODE -eq 0) {
    Write-Host "[+] All dependencies installed successfully!" -ForegroundColor Green
} else {
    Write-Host "[!] Dependency installation failed." -ForegroundColor Red
    exit 1
}

Write-Host "`n=================================================================" -ForegroundColor Cyan
Write-Host " Setup complete! You can now start the agent using: .\start.ps1" -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Cyan
