@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 22 or newer from https://nodejs.org then try again.
 pause
 exit /b 1
)
if not exist node_modules\ws (
 call npm ci --omit=dev --ignore-scripts
 if errorlevel 1 exit /b 1
)
node server.mjs
pause
