@echo off
setlocal enabledelayedexpansion

echo ==========================================
echo Chrome Debugging Launcher
echo ==========================================
echo.
echo Select an option:
echo [1] Launch with Personal Profile (Muhammad Abdullah)
echo [2] Launch with Clean Temporary Profile (Fastest / Reliable)
echo.

set /p choice="Enter your choice (1 or 2): "

echo.
echo [1/2] Closing ALL existing Chrome processes...
powershell -Command "Stop-Process -Name chrome -Force -ErrorAction SilentlyContinue"
timeout /t 2 /nobreak >nul

if "%choice%"=="1" (
    echo [2/2] Starting Chrome with Personal Profile...
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --remote-allow-origins=* --user-data-dir="%LOCALAPPDATA%\Google\Chrome\User Data" --profile-directory="Default"
) else if "%choice%"=="2" (
    echo [2/2] Starting Chrome with Temporary Profile...
    set "tempDir=%TEMP%\DeepmindDebug"
    if exist "!tempDir!" rd /s /q "!tempDir!"
    mkdir "!tempDir!"
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --remote-allow-origins=* --user-data-dir="!tempDir!" --no-first-run --no-default-browser-check http://localhost:5173
) else (
    echo Invalid choice. Exiting...
    pause
    exit /b
)

echo.
echo SUCCESS: Browser started in Debug Mode!
echo Antigravity can now connect to port 9222.
echo.
pause
