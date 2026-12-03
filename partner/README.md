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

## Store builds (EAS)

The app is linked to the `@xenfirm/nmpro-partner` EAS project. For a tester APK:

1. Run `npm ci` in this folder.
2. Run `npx eas-cli build -p android --profile preview` (APK for testers). The `production` profile builds a Play bundle.

Background push needs a separate Firebase setup before it can be tested: add an Android app for
`com.nammapros.partner` in the `nammapro-api` Firebase project, save its `google-services.json` here, add
`"googleServicesFile": "./google-services.json"` under `expo.android`, and upload its FCM V1 service account key
with `npx eas-cli credentials`. Rebuild the APK after that setup. The current APK can test sign-in, onboarding,
jobs, and foreground offer polling.

## Still to build

- A public web page for account deletion (Play asks for a link as well as the in-app option).
- Live location while on the way (`POST /technicians/jobs/<id>/location/`), earnings, invoices, leave requests.
- Paying the joining fee inside the app.
