@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0windows\ControlPanel.ps1"
if errorlevel 1 (
 echo TouchDeck could not open. See the error above. Startup logs are in "%TEMP%" as TouchDeck-panel-*.log.
 pause
)
