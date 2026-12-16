# NMPRO Partner: Google Play submission notes

Copy the parts marked **Paste into Play Console** into the matching Play Console fields.
Fill in every `[…]` before submitting.

## 1. App access (Play Console → App content → App access)

**Paste into Play Console** ("All or some functionality is restricted", add instructions):

> NMPRO Partner is the work app for independent, verified home-service technicians (AC service, cleaning,
> repairs) who take jobs booked by customers through NammaPros (https://nammapros.com).
>
> Sign in: open the app → "Already a partner? Log in" → enter the phone number below → "Send code" →
> enter the code below. No SMS is sent for this test number.
>
> Phone: [+91 test number added in Firebase]   Code: [6-digit test code]
>
> This test partner is already verified and activated, so you can see Home, Jobs, Earnings, Profile and the
> Wallet. New partners register with Aadhaar, PAN, address proof and a selfie; our team verifies them before
> they can take jobs.

### Setting up the test login (do this before submitting)

1. Firebase Console → project `nammapro-api` → Authentication → Sign-in method → Phone →
   **Phone numbers for testing**: add a fictional number (for example `+91 98400 00000`) with a fixed 6-digit code.
2. Admin panel: create a partner for that number. Mark it **Verified**, record the joining fee as paid (or waived),
   turn **app access on**, add at least one service and area, and give the wallet a balance of at least ₹150
   (an adjustment) so job offers can be accepted.
3. Sign in once on a phone with that number and code to confirm it works. Keep this account active during review
   and after release (Google re-reviews updates).

## 2. Payments (explain in the review notes, and if Google asks)

**Paste into Play Console** (App access instructions, after the login text):

> Payments in this app are made by service partners, not consumers, and are platform fees for physical services:
> a one-time joining fee and a per-job fee taken from a prepaid wallet when a partner accepts an in-person
> home-service job. No digital content, features or subscriptions are sold. The work is performed at the
> customer's home and paid for by the customer separately. These fees are therefore collected through Razorpay
> under the physical goods and services exception of the Google Play Payments policy (section 3).

## 3. Permissions and why they are used

| Permission | Used for | When |
|---|---|---|
| Camera | Photographing Aadhaar, PAN, address proof and a selfie for verification; before and after photos of a job | Only when the partner taps a photo tile |
| Location (precise and approximate) | Matching a new partner to jobs in their area | Once, only when they tap "Get location" during registration (optional) |
| Notifications | New job alerts and account updates (verified, activated) | After sign-in, with the system prompt |
| Vibrate | The ringing job alert | With a job alert |

No background location, microphone, contacts, SMS, call log or all-files access. Photos use the system photo picker.

## 4. Data safety (Play Console → App content → Data safety)

Data is **encrypted in transit** (HTTPS). Users **can request deletion** (in the app: Profile → Delete my account,
or https://nammapros.com/delete-account). No data is sold. No advertising or analytics SDKs.

| Data type (Play category) | Collected | Shared | Purpose | Optional? |
|---|---|---|---|---|
| Name | Yes | No | Account management | Required |
| Phone number | Yes | Firebase (sign-in code) | Account management, fraud prevention | Required |
| Email address | Yes | No | Account management | Optional |
| Precise location | Yes | No | App functionality (job area) | Optional |
| Approximate location | Yes | No | App functionality | Optional |
| Photos | Yes | No | Identity verification, job records | Required for joining |
| Other info: government ID (Aadhaar, PAN, address proof images) | Yes | No | Identity verification, fraud prevention | Required for joining |
| Financial info: payment info | Yes, processed by Razorpay | Razorpay (payment processor) | Joining fee and wallet recharges | Required to take jobs |
| Financial info: purchase history (wallet entries) | Yes | No | App functionality, accounting | Required |
| App activity: other actions (jobs accepted, started, completed) | Yes | No | App functionality | Required |
| Device or other IDs (push notification token) | Yes | Firebase and Expo (to deliver notifications) | App functionality | Required for job alerts |

Service providers that process data on our behalf: Firebase (Google) for phone sign-in and push delivery,
Expo push service, Razorpay for payments.

## 5. Store listing checklist

- Privacy policy URL: https://nammapros.com/privacy-policy
- Delete account URL: https://nammapros.com/delete-account
- Screenshots of the app in use (Home with jobs, a job, Earnings, Wallet, registration). Not the sign-in screen.
- Content rating questionnaire completed. Target audience 18+ (service partners).
- Countries: India only.
- After the first upload: add the Play app signing SHA-1 and SHA-256 (Play Console → Test and release →
  App integrity) to the Firebase Android app `com.nammapros.partner`, or the sign-in code will not arrive for
  store installs.

## 6. Planned for 2027 (not needed for this submission)

- **Restore sign-in on a new phone** (Google requirement from April 2027): use Android's Restore Credentials
  so a partner who moves to a new phone stays signed in. Needs a small native module and a server endpoint.
- **Location button** (when the app targets Android 17, late 2027): switch the one-time "Get location" to the
  Android location button.
