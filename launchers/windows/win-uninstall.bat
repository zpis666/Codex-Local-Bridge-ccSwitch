@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"
if exist "%SCRIPT_DIR%..\..\package.json" if exist "%SCRIPT_DIR%..\..\src" set "PROJECT_ROOT=%SCRIPT_DIR%..\..\"
cd /d "%PROJECT_ROOT%"
call "%SCRIPT_DIR%win-env.bat"

echo This will stop LocalProxy and delete:
echo data
echo node_modules
echo dist
echo.
if /I "%LOCALPROXY_AUTO%"=="1" (
  set CONFIRM=y
) else (
  set /p CONFIRM=Continue? (y/N): 
)

if /I not "%CONFIRM%"=="y" (
  echo Cancelled.
  if /I not "%LOCALPROXY_AUTO%"=="1" pause
  exit /b 0
)

if exist data\localproxy.pid (
  call "%SCRIPT_DIR%win-stop.bat"
)

if exist data rmdir /s /q data
if exist node_modules rmdir /s /q node_modules
if exist dist rmdir /s /q dist

echo LocalProxy runtime files deleted.
echo If you also want full deletion, delete this whole project folder.
if /I not "%LOCALPROXY_AUTO%"=="1" pause
