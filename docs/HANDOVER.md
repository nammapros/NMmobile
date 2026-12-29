# Handover

[Back to the handbook](README.md)

Status on **29 December 2026**. Update this page when something here changes.

## Accounts and access

Ask the owner to **invite your own account** with the smallest role you need. Don't share passwords. No account email or
password belongs in this public repository.

| Service | Used for | Identifier |
|---|---|---|
| GitHub | Code and backend deployment | `nammapros` and `dineshjadeja08` |
| Google Cloud and Firebase | API, secrets, sign-in, website hosting | Project `nammapro-api` |
| Google Play Console | Both apps. A **different Google account** from Firebase | Developer name "Nammapros" |
| Expo (EAS) | App builds, Android upload keys, push | Owner `dineshnms-team` |
| Neon | Production database | See `nmpro/infrastructure/deployment/GOOGLE_CLOUD.md` |
| Cloudinary | Images and private files | |
| Razorpay | Payments, refunds, webhooks | |
| Vercel | Admin panel | |
| MSG91 and SMTP | WhatsApp, SMS and email, when configured | |
| Domain registrar | nammapros.com | |

The owner should keep a private record of who holds each account and its recovery method. **Losing access to Expo or Play
Console would stop app updates**, so each needs at least two trusted administrators.

## Live now

| Item | State |
|---|---|
| Customer app | On Google Play in India since 21 December 2026: version 1.0.0, version code 3 |
| Partner app | On Google Play |
| Backend | Healthy, last deployed 18 December 2026 |
| Website, admin panel | Live |
| Location permissions declaration, customer app | Sent to Google 29 December 2026, **waiting for review** |

## Deadlines from Google

| Date | What |
|---|---|
| 1 January 2027 | Developer verification. Both package names show as **Registered**. Confirm the Identity tab too |
| 28 January 2027 | Location permissions declaration must be accepted, or updates to the customer app are blocked |
| 1 February 2027 | Play technical quality rules. Code shrinking is on. Memory use has not been measured |
| April 2027 | Restore sign-in on a new phone. Built for the partner app, **not built for the customer app** |
| August 2027 | Target Android 17 (API level 37) |

Check current dates in Play Console, because Google changes them.

## Finished in the code but not in the live customer app

These are on `main` and go out with the next version, 1.0.1:

- the new customer care number (commit `71a641d`);
- corrected About, FAQ and cancellation policy text (`601db20`, `ab4f4de`).

## Open work

**Customer app**

- Raise the version to 1.0.1 and release it.
- The bell always says "No new notifications", although the app has no notifications. Reword it, or build notifications.
- The policy text says customers can reschedule themselves, but the app has no button and tells them to contact support. Add the
  button (the API exists) or change the wording, here and in the Play listing.
- Restore sign-in, before April 2027. Reuse the partner app's module.
- iOS is not set up.

**Partner app**

- No automated tests and no CI.
- Alert improvements in [JOB_ALERTS_GUIDE.md](../partner/JOB_ALERTS_GUIDE.md).
- `partner/README.md` is out of date about the wallet and the web deletion page.

**Backend and operations**

- Confirm that the every-minute scheduled job is running. See [BACKEND.md](BACKEND.md#scheduled-jobs).
- Run the tests before deployment. The workflow does not run them.
- Fix or remove the failing `operations` and `technician` checks.
- Remove or clearly mark the older app copies in `nmpro`.

**Checks nobody has recorded as done on the Play version of the customer app**

- A full booking with a real Razorpay payment, then a refund.
- An account deletion request from the app through to completion in the admin panel.

## Your first week

1. Get invited to the accounts you need.
2. Read [README.md](README.md) and [ARCHITECTURE.md](ARCHITECTURE.md).
3. Run the backend and one app on your computer with [SETUP.md](SETUP.md).
4. Follow one booking from start to finish in the code: `customer/src/screens/CartModal.tsx` → `customer/src/api.ts` →
   `nmpro/services/api/config/v1_urls.py` → `domains/bookings/services.py`.
5. Make one small text change through a pull request.

## Keep this handbook useful

Update it in the same pull request as the change it describes. Update this page after every release, new account, new
deadline or change of ownership.
