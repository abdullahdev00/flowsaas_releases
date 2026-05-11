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
set "TARGET_PATH=C:\Program Files (x86)\TechDine Local Server\TechDineServer.exe"

echo ===========================================
echo   TechDine Local Server - Updating...
echo ===========================================
echo.
echo 1. Stopping existing Service (Please wait)...
sc stop %SERVICE_NAME% >nul 2>&1
timeout /t 4 /nobreak >nul

echo 2. Replacing Server File...
copy /Y "%EXE_PATH%" "%TARGET_PATH%"
if %errorLevel% neq 0 (
    echo ❌ ERROR: Could not copy file. Ensure the service is fully stopped.
    pause
    exit /b
)

echo 3. Starting Service...
sc start %SERVICE_NAME%

echo.
echo ===========================================
echo ✅ UPDATE COMPLETE! 
echo Server is running with the new error logging changes.
echo ===========================================
pause
