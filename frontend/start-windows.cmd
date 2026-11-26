@echo off
cd /d "%~dp0"
if not exist node_modules (call npm ci || exit /b 1)
call npm run dev -- --open
