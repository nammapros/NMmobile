# NMPRO Partner

The NammaPros technician app (React Native, Expo SDK 58, TypeScript). Backend: the NammaPros Django API in
`services/api`, signed in with bearer tokens.

This folder is kept outside the npm workspaces (`apps/*`) on purpose, so the websites' installs and the
Netlify build are not affected by React Native.

## What it does today

- **Sign in** with mobile OTP (approved partners with app access).
- **Join** in 4 steps: About you (OTP, services, city, areas) → Documents (Aadhaar front/back, PAN, photo, by
  camera or gallery) → Joining fee (team collects it for now) → Review.
- **Jobs**: Go online / offline, ringing pop-up for each new job in the partner's areas (first to accept gets
  it), job requests list, upcoming jobs.
- **Job flow**: On the way → Arrived → Inspection → Quotation (customer approves in their app) or fixed price →
  Start work with the customer's start OTP → Complete (checklist, notes) → Collect cash / UPI at the visit.
- **Push**: after sign-in the app registers its Expo push token at `POST /api/devices/register/`.
- **Account**: privacy policy link, delete-account request (`POST /api/v1/account/data-requests/`), sign out.
- Android back button, session expiry (back to sign-in), English and Tamil.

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

## Store builds (EAS)

Before the first build:

1. `npx eas-cli init` — links the app to an EAS project and writes `expo.extra.eas.projectId` (push tokens need it).
2. Firebase: add an Android app for `com.nammapros.partner`, save its `google-services.json` here and add
   `"googleServicesFile": "./google-services.json"` under `expo.android`; upload the FCM key with `npx eas-cli credentials`.
3. `npx eas-cli build -p android --profile preview` (APK for testers) or `--profile production` (Play bundle).

## Still to build

- Server side of push: the API stores device tokens but only sends job offers as web push. It must also send
  them to the partner's Expo push tokens (`DeviceToken` rows) on the `job-alerts` channel.
- A public web page for account deletion (Play asks for a link as well as the in-app option).
- Live location while on the way (`POST /technicians/jobs/<id>/location/`), earnings, invoices, leave requests.
- Paying the joining fee inside the app.
