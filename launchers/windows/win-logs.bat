@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if not exist data mkdir data
if not exist data\logs.jsonl type nul > data\logs.jsonl
if not exist data\localproxy.out.log type nul > data\localproxy.out.log
if not exist data\localproxy.err.log type nul > data\localproxy.err.log

echo Log files:
echo data\logs.jsonl
echo data\localproxy.out.log
echo data\localproxy.err.log
echo.
if /I not "%LOCALPROXY_AUTO%"=="1" start "" explorer "%cd%\data"
if /I not "%LOCALPROXY_AUTO%"=="1" pause
