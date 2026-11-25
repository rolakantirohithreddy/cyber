# KRONOS Frontend Startup Script
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Starting KRONOS Security Operations Frontend Server" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$FrontendDir = Join-Path $PSScriptRoot "frontend"

if (-not (Test-Path $FrontendDir)) {
    Write-Host "[!] Frontend directory not found at $FrontendDir" -ForegroundColor Red
    exit 1
}

$PackageJson = Join-Path $FrontendDir "package.json"
if (-not (Test-Path $PackageJson)) {
    Write-Host "[!] Frontend package.json not yet created in $FrontendDir." -ForegroundColor Yellow
    Write-Host "[*] The frontend will be initialized in the upcoming implementation step." -ForegroundColor Yellow
    exit 0
}

# Verify Node.js and npm
if (-not (Get-Command "npm" -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Node.js and npm are required to run the frontend but were not found in PATH." -ForegroundColor Red
    exit 1
}

Push-Location $FrontendDir
try {
    $NodeModules = Join-Path $FrontendDir "node_modules"
    if (-not (Test-Path $NodeModules)) {
        Write-Host "[*] Installing frontend dependencies (npm install)..." -ForegroundColor Yellow
        npm install
    }
    Write-Host "[*] Launching Vite development server..." -ForegroundColor Green
    npm run dev
}
finally {
    Pop-Location
}
