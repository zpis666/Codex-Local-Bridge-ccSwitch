@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

if not exist data mkdir data

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set TS=%%i
set ZIP=data\localproxy-logs-%TS%.zip

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $files=@(); if(Test-Path 'data'){ $files += Get-ChildItem 'data' -File | Where-Object { $_.Name -notlike 'localproxy-logs-*.zip' } }; if($files.Count -eq 0){ 'No log files found.' | Set-Content 'data\collect-empty.txt'; $files += Get-Item 'data\collect-empty.txt' }; Compress-Archive -Path $files.FullName -DestinationPath '%ZIP%' -Force"
if errorlevel 1 (
  echo FAIL: could not collect logs.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 1
)

echo Logs collected:
echo %ZIP%
if /I not "%LOCALPROXY_AUTO%"=="1" pause
