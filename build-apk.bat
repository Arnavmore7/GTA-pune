@echo off
setlocal enabledelayedexpansion

echo 1/3 Building web bundle...
call npm install || exit /b 1
call npm run build || exit /b 1

echo 2/3 Syncing assets and plugins to Android project...
call npx cap sync android || exit /b 1

echo 3/3 Building Android APK...
cd android || exit /b 1
call gradlew.bat assembleDebug || exit /b 1

echo.
echo APK ready at:
echo   android\app\build\outputs\apk\debug\app-debug.apk
pause
