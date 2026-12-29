#!/usr/bin/env bash
set -euo pipefail

echo "1/3 Building web bundle..."
npm install
npm run build

echo "2/3 Syncing assets and plugins to Android project..."
npx cap sync android

echo "3/3 Building Android APK..."
cd android
chmod +x gradlew
./gradlew assembleDebug

echo ""
echo "APK ready at:"
echo "  android/app/build/outputs/apk/debug/app-debug.apk"
