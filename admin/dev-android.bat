@echo off
echo ==========================================
echo Capacitor Android Live Reload Runner
echo ==========================================
echo.

:: Detect and prioritize Android Studio's JDK 21 (required by Capacitor 7/8 source compatibility)
echo [INFO] Detecting Java SDK...
if exist "C:\Program Files\Android\Android Studio\jbr\bin\java.exe" (
    set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
    echo [SUCCESS] Set JAVA_HOME to Android Studio JDK: C:\Program Files\Android\Android Studio\jbr
) else if not exist "%JAVA_HOME%\bin\java.exe" (
    if exist "C:\Program Files\Microsoft\jdk-17.0.16.8-hotspot\bin\java.exe" (
        set "JAVA_HOME=C:\Program Files\Microsoft\jdk-17.0.16.8-hotspot"
        echo [INFO] Set JAVA_HOME to Microsoft JDK 17: C:\Program Files\Microsoft\jdk-17.0.16.8-hotspot
    ) else (
        echo [WARNING] No valid Java installation found. Using system default.
    )
) else (
    echo [INFO] Using existing JAVA_HOME: %JAVA_HOME%
)

echo.
echo [1/1] Running development server with live reload...
call pnpm dev:android
