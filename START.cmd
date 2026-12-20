@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 22 or newer and run START.cmd again.
 pause
 exit /b 1
)
node.exe server.cjs --open
if errorlevel 1 pause
