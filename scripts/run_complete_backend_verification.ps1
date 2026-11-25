<#
.SYNOPSIS
    KRONOS Master Backend Verification Orchestrator.
.DESCRIPTION
    Executes the complete, authoritative sequence of backend diagnostics,
    model compatibility validation, live wire capture testing, SHAP benchmarking,
    virtual IoT lab verification, full automated pytest suite, and end-to-end integration tests.
.EXAMPLE
    .\scripts\run_complete_backend_verification.ps1
#>

$ErrorActionPreference = "Continue"

Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host " KRONOS - MASTER BACKEND VERIFICATION & AUDIT ORCHESTRATOR" -ForegroundColor Cyan
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host "Timestamp : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss K')"
Write-Host "Workspace : $PSScriptRoot\.."
Write-Host ""

$Python = "$PSScriptRoot\..\.venv\Scripts\python.exe"
$Pytest = "$PSScriptRoot\..\.venv\Scripts\pytest.exe"

if (-not (Test-Path $Python)) {
    Write-Host "[ERROR] Virtualenv python not found at $Python" -ForegroundColor Red
    Exit 1
}

$Global:FailedSteps = 0

function Run-VerificationStep {
    param(
        [string]$StepNumber,
        [string]$Title,
        [scriptblock]$Action
    )
    Write-Host "`n------------------------------------------------------------------------" -ForegroundColor Yellow
    Write-Host " STEP $StepNumber : $Title" -ForegroundColor Yellow
    Write-Host "------------------------------------------------------------------------" -ForegroundColor Yellow
    $StartTime = Get-Date
    try {
        & $Action
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[FAIL] Step $StepNumber exited with code $LASTEXITCODE" -ForegroundColor Red
            $Global:FailedSteps++
        } else {
            $Elapsed = ((Get-Date) - $StartTime).TotalSeconds
            Write-Host "[PASS] Step $StepNumber completed in $($Elapsed.ToString('F1'))s" -ForegroundColor Green
        }
    } catch {
        Write-Host "[FAIL] Step $StepNumber threw exception: $_" -ForegroundColor Red
        $Global:FailedSteps++
    }
}

# 1. System Diagnostics & Artifact Checksums
Run-VerificationStep "1" "System Diagnostics & Model Integrity" {
    & $Python "$PSScriptRoot\diagnostics.py"
}

# 2. scikit-learn 1.6.1 vs 1.9.1 Numerical Invariance Validation
Run-VerificationStep "2" "scikit-learn Version & Mathematical Invariance" {
    & $Python "$PSScriptRoot\verify_sklearn_compatibility.py"
}

# 3. Live Packet Capture & 39-Feature Flow Extraction
Run-VerificationStep "3" "Genuine Npcap Wire Packet Capture & Flow Extraction" {
    & $Python "$PSScriptRoot\verify_live_packet_capture.py"
}

# 4. SHAP TreeExplainer Cold vs Warm Latency Benchmark
Run-VerificationStep "4" "SHAP TreeExplainer Optimization & Latency Benchmark" {
    & $Python "$PSScriptRoot\benchmark_shap.py"
}

# 5. Local Virtual IoT Lab Lifecycle
Run-VerificationStep "5" "Local Virtual IoT Laboratory Lifecycle Test" {
    & $Python "$PSScriptRoot\run_local_iot_lab.py" --duration 2
}

# 6. Full Backend Pytest Suite
Run-VerificationStep "6" "Automated Backend Pytest Suite" {
    & $Pytest "$PSScriptRoot\..\backend\tests" -v
}

# 7. Master End-to-End Subsystem Integration Suite
Run-VerificationStep "7" "Master E2E Backend Subsystems Verification" {
    & $Python "$PSScriptRoot\verify_backend_e2e.py"
}

Write-Host "`n========================================================================" -ForegroundColor Cyan
Write-Host " FINAL AUDIT REPORT & STATUS SUMMARY" -ForegroundColor Cyan
Write-Host "========================================================================" -ForegroundColor Cyan
if ($Global:FailedSteps -eq 0) {
    Write-Host " ALL 7 VERIFICATION PHASES PASSED WITH ZERO FAILURES (100% SUCCESS)" -ForegroundColor Green
    Write-Host " Machine-readable results : docs/BACKEND_VERIFICATION_RESULTS.json" -ForegroundColor Green
    Write-Host " Authoritative report     : docs/FINAL_BACKEND_VERIFICATION_REPORT.md" -ForegroundColor Green
    Exit 0
} else {
    Write-Host " COMPLETED WITH $($Global:FailedSteps) FAILED PHASES. Inspect terminal logs above." -ForegroundColor Red
    Exit 1
}
