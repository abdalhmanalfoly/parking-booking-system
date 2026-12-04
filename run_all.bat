@echo off
setlocal
cd /d "%~dp0"

rem Resolve PowerShell by absolute path first; some minimal PATH setups omit the
rem WindowsPowerShell folder even though the exe exists.
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if exist "%PS%" goto run
where powershell >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERROR] Windows PowerShell was not found. This launcher requires PowerShell 5.1+.
  pause
  exit /b 1
)
set "PS=powershell"

:run
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\run-lan.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] Startup failed. Read the messages above and the backend/frontend windows.
  pause
  exit /b 1
)

endlocal
