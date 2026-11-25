# KRONOS Automated Test Suite Runner
param (
    [string]$Target = "backend/tests"
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Running KRONOS Automated Test Suite: $Target" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found. Please run .\setup_env.ps1 first." -ForegroundColor Red
    exit 1
}

$env:PYTHONPATH = "backend"
& $VenvPython -m pytest $Target -v --tb=short
$exitCode = $LASTEXITCODE

if ($exitCode -eq 0) {
    Write-Host "`n[+] All tests passed successfully!" -ForegroundColor Green
} else {
    Write-Host "`n[!] Some tests failed (Exit Code: $exitCode)." -ForegroundColor Red
}
exit $exitCode
