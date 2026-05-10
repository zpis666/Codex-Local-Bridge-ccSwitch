@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if not exist data\localproxy.pid (
  echo Status: stopped
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 0
)

set /p LP_PID=<data\localproxy.pid
tasklist /FI "PID eq %LP_PID%" | findstr /I "%LP_PID%" >nul
if errorlevel 1 (
  echo Status: stale pid file
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 0
)

echo Status: running
echo PID: %LP_PID%
echo Panel: http://127.0.0.1:15721
if /I not "%LOCALPROXY_AUTO%"=="1" pause
