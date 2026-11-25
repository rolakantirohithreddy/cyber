# KRONOS Interactive Demonstration Console Launcher
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KRONOS Multi-Agent Explainable Cybersecurity SOC Demo" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found. Please run .\setup_env.ps1 first." -ForegroundColor Red
    exit 1
}

$env:PYTHONPATH = "backend"

Write-Host "Select Demonstration Mode:" -ForegroundColor Yellow
Write-Host " [1] Mode A: Virtual IoT Laboratory (Camera, Sensor, Smart Plug + Attack Injection)"
Write-Host " [2] Mode B: Labeled Dataset Replay (Authentic evaluation with live metrics)"
Write-Host " [3] Mode C: Pre-Flight System Diagnostics Check"
Write-Host " [4] Launch FastAPI Live Backend Server"
$choice = Read-Host "`nEnter option [1-4]"

switch ($choice) {
    "1" {
        & .\run_virtual_lab.ps1
    }
    "2" {
        $ReplayScript = @"
import time
from app.simulation.dataset_replay import get_replay_engine

engine = get_replay_engine()
print('[+] Starting Labeled Evaluation Dataset Replay (Speed: 5.0x)...')
metrics = engine.start_replay(speed_multiplier=5.0)

for i in range(12):
    time.sleep(1)
    stat = engine.get_metrics()
    print(f'  [Progress: {stat[\"progress_percent\"]:>5.1f}%] Processed: {stat[\"processed_samples\"]}/{stat[\"total_samples\"]} | Accuracy: {stat[\"accuracy_percent\"]:>5.1f}% | Attacks Detected: {stat[\"detected_attacks\"]}')
    if stat[\"status\"] == \"completed\":
        break

engine.stop_replay()
print('\n[+] Evaluation Dataset Replay Completed!')
print('Confusion Breakdown:', stat[\"confusion_matrix\"])
"@
        & $VenvPython -c "$ReplayScript"
    }
    "3" {
        & .\run_diagnostics.ps1
    }
    "4" {
        & .\start_backend.ps1
    }
    Default {
        Write-Host "[*] Launching diagnostics by default..."
        & .\run_diagnostics.ps1
    }
}
