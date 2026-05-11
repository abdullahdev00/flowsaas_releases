@echo off
:: Check for administrative privileges
net session >nul 2>&1
if %errorLevel% == 0 (
    echo [Admin Access Confirmed]
) else (
    echo ===========================================
    echo ❌ ERROR: PLEASE RUN AS ADMINISTRATOR
    echo Right-click this file and select "Run as administrator"
    echo ===========================================
    pause
    exit /b
)

set "SERVICE_NAME=TechDineLocalServer"

echo ===========================================
echo   TechDine Local Server - Uninstalling...
echo ===========================================
echo.
echo 1. Stopping Service...
sc stop %SERVICE_NAME%

echo 2. Removing Windows Service...
sc delete %SERVICE_NAME%

echo.
echo ===========================================
echo ✅ UNINSTALLATION COMPLETE! 
echo The background service has been removed.
echo You can now delete the files if you want.
echo ===========================================
pause
