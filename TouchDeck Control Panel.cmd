@echo off
cd /d "%~dp0"
start "" powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0windows\ControlPanel.ps1"
exit /b
