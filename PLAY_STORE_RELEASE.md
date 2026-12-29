# Building the Android APK & Publishing Pune Drift on Google Play

All files required to build an Android `.apk` and Play Store `.aab` are already included in this project:

- `android/` — Complete Gradle & Android Studio project (`com.punedrift.game`, Target SDK 36, landscape lock, fullscreen immersive mode, MH-12 adaptive icons & splash screens)
- `capacitor.config.json` — Capacitor Android app configuration
- `build-apk.sh` / `build-apk.bat` — One-command APK build scripts (macOS/Linux and Windows)
- `android/keystore.properties.example` — Signing config template for signed Play Store releases
- `.github/workflows/android-release.yml` — Automated GitHub Actions workflow that compiles `app-debug.apk`, `app-release.apk`, and `app-release.aab` in the cloud

## Option 1: Build APK Automatically on GitHub (Fastest — No Android Studio Setup)
1. Export/push this project to your GitHub repository.
2. Open the **Actions** tab on GitHub and wait ~3 minutes (or click **Run workflow** on **Build Android APK & Play Store AAB**).
3. Download **`pune-drift-debug-apk`** (`app-debug.apk`) and install it directly on any Android phone.

## Option 2: Build APK Locally on Your PC / Mac
1. Install **Node.js 22+** and **Android Studio** (with Android SDK Platform 36).
2. Download/clone this project and run:
   - **Windows**: Double-click `build-apk.bat` (or run `npm run android:apk`)
   - **macOS / Linux**: Run `./build-apk.sh` (or `npm run android:apk`)
3. Your APK is created at:
   `android/app/build/outputs/apk/debug/app-debug.apk`

## Option 3: Build Signed Release `.aab` for Google Play Store
1. Generate a signing key once:
   ```bash
   keytool -genkey -v -keystore android/pune-drift-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias pune-drift
   ```
2. Copy `android/keystore.properties.example` to `android/keystore.properties` and enter your passwords.
3. Run `npm run android:aab` (or open `android/` in Android Studio → **Build → Generate Signed Bundle / APK**).
4. Upload `android/app/build/outputs/bundle/release/app-release.aab` to **Google Play Console**.
