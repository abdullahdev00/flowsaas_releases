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
set "EXE_PATH=%~dp0TechDineServer.exe"

echo ===========================================
echo   TechDine Local Server - One-Click Setup
echo ===========================================
echo.
echo 1. Registering Windows Service...
sc create %SERVICE_NAME% binPath= "%EXE_PATH%" start= auto displayname= "TechDine Local Server"
sc description %SERVICE_NAME% "Hafiz Sons Local Node.js Server for Order Syncing."

echo 2. Starting Service...
sc start %SERVICE_NAME%

echo.
echo ===========================================
echo ✅ INSTALLATION COMPLETE! 
echo Server is now running background as a Windows Service.
echo No need to run this again. It will auto-start with Windows.
echo ===========================================
pause

