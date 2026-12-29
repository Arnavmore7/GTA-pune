# Publishing Pune Drift to Google Play Store

The complete native Android project (`android/`) is already configured for Google Play:
- **Package ID**: `com.punedrift.game`
- **Target SDK**: Android 16 (API 36, meets Google Play's API 35+ policy)
- **Orientation & Fullscreen**: Locked to `sensorLandscape` with edge-to-edge immersive mode and custom `MH-12` launcher icons & splash screens.
- **Native Mobile Hooks**: Hardware Back button pause/exit handling, orientation lock, status bar hiding, and tactile haptics.

## Option 1: Build APK & AAB Automatically via GitHub (No Android Studio Required)
1. Push this project to GitHub (via AI Studio's GitHub export).
2. Open the **Actions** tab on GitHub and run **Build Android APK & Play Store AAB**.
3. Download `pune-drift-debug-apk` to install and test directly on your Android phone, or `pune-drift-release-aab` for signing.

## Option 2: Build Signed Play Store `.aab` Locally in Android Studio
1. Install Node.js 22+ and Android Studio.
2. Run:
   ```bash
   npm install
   npm run android:sync
   npm run android:open
   ```
3. In Android Studio: **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**.
4. Create a new upload keystore (`.jks`) and keep a safe backup of it + passwords (Google Play requires the same key for future updates).

## Google Play Store Checklist (4-Month Launch Plan)
1. **Google Play Console Account**: Register a developer account ($25 one-time fee). Personal accounts require a 14-day closed test with at least 12 testers before production access.
2. **Data Safety & Privacy**: Pune Drift stores only local best score/progress on-device (`localStorage`) and collects no personal user data, analytics, or ads.
3. **Store Assets**:
   - App Icon: `public/pwa-512x512.png` (512x512 PNG)
   - Feature Graphic: 1024x500 PNG screenshot/banner of Pune Drift
   - Phone & Tablet Screenshots: Minimum 2 landscape screenshots (`16:9`)
4. **Update Versions**: Before each new release, increment `versionCode` and `versionName` inside `android/app/build.gradle`.
