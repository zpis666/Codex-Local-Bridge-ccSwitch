@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if exist data\localproxy.pid (
  set /p LP_PID=<data\localproxy.pid
  tasklist /FI "PID eq %LP_PID%" | findstr /I "%LP_PID%" >nul
  if not errorlevel 1 (
    echo LocalProxy is already running. PID: %LP_PID%
    echo Panel: http://127.0.0.1:15721
    pause
    exit /b 0
  )
  del /f /q data\localproxy.pid >nul 2>nul
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo Install Node.js 20+ or put portable Node in C:\LocalProxyNode.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm is not installed.
  echo Install Node.js with npm, or put portable Node in C:\LocalProxyNode.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

if not exist node_modules (
  echo [LocalProxy] Installing dependencies...
  call npm install --omit=dev
  if errorlevel 1 (
    echo [LocalProxy] npm install failed.
    if /I not "%LOCALPROXY_AUTO%"=="1" pause
    exit /b 1
  )
)

if not exist dist\index.js (
  echo [LocalProxy] dist\index.js is missing.
  echo This release package is incomplete. Please download LocalProxy again.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

netstat -ano | findstr /R /C:":15721 .*LISTENING" >nul
if not errorlevel 1 (
  echo Port 15721 is already in use.
  echo Run win-stop.bat first. If it still fails, restart Windows and try again.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

if not exist data mkdir data
echo [LocalProxy] Starting service...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $p = Start-Process -FilePath node -ArgumentList 'dist/index.js' -WorkingDirectory '%cd%' -RedirectStandardOutput 'data\\localproxy.out.log' -RedirectStandardError 'data\\localproxy.err.log' -PassThru; Set-Content -Path 'data\\localproxy.pid' -Value $p.Id"

timeout /t 2 >nul
set /p LP_PID=<data\localproxy.pid
tasklist /FI "PID eq %LP_PID%" | findstr /I "%LP_PID%" >nul
if errorlevel 1 (
  echo LocalProxy failed to start.
  echo Check logs:
  echo data\localproxy.out.log
  echo data\localproxy.err.log
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

echo LocalProxy started.
echo PID: %LP_PID%
echo Panel: http://127.0.0.1:15721
echo Logs:
echo data\logs.jsonl
echo data\localproxy.out.log
echo data\localproxy.err.log
if /I not "%LOCALPROXY_AUTO%"=="1" start http://127.0.0.1:15721
if /I not "%LOCALPROXY_AUTO%"=="1" pause
