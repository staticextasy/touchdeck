@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\Service.ps1" -Action Restart -Pause
