@echo off
echo ==========================================
echo Capacitor Android APK Builder
echo ==========================================
echo.

:: Detect and prioritize Android Studio's JDK 21 (required by Capacitor 7/8 source compatibility)
echo [INFO] Detecting Java SDK...
if exist "C:\Program Files\Android\Android Studio\jbr\bin\java.exe" (
    set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
    echo [SUCCESS] Set JAVA_HOME to Android Studio JDK 21: C:\Program Files\Android\Android Studio\jbr
) else if not exist "%JAVA_HOME%\bin\java.exe" (
    if exist "C:\Program Files\Microsoft\jdk-17.0.16.8-hotspot\bin\java.exe" (
        set "JAVA_HOME=C:\Program Files\Microsoft\jdk-17.0.16.8-hotspot"
        echo [INFO] Set JAVA_HOME to Microsoft JDK 17: C:\Program Files\Microsoft\jdk-17.0.16.8-hotspot
    ) else (
        echo [WARNING] No valid Java installation found. Proceeding with default environment...
    )
) else (
    echo [INFO] Using existing JAVA_HOME: %JAVA_HOME%
)

echo.
echo [1/3] Building web assets...
call pnpm build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Web build failed.
    pause
    exit /b %errorlevel%
)

echo.
echo [2/3] Syncing assets with Capacitor...
call npx cap sync android
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Capacitor sync failed.
    pause
    exit /b %errorlevel%
)

echo.
echo [3/3] Compiling Android app to APK...
cd android
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Gradle build failed. Check Java/Android SDK configuration.
    cd ..
    pause
    exit /b %errorlevel%
)

cd ..
echo.
echo ==========================================
echo Build successful!
echo APK location: admin\android\app\build\outputs\apk\debug\app-debug.apk
echo ==========================================
pause
