# Backend

[Back to the handbook](README.md)

Repository: [dineshjadeja08/nmpro](https://github.com/dineshjadeja08/nmpro), folder `services/api`.
Python 3.12, Django 5.2, Django REST Framework, PostgreSQL (Neon), Redis.

| | |
|---|---|
| Production address | `https://nammapros-api-production-177323361322.asia-southeast1.run.app` |
| Health, no database | `/api/v1/health/` |
| Ready, includes a database check | `/api/v1/ready/` |
| Live API reference | `/api/docs/` |

Older documents in `nmpro/docs` and `nmpro/planning` describe earlier phases. Some say booking or payment does not exist.
Use them for background only.

## Where things are

| Path under `services/api` | Responsibility |
|---|---|
| `config/settings.py` | Every setting, with its default |
| `config/v1_urls.py` | Every API address and the view behind it. **Best starting point when tracing a feature** |
| `domains/users` | Accounts, sign-in, tokens, data deletion |
| `domains/catalog` | Categories, services, packages, prices, brands, banners, blog, FAQs, reviews |
| `domains/locations` | Cities, zones, coverage, addresses, Google Maps lookups |
| `domains/bookings` | Slots, holds, quotes, bookings, status rules, cancellation |
| `domains/payments` | Razorpay, webhooks, refunds, invoices, receipts |
| `domains/technicians` | Partners, documents, job offers, jobs, quotations, earnings, wallet |
| `domains/operations` | Leads, manual dispatch, scheduling, support tickets |
| `domains/administration` | Staff roles, reports, ledger, settlements, platform settings |
| `domains/notifications` | Push, WhatsApp, SMS, email |
| `domains/promotions` | Coupons and referrals |
| `domains/audit` | Record of important actions |
| `common` | Login tokens, CSRF, error format, file storage |

Inside a domain: `models.py` is the data, `services.py` the business rules, `views.py` the web layer. Put rules in `services.py`.

## Conventions

- Errors look like `{"error": {"code", "message", "fields", "request_id"}}`. Use `request_id` to find the entry in Cloud Run logs.
- Views need a signed-in user unless they say otherwise. Staff views must also check a capability from `administration/rbac.py`.
- Changes to slots, bookings, payments and wallets run in a transaction with `select_for_update`. Keep it that way: it
  prevents double bookings and double charges.
- Staff roles: `SUPER_ADMIN`, `FINANCE_ADMIN`, `FINANCE_VIEWER`, `OPERATIONS_MANAGER`, `DISPATCH_OPERATOR`,
  `SUPPORT_AGENT`, `CATALOG_MANAGER`, `TECHNICIAN_VERIFIER`.

## Deployment

Pushing to `main` deploys automatically if `services/api/**` or `infrastructure/docker/api.Dockerfile` changed.

1. GitHub Actions builds the image and stores it in Artifact Registry, tagged with the commit.
2. It updates the Cloud Run service `nammapros-api-production` (project `nammapro-api`, region `asia-southeast1`).
3. It checks the health and ready addresses.

The deployment does **not** run tests or migrations, and it keeps the service's existing settings and secrets. Run the
tests yourself before merging.

**To undo a bad deployment:** Google Cloud Console → Cloud Run → `nammapros-api-production` → Revisions → send 100% of traffic
to the previous revision. Then fix the code. Check that the older code still works with the current database first.

**A second workflow, "Phase 7 configuration checks", currently shows as failed.** On 18 December 2026 its API, image, web
and admin jobs passed. Only the `operations` and `technician` jobs failed, at `npm ci` for the older apps. It does not block
the API deployment, but look at which job failed before ignoring it.

## Database migrations

1. Create it locally: `python manage.py makemigrations`. Read the generated file.
2. Make it safe for the code that is **already running**: add nullable columns or defaults, and remove old columns only in a later release.
3. Take a Neon backup branch before anything risky.
4. Apply it to production **before** merging code that needs it.
5. Check with `python manage.py showmigrations`, then merge.

Migration commands use `DATABASE_URL_UNPOOLED` (the direct Neon address), while the running API uses the pooled
`DATABASE_URL`. `infrastructure/deployment/run-migration.sh` runs a Cloud Run migration job, but confirm that the job exists
before relying on it. Only someone authorised to access the production database should do this.

## Scheduled jobs

`python manage.py run_periodic_jobs` is meant to run **every minute**. It releases expired holds, expires unpaid bookings,
retries payment events, syncs refunds, sends queued messages, expires job offers and removes old identity documents.
`infrastructure/deployment/deploy-periodic-job.sh` creates the Cloud Run job and its Cloud Scheduler trigger.

> **Confirm this in Google Cloud.** The deployment notes from 18 November 2026 say this job had not been deployed, and it
> could not be checked while writing this handbook. Look for `nammapros-periodic-production` under Cloud Scheduler. Without
> it, the tasks above do not run on their own. The first wave of job offers does not depend on it.

The API deployment does not update this job's image. If it exists, redeploy it when its code changes.

## Settings

Ordinary settings are Cloud Run environment variables. Secrets are in Google Secret Manager. `config/settings.py` lists every
setting and refuses to start in production when an important one is missing or unsafe.

| Group | Names |
|---|---|
| Core | `NAMMAPROS_ENV`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `DJANGO_CSRF_TRUSTED_ORIGINS` |
| Secret: core | `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `REDIS_URL` |
| Sign-in | `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `PHONE_AUTH_DISABLED` |
| Payments | `RAZORPAY_ENABLED`, `RAZORPAY_KEY_ID`, secrets `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` |
| Files and maps | `CLOUDINARY_*`, `GOOGLE_MAPS_API_KEY` |
| Booking | `PUBLIC_BOOKING_ENABLED`, `BOOKING_AUTO_SLOTS_ENABLED`, `BOOKING_HOLD_MINUTES`, `PAYMENT_CHECKOUT_MINUTES` |
| Dispatch | `JOB_BROADCAST_ENABLED`, `JOB_BROADCAST_BUSY_DELAY_SECONDS`, `AUTOMATIC_DISPATCH_ENABLED` |
| Partners | `PARTNER_WALLET_ENABLED`, `WALLET_*`, `TECHNICIAN_JOINING_FEE_PAISE`, `TECHNICIAN_MEMBERSHIP_DAYS` |
| Cancellation | `CANCELLATION_*`, `FREE_RESCHEDULES`, `RESCHEDULE_LATE_FEE_PAISE` |
| Messages | `WHATSAPP_*`, `SMS_*`, `EMAIL_*`, `MSG91_AUTH_KEY`, `EXPO_PUSH_ENABLED` |

- A new website address must be added to **both** `CORS_ALLOWED_ORIGINS` and `DJANGO_CSRF_TRUSTED_ORIGINS`.
- Changing `JWT_SIGNING_KEY` signs out everyone who uses the apps.
- Changing cancellation fees changes what customers are promised. Update the policy text and `CANCELLATION_POLICY_VERSION` together.
