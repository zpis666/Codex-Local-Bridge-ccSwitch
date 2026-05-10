@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if not exist data\localproxy.pid (
  goto cleanup
)

:cleanup
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%win-stop-localproxy.ps1"
if /I not "%LOCALPROXY_AUTO%"=="1" pause
exit /b %ERRORLEVEL%
