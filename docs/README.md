# NammaPros developer handbook

Start here if you are new to NammaPros. It covers all four repositories, not only this one.

Written 29 December 2026 from the code on each repository's `main` branch. When this handbook and the code disagree,
trust the code and correct the handbook in the same change.

> **All four repositories are public.** Never commit passwords, API secrets, database URLs, service-account files,
> signing keys, customer data or staff phone numbers, and never write them in these documents. This handbook says
> *where* each secret is kept, never its value.

## What NammaPros is

NammaPros sells home services (AC, appliances, cleaning, electrician, plumber, carpenter and more) in Chennai.

1. A **customer** books a service on the website or the customer app, and pays an advance, the full price, or at the visit.
2. The **backend** offers the job to every eligible **partner** (technician) in that area. The first to accept gets it.
3. The partner does the job using the partner app.
4. **Staff** run everything else from the admin panel: catalogue, prices, areas, partners, bookings, refunds, reviews.

## The system at a glance

```text
 Customer app          Partner app          Website              Admin panel
 (Expo, Android)       (Expo, Android)      (Next.js)            (Next.js)
 NMmobile/customer     NMmobile/partner     nmfrontend           nm-admin
        \                    |                  |                   /
         \___________________|__________________|__________________/
                                     |
                         Django REST API  (/api/v1)
                         nmpro/services/api, on Google Cloud Run
                                     |
        +-------------+--------------+--------------+----------------+
        |             |              |              |                |
      Neon          Redis        Cloudinary      Razorpay       Firebase, Expo push,
   (PostgreSQL)  (cache, locks)  (images, files) (payments)     Google Maps, MSG91
```

There is **one backend and one database**. The apps, website and admin panel are only clients of the API. Prices, slots,
eligibility, refunds and booking status are always decided by the server.

## Repositories

| Repository | What it is | Goes live through |
|---|---|---|
| [nammapros/NMmobile](https://github.com/nammapros/NMmobile) (this one) | Customer app and partner app | EAS build, then Google Play |
| [dineshjadeja08/nmpro](https://github.com/dineshjadeja08/nmpro) | Backend API, in `services/api` | GitHub Actions to Cloud Run, on push to `main` |
| [nammapros/nmfrontend](https://github.com/nammapros/nmfrontend) | Customer website, nammapros.com | Firebase App Hosting |
| [nammapros/nm-admin](https://github.com/nammapros/nm-admin) | Admin panel, admin.nammapros.com | Vercel |

**Avoid editing the wrong copy.** `nmpro` also contains `apps/web`, `apps/admin` and `mobile/nmpro-partner`. They are
older copies. The live website, admin panel and partner app are built from the separate repositories above.

## Read next

| Document | Read it when you want to |
|---|---|
| [SETUP.md](SETUP.md) | Run any part of the project on your computer |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Understand booking, payment, job dispatch and sign-in |
| [CUSTOMER_APP.md](CUSTOMER_APP.md) | Change the customer app |
| [PARTNER_APP.md](PARTNER_APP.md) | Change the partner app |
| [BACKEND.md](BACKEND.md) | Change the API, database, scheduled jobs or settings |
| [WEBSITE_AND_ADMIN.md](WEBSITE_AND_ADMIN.md) | Change the website or admin panel |
| [RELEASING.md](RELEASING.md) | Put a change live, including on Google Play |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Fix a problem, especially sign-in codes not arriving |
| [HANDOVER.md](HANDOVER.md) | Take over: accounts, current status, deadlines, open work |

## Rules that prevent expensive mistakes

1. **Money is in paise**, as whole numbers. ₹150 is `15000`. Fields end in `_paise`.
2. **The server decides prices and status.** Never calculate a payable amount in an app and trust it.
3. **Database migrations are not automatic.** Merging a migration to `nmpro` does not run it. See [BACKEND.md](BACKEND.md#database-migrations).
4. **Old app versions stay on phones for months.** Don't remove or rename an API field that a released app uses. Add new ones.
5. **Never show invented data**: no fake ratings, prices, discounts or arrival times. A customer app test enforces this.
6. **Local apps use the live API by default.** A booking made while testing is a real booking. See [SETUP.md](SETUP.md#warning-the-default-api-is-the-live-one).
7. **Permissions and privacy answers must match the app.** If you add a permission or collect new data, update the Play
   Console declarations and the privacy policy before release.
