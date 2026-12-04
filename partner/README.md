# NMPRO Partner

The NammaPros technician app (React Native, Expo SDK 58, TypeScript). Backend: the NammaPros Django API in
`services/api`, signed in with bearer tokens.

This folder is kept outside the npm workspaces (`apps/*`) on purpose, so the websites' installs and the
Netlify build are not affected by React Native.

## What it does today

- **Sign in** with mobile OTP (any registered partner; jobs open only after activation).
- **Join**: details (OTP, alt number, email, GPS) → working location (city, areas, services) → documents
  (Aadhaar front/back, PAN, bank passbook, address proof, selfie) → under verification → pay the joining fee
  online once verified → admin activates the account (see "Onboarding order").
- **Jobs**: Go online / offline, ringing pop-up for each new job in the partner's areas (first to accept gets
  it), job requests list, upcoming jobs.
- **Job flow**: On the way → Arrived → Inspection → Quotation (customer approves in their app) or fixed price →
  Start work with the customer's start OTP → Complete (checklist, notes) → Collect cash / UPI at the visit.
- **Push**: after sign-in the app registers its Expo push token at `POST /api/devices/register/`.
- **Account**: privacy policy link, delete-account request (`POST /api/v1/account/data-requests/`), sign out.
- Android back button, session expiry (back to sign-in), English and Tamil.

## Design

Screens follow the NammaPros partner mockups: Welcome (logo, partners photo, Get Started) → Partner Registration
(name, phone + OTP, alternative number, email, GPS) → Working Location (city, areas, services) → Documents
(Aadhaar front/back, PAN, bank passbook, address proof, selfie) → Service Agreement (wallet only) →
Registration Successful → Under Verification → Profile Activated → Home, New Lead pop-up, Wallet.
The kit is in `src/ui.tsx` (Poppins, wine `#800020`, pill buttons, icon fields, city skyline). Logo and photo come
from the customer app's brand folder (`assets/brand/`).

The API stores name, phone, city, areas, services, experience, Aadhaar, PAN, selfie, the address proof (uploaded
as an `ADDRESS` document right after joining) and, with the backend branch `claude/partner-wallet-push`, the
alternative number, email, GPS location and service-agreement acceptance. The bank passbook is not stored yet, so it
is optional.

## Wallet (built, switched off)

The wallet (balance card on Home, Wallet with history and Recharge, ₹ per lead on the New Lead pop-up, the Service
Agreement step in registration from `src/terms.ts`, and "Recharge to join" on the joining-fee screen) shows only when
`expo.extra.walletEnabled` is `true` in `app.json`. Turn it on together with `PARTNER_WALLET_ENABLED=true` on the API
(branch `claude/partner-wallet-push` of the backend), which provides:

- `GET /api/v1/technicians/wallet/` → `{ balance_paise, lead_charge_paise, low_balance_paise, recharge_paise,
  transactions: [{ id, kind: RECHARGE | JOINING_FEE | LEAD | REFUND | ADJUSTMENT, amount_paise, balance_after_paise,
  created_at, note }] }`. It also checks unpaid recharges with Razorpay, so the balance updates when the partner
  comes back from paying.
- `POST /api/v1/technicians/wallet/recharge/` → `{ id, amount_paise, payment_url }` (Razorpay payment link).
- Accepting a lead charges `lead_charge_paise`; with too little balance the accept fails with 402 and partners who
  cannot pay are not sent offers. The first recharge pays the joining fee (`WALLET_JOINING_FEE_PAISE`).
- Staff refunds/adjustments: `GET/POST /api/v1/admin/technicians/<id>/wallet/`.

## Run it

```bash
cd partner
npm install
npx expo start            # scan the QR code with Expo Go, or press a / i for an emulator
npx expo start --web      # quick check in a browser
```

The app talks to the production Cloud Run API (`app.json` → `expo.extra.apiBaseUrl`). To use a local API,
create `.env.local` (not committed) with:

```
EXPO_PUBLIC_API_BASE_URL=http://<your-computer-ip>:8000
```

A phone cannot reach `localhost` on your computer; use the computer's network IP. Test OTP codes from the
server (`development_code`) are shown only in development builds.

## Ringtone

`assets/sounds/job_alert.wav` rings in the app and is the sound of the Android "Job alerts" notification
channel. Replace that file (same name) to change it. Custom notification sounds need a development or
store build; Expo Go plays the default sound.

## Onboarding order

