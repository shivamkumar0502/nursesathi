# Nurse Sathi Android app

Play Store app for https://nursesathi.in, built as a Trusted Web Activity: the live website opens full screen inside the app, so website updates reach the app without a new release.

- Package: `com.nursesathi.app` (never change after the first Play upload)
- Version: `appVersionCode` / `appVersionName` in `app/app/build.gradle` (bump both before each Play upload)
- Target SDK 36 (Android 16), min SDK 24
- Built by `.github/workflows/android.yml` on every push to `app/**` or by **Actions → Run workflow**
  - With the `ANDROID_KEYSTORE_*` secrets set: a signed `.aab`
  - Without them: an unsigned `.aab`, to be signed with the upload key
  - Each build is also saved on the `app-builds` branch
- `frontend/public/.well-known/assetlinks.json` must list the SHA-256 of the upload key **and** of the Play app signing key (Play Console → App integrity), or the app shows an address bar.

Local build (needs Android Studio / Android SDK 36):

```bash
cd app
./gradlew bundleRelease   # app/build/outputs/bundle/release/app-release.aab
```
