@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\Setup.ps1" -Pause
set "setupResult=%errorlevel%"
if "%setupResult%"=="3010" (
 echo Restart Windows, then run setup again to finish.
) else if not "%setupResult%"=="0" (
 echo Setup failed with exit code %setupResult%. The details and log path are shown above.
 echo Setup logs are also saved as TouchDeck-setup-*.log in your TEMP folder.
)
pause
exit /b %setupResult%