1. **Register** in the app (details, working location, documents) → "Under Verification".
2. **Team verifies the KYC** in admin (status VERIFIED, active). The partner gets a "Documents verified" push.
3. **Partner pays the joining fee online** in the app (Razorpay payment link: UPI, cards, net banking). The API
   refuses payment before step 2. Paid is confirmed by the `payment_link.paid` webhook, or when the app checks again.
   Staff can still record a cash/bank payment or waive the fee in admin.
4. **Admin activates the account** (switches on "app login"; refused until the fee is paid). The partner gets a
   "Your account is active" push, sees "Profile Activated" and can go online for jobs.

Needs the backend branch `claude/partner-wallet-push` (endpoints `POST /technicians/joining-fee/link/`, the
`payable` flag on `GET /technicians/joining-fee/`, `app_login_enabled` on `GET /technicians/me/`).

## Firebase (push notifications on Android)

Expo sends the push through Firebase Cloud Messaging, so the partner app needs to be registered in Firebase:

1. **Open the project.** In https://console.firebase.google.com open the NammaPros project (the one the customer app
   uses, `com.nammapros.customer`). A separate project also works.
2. **Add the Android app.** Project overview → *Add app* → Android. Package name: `com.nammapros.partner`
   (must match `app.json`). Nickname: `NMPRO Partner`. Skip the SHA-1 for now (push does not need it).
3. **Download `google-services.json`** (done for `com.nammapros.partner`) and put it in this folder (`partner/google-services.json`). `app.config.js` adds
   it to the build automatically. Skip Firebase's "add SDK" steps: Expo does that.
4. **Link the app to EAS**: done (`@xenfirm/nmpro-partner`, `expo.extra.eas.projectId` in `app.json`). For a new
   project you would run `npx eas-cli init` here; without the project id the app cannot get a push token.
5. **Give EAS the FCM key.** Firebase → Project settings → *Service accounts* → *Generate new private key* (a JSON
   file, keep it private, never commit it). Then `npx eas-cli credentials` → Android → `production` →
   *Google Service Account* → *Manage your Google Service Account Key for Push Notifications (FCM V1)* → upload it.
6. **Build and install** a test APK: `npx eas-cli build -p android --profile preview`. Push and the custom ringtone
   do not work in Expo Go; they need this build.
7. **Check it.** Sign in on the phone (it registers its token with the API), then from admin verify the partner:
   the phone should show "Documents verified".

iOS later: add an iOS app in Firebase (`com.nammapros.partner`) and let `eas build -p ios` create the APNs key.

## Phone sign-in (Firebase)

Firebase sends and checks the SMS code, like the customer app. The app sends the Firebase ID token to the API
(`POST /api/v1/auth/firebase/partner/` to sign in; `firebase_token` with the join request), and the API checks the
partner rules before issuing its own tokens. Expo Go and web have no Firebase module, so there the app falls back to the
server's own code (`/auth/otp/request/`, development only).

1. Firebase Console → project `nammapro-api` → Authentication → Sign-in method → **Phone** is on (already on for the customer app).
2. Project settings → the Android app `com.nammapros.partner` → **Add fingerprint**: add the SHA-1 and SHA-256 of every key
   that signs an APK you install. For EAS builds run `npx eas-cli credentials` → Android → the build profile → copy the
   fingerprints. For Play Store releases, also add the **App signing key** fingerprints from Play Console → App integrity.
   Without the right fingerprint Firebase refuses to send the code.
3. Rebuild the APK (`npx eas-cli build -p android --profile preview`). A change to Firebase needs a new build, not an update.
4. The API needs `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY` and `PHONE_AUTH_DISABLED=false` (set already for the customer app).

For iOS, add an iOS app `com.nammapros.partner` in Firebase, put its `GoogleService-Info.plist` here and set
`expo.ios.googleServicesFile` before building for iOS.

## Store builds (EAS)

The app is linked to the `@xenfirm/nmpro-partner` EAS project, and `google-services.json` (Firebase project
`nammapro-api`) is in this folder. For a tester APK:

1. Run `npm ci` in this folder.
2. Upload the FCM V1 key once (step 5 under Firebase above), so background push works in the build.
3. Run `npx eas-cli build -p android --profile preview` (APK for testers). The `production` profile builds a Play bundle.
4. `npx eas-cli submit -p android` uploads the Play bundle to Google Play (needs a Play Console service account).

## Still to build

- A public web page for account deletion (Play asks for a link as well as the in-app option).
- Live location while on the way (`POST /technicians/jobs/<id>/location/`), earnings, invoices, leave requests.
