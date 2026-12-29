# Troubleshooting

[Back to the handbook](README.md)

## First checks

1. Open the API's [health](https://nammapros-api-production-177323361322.asia-southeast1.run.app/api/v1/health/) and
   [ready](https://nammapros-api-production-177323361322.asia-southeast1.run.app/api/v1/ready/) pages. If health works and ready
   fails, the problem is the database connection.
2. Does it happen on the website too? If yes, look at the backend. If only in an app, look at the app or its build.
3. Google Cloud Console → Cloud Run → `nammapros-api-production` → **Logs**. Search for the `request_id` from the error.

## Sign-in code does not arrive

Message: "Could not send verification code" or "Sign-in is temporarily unavailable".

**It works in an EAS build but not when installed from Google Play.** The Play signing certificate is not registered.
This happened at launch and took a long time to find.

Google Play re-signs the app, so phones see Google's certificate, not the EAS one. For the **customer app**, the certificate
that phones actually present is:

```text
SHA-1    54:ED:C9:01:8D:9E:7B:44:43:99:6B:1F:32:7C:14:BE:BD:7C:01:9D
SHA-256  2C:35:0D:B5:93:2D:C9:31:7C:77:8E:D3:D6:AC:86:8F:0E:BA:6B:88:A4:33:11:60:B8:16:7B:B0:DD:6B:9B:2A
```

> Play Console also shows a "hybrid" certificate starting `15:FE:2C`. Phones do **not** use it. Adding only that one leaves
> sign-in broken.

It must be added in **two** places:

1. Firebase Console → Project settings → the Android app `com.nammapros.customer` → **Add fingerprint** (SHA-1 and SHA-256).
2. Google Cloud Console → APIs & Services → Credentials → the Android API key → **Android apps** → package name and SHA-1.
   Without this, Google answers 403 "Permission denied".

The partner app has its own certificate. Use the `deployment_cert.der` file from Play Console's certificate download, or
read it from an installed copy of the app:

```bash
adb shell pm path com.nammapros.partner
adb pull <path ending in base.apk> app.apk
apksigner verify --print-certs app.apk
```

**Other causes**

| Check | Where |
|---|---|
| Phone sign-in is on | Firebase → Authentication → Sign-in method |
| Billing plan is active | Firebase → Usage and billing. Real SMS needs the Blaze plan |
| India is allowed | Firebase → Authentication → Settings → SMS region policy |
| Too many attempts | Wait, or use a Firebase test number |
| Server refuses after a correct code | `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `PHONE_AUTH_DISABLED=false` on Cloud Run |

To see the real error, connect the phone with USB debugging and run `adb logcat | grep -i -E "firebase|identitytoolkit|integrity"`
while pressing Send code.

## Booking and jobs

| Problem | Likely reason |
|---|---|
| "We don't serve this area" | The PIN code has no active zone, or that service has no coverage in the zone |
| No time slots | No active price for the package, a schedule closure, or slots are full |
| "The price changed" or "quote expired" (409 or 410) | Normal protection. The customer reviews the new price |
| Paid, but the booking still says awaiting payment | Check the payment in Razorpay, then webhook deliveries, then API logs. Don't create a second booking |
| Unpaid bookings never expire, messages stay queued | The scheduled job may not be running. See [BACKEND.md](BACKEND.md#scheduled-jobs) |
| No partner gets the job | Work through the list in [ARCHITECTURE.md](ARCHITECTURE.md#how-a-job-reaches-a-partner) |
| Partner gets alerts late | Battery saver. See [JOB_ALERTS_GUIDE.md](../partner/JOB_ALERTS_GUIDE.md) |
| A service is missing from the app | It or its category is inactive, or "show in app" is off in the admin panel |

## Website and admin panel

| Problem | Likely reason |
|---|---|
| Browser shows a CORS or CSRF error | The site's address is missing from `CORS_ALLOWED_ORIGINS` or `DJANGO_CSRF_TRUSTED_ORIGINS` |
| A change in admin is not on the website | Page cache. Wait up to an hour |
| A changed `NEXT_PUBLIC_` setting has no effect | Rebuild the site |
| Staff member is locked out | Five wrong passwords lock the account for 15 minutes |

## Building the apps

| Problem | Fix |
|---|---|
| "Cannot find module" after pulling | `npm ci` in that app's folder |
| Works in development, crashes in release | Code shrinking. Test a `preview` build and check for a missing keep rule |
| Ringtone or images missing in release | `plugins/withKeepAppResources.js` was removed or changed |
| Play says the version code was already used | Build again with the `production` profile, which raises it |
| Play says the wrong signing key was used | The build used a different upload key. Use the existing EAS project and its credentials |
