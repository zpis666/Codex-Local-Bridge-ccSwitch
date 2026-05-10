@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if not exist data mkdir data
set LOG=data\doctor.log

echo LocalProxy Doctor > "%LOG%"
echo Time: %DATE% %TIME% >> "%LOG%"
echo. >> "%LOG%"

echo Checking Node.js...
where node >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FAIL: Node.js is not installed. >> "%LOG%"
  echo Node.js is not installed. Install Node.js 20+ or put portable Node in C:\LocalProxyNode.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)
node -v >> "%LOG%" 2>&1

echo Checking npm...
where npm >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FAIL: npm is not installed. >> "%LOG%"
  echo npm is not installed. Install Node.js with npm, or put portable Node in C:\LocalProxyNode.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)
npm -v >> "%LOG%" 2>&1

echo Checking dist/index.js...
if not exist dist\index.js (
  echo FAIL: dist\index.js is missing. >> "%LOG%"
  echo dist\index.js is missing. Download a complete LocalProxy release package.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

echo Checking process status...
if exist data\localproxy.pid (
  set /p LP_PID=<data\localproxy.pid
  tasklist /FI "PID eq %LP_PID%" >> "%LOG%" 2>&1
) else (
  echo No pid file. >> "%LOG%"
)

echo Checking http://127.0.0.1:15721/healthz ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; Invoke-RestMethod 'http://127.0.0.1:15721/healthz' | ConvertTo-Json -Depth 5" >> "%LOG%" 2>&1
if errorlevel 1 (
  echo FAIL: LocalProxy health check failed. See %LOG%
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

echo OK: LocalProxy basic environment looks good.
echo Log: %LOG%
if /I not "%LOCALPROXY_AUTO%"=="1" pause
