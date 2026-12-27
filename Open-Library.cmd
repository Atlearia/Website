@echo off
setlocal
cd /d "%~dp0Website"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run this local preview.
  pause
  exit /b 1
)
node dev.cjs --open
if errorlevel 1 pause
