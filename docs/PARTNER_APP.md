# Partner app (NMPRO Partner)

[Back to the handbook](README.md)

Folder: `partner/`. Expo SDK 58, TypeScript, English and Tamil. Android package `com.nammapros.partner`.

## Where things are

| Path | Contents |
|---|---|
| `App.tsx` | Decides which screen a partner sees from their account state on the server |
| `src/api.ts` | Every backend call, saved login, token refresh, restore sign-in |
| `src/alerts.ts` | Push registration, the job alert channel and ringtone |
| `src/screens/Auth.tsx`, `Join.tsx`, `Status.tsx` | Sign-in, registration, and the waiting, fee and rejected screens |
| `src/screens/Home.tsx` | Online switch, new job pop-up, job list, earnings, profile |
| `src/screens/JobDetail.tsx` | Doing a job: start code, completion, collecting payment |
| `src/screens/Wallet.tsx`, `src/config.ts` | Prepaid wallet |
| `src/razorpay.native.tsx`, `src/payment.tsx` | Joining fee and wallet payments |
| `src/i18n.tsx` | All English and Tamil text. Add both languages for new text |
| `src/agreement.ts`, `src/terms.ts` | Partner agreement text |
| `src/ui.tsx` | Shared buttons, fields, colours |
| `modules/restore-credentials/` | Our own Android module: keeps a partner signed in on a new phone |
| `plugins/withKeepAppResources.js` | Stops release builds deleting the ringtone and images. **Don't remove it** |

Files ending `.native.ts` run on phones. The matching file without `.native` is the web and Expo Go fallback.

## Which screen appears

| Account state | Screen |
|---|---|
| Not signed in | Welcome |
| Registered, documents pending or under review | Under verification |
| Rejected | Upload documents again |
| Verified, joining fee unpaid | Joining fee |
| Fee settled, app login not switched on | Waiting for activation |
| Active | Home |
| Suspended or anything else | Locked, with the server's message |

## Wallet

The wallet is controlled by the **server** setting `PARTNER_WALLET_ENABLED`. On 29 December 2026 it was **on** in
production: ₹6,000 per recharge, ₹150 per accepted job, and ₹1,500 joining fee taken from the first recharge.
`walletEnabled` in `app.json` is only the assumption until the server answers. `partner/README.md` still describes the
wallet as switched off, which is out of date.

These are fees for physical, in-person work, so they are collected with Razorpay and not Google Play billing. The
explanation for Google is in [PLAY_REVIEW_NOTES.md](../partner/PLAY_REVIEW_NOTES.md).

## Job alerts

A new job is sent as a high-priority Expo push on the `job-alerts` channel with its own ringtone. Android fixes a
channel's sound when it is first created, so changing the ringtone for existing installs needs a **new channel ID** in both
the app and `notifications/expo_push.py`.

Some phone brands stop background apps and delay alerts. [JOB_ALERTS_GUIDE.md](../partner/JOB_ALERTS_GUIDE.md) lists the
planned improvements.

## More detail

- [partner/README.md](../partner/README.md): Firebase, push and build setup
- [RESTORE_CREDENTIALS.md](../partner/RESTORE_CREDENTIALS.md): sign-in on a new phone, and how to test it
