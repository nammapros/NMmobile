# NammaPros Customer App (React Native / Expo)

Customer app for booking NammaPros home services in Chennai and Coimbatore. It uses the
same live backend as nammapros.com (`dineshjadeja08/nmpro`, `services/api`).

- **API**: `https://nammapros-api-production-177323361322.asia-southeast1.run.app`
  (set by `EXPO_PUBLIC_API_BASE_URL` / `app.json → extra.apiBaseUrl`). Release builds
  always use it; the backend switcher in Account exists only in development builds.

## How the main flows work

| Flow | Backend endpoints |
| --- | --- |
| Sign in | Native Firebase phone OTP (`@react-native-firebase/auth`) → `POST /auth/firebase/` (CSRF-protected) → bearer access/refresh tokens. Refresh: `POST /auth/refresh/` (rotating, single-flight). |
| Addresses | `GET/POST /customers/addresses/` |
| Checkout | `GET /availability/slots/` → `POST /serviceability/check/` → `POST /checkout/holds/` → `POST /checkout/quote/` → `POST /bookings/` (Idempotency-Key) |
| Payment | When the quote is `PREPAID`/`ADVANCE`, the booking is `AWAITING_PAYMENT`: `POST /bookings/{id}/payment-order/` → Razorpay Checkout (WebView) → `POST /bookings/{id}/payment-verify/`. The Razorpay webhook also settles payments server-side. `PAY_AT_VISIT` bookings are confirmed immediately. |
| Bookings | `GET /bookings/`, `GET /bookings/{id}/`, `POST /bookings/{id}/cancel/`, `POST /bookings/{id}/review/` |
| Delete account | `POST /account/data-requests/` (in app: Account → Delete account) |

The app never shows invented data: if a request fails, the user sees an error and can retry.

## Development

Phone sign-in, Razorpay and Sentry use native modules, so the app runs in a
**development build**, not Expo Go.

```bash
npm install
npx eas build --profile development --platform android   # once, install on device
npx expo start --dev-client
```

Firebase test phone numbers (Firebase Console → Authentication → Sign-in method → Phone)
are the way to sign in during QA without real SMS.

Checks (also run in CI):

```bash
npm run typecheck
npm run lint
npm test
```

## Configuration

| Setting | Where |
| --- | --- |
| API URL | `.env` `EXPO_PUBLIC_API_BASE_URL` |
| Crash reporting | `EXPO_PUBLIC_SENTRY_DSN` (EAS env var for production builds). Empty = disabled. |
| Support phone / WhatsApp / email | `app.json → extra.support` |
| Privacy, terms, cancellation, account-deletion URLs | `app.json → extra.legal` |
| Android build number | Managed by EAS (`appVersionSource: remote`, `autoIncrement` on production) |

## Release checklist (things outside this repo)

1. **Firebase**: add the SHA-1 and SHA-256 of the Play app-signing key and the upload key to the
   Android app in Firebase (Project settings) and enable the Play Integrity API, or phone OTP fails
   on real devices.
2. **Firebase API key**: in Google Cloud Console → Credentials, restrict the Android key to package
   `com.nammapros.customer` + the signing SHA-1s, and to the Identity Toolkit API.
3. **iOS** (if shipping iOS): add `GoogleService-Info.plist`, set `ios.googleServicesFile` in
   `app.json`, upload an APNs key to Firebase, and add iOS submit config to `eas.json`.
4. **Razorpay** must be enabled on the backend (`RAZORPAY_ENABLED`) for prepaid/advance services.
5. **Sentry**: create a project and set `EXPO_PUBLIC_SENTRY_DSN` (and `SENTRY_AUTH_TOKEN`,
   `SENTRY_ORG`, `SENTRY_PROJECT` to upload source maps; then remove `SENTRY_DISABLE_AUTO_UPLOAD`).
6. **Play Console**: privacy policy URL = `extra.legal.privacyPolicyUrl`; account deletion URL =
   `extra.legal.accountDeletionUrl`; complete the Data safety form (phone number, address, payment
   info via Razorpay, crash logs).
7. Confirm the support phone/WhatsApp number in `app.json → extra.support`.

## Production build

```bash
npx eas build --profile production --platform android
npx eas submit --profile production --platform android
```
