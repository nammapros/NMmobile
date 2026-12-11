# Customer phone sign-in

The customer app uses native Firebase Phone Authentication. The Android and iOS app must run as an Expo development build or a release build; Expo Go does not contain the Firebase native module.

## Android

1. In Firebase Console for project `nammapro-api`, enable **Authentication → Sign-in method → Phone**.
2. Confirm the Android app package is `com.nammapros.customer` and register these fingerprints for the EAS development signing key:
   - SHA-1: `9D:DB:E8:67:44:3C:A9:78:4F:44:8C:7B:DD:F2:CB:00:38:54:F9:47`
   - SHA-256: `E4:80:4C:70:1C:AE:FD:16:99:38:D4:37:66:2C:50:38:C3:4F:6E:FE:15:4F:22:CC:4C:BF:A9:BA:71:3D:DE:27`
   Keep `google-services.json` in this directory up to date after registering them.
3. Build with `npx eas-cli build --platform android --profile development`, install the APK on a physical phone, then run `npx expo start --dev-client`.

Firebase sends and verifies the SMS code. The app exchanges the resulting Firebase ID token at `/api/v1/auth/firebase/`. The backend must have `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, and `PHONE_AUTH_DISABLED=false` configured. Never put Firebase service account credentials in the mobile app.

## iOS

Add an iOS app with bundle ID `com.nammapros.customer` in the same Firebase project, download its `GoogleService-Info.plist` into this directory, and set `expo.ios.googleServicesFile` in `app.json`. Then build an iOS development client. The React Native Firebase auth config plugin handles the iOS reCAPTCHA URL scheme during prebuild.

The app does not accept a fixed test OTP or create a local session when verification fails. Test with a real device and a phone number you control before release.
