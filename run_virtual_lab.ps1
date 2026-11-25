# KRONOS Virtual IoT Laboratory Demo Runner
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KRONOS - Virtual IoT Laboratory Scenario Demonstration" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$VenvPython = ".\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found. Please run .\setup_env.ps1 first." -ForegroundColor Red
    exit 1
}

$env:PYTHONPATH = "backend"
$Script = @"
import time
from app.simulation.virtual_devices import get_virtual_lab

lab = get_virtual_lab()
print('[+] Initializing Virtual IoT Devices...')
for dev in lab.list_devices():
    print(f'  - {dev[\"device_type\"]}: {dev[\"name\"]} (IP: {dev[\"ip\"]})')

print('\n[*] Starting benign IoT telemetry traffic loop for 10 seconds...')
lab.start_lab()
time.sleep(10)

print('\n[!] Simulating Mirai brute-force / DDoS attack against Camera (cam-01)...')
res = lab.inject_attack('cam-01', 'DDoS-SYN_Flood')
print(f'  Prediction Result : {res[\"detection\"][\"prediction\"]} (Confidence: {res[\"detection\"][\"confidence\"]:.2%})')
print(f'  Assessed Risk     : {res[\"risk_assessment\"][\"risk_label\"]} (Score: {res[\"risk_assessment\"][\"risk_score\"]:.1f}/100)')
print(f'  Incident ID Saved : #{res[\"incident_id\"]}')

lab.stop_lab()
print('\n[+] Virtual Lab Scenario Completed Successfully!')
"@

& $VenvPython -c "$Script"
exit $LASTEXITCODE
