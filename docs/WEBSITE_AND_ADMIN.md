# Website and admin panel

[Back to the handbook](README.md)

Both use Next.js 16, React 19, TypeScript and Tailwind CSS 4. Neither connects to the database: they only call the API.
Read `AGENTS.md` in each repository before changing Next.js code.

## Website (`nmfrontend`)

Live at <https://nammapros.com>. Firebase App Hosting builds it from GitHub, using `apphosting.yaml` for its size and settings.
`vercel.json`, `netlify.toml` and `Dockerfile` are alternatives and are not the live route.

| Path | Contents |
|---|---|
| `src/app/` | Pages. The folder name is the web address |
| `src/app/[landing]`, `src/app/areas` | Search pages for services and areas |
| `src/components/slot-first-checkout.tsx`, `checkout-view.tsx` | Checkout |
| `src/features/booking/` | Customer account, bookings, payments, quotations |
| `src/lib/booking-api.ts` | Signed-in calls from the browser |
| `src/lib/catalog.ts`, `src/shared/api-client/` | Catalogue calls made on the server |
| `src/lib/firebase.ts` | Phone sign-in |
| `src/lib/seo-*.ts`, `src/app/sitemap.ts`, `src/app/robots.ts` | Search engine settings |

- Settings starting `NEXT_PUBLIC_` are visible to everyone and are fixed **when the site is built**. Never put a secret in one.
- Some pages are cached, for 5 minutes (service landing pages, FAQs) or an hour (area pages). A change in admin can take that long to appear.
- `next.config.ts` and `src/proxy.ts` redirect old addresses. Don't remove redirects: search engines and shared links use them.

**These pages are used by the apps and Google Play. Don't rename or remove them:**
`/privacy-policy`, `/terms`, `/cancellation-policy`, `/delete-account`, `/account`, `/partner-terms`.

## Admin panel (`nm-admin`)

Live at <https://admin.nammapros.com>, deployed by Vercel from GitHub.

| Path | Contents |
|---|---|
| `src/app/[...slug]/page.tsx` | One route that serves every admin screen |
| `src/components/portal.tsx` | Chooses the screen for each address |
| `src/components/admin/admin-sidebar.tsx` | The menu |
| `src/lib/api.ts` | All API calls and image uploads |
| Other files in `src/components/` | One file for each area, such as `admin-partner-requests.tsx` |

What staff do where:

| Task | Menu |
|---|---|
| Follow bookings, assign or cancel | Bookings, Assignments, Scheduling, Work Orders |
| Approve a new partner | Partner KYC, then Technicians |
| Approve a partner's new area or service | Partner Requests |
| Phone enquiries | Leads, Create Lead |
| Services, prices, photos | Services, Packages |
| Areas served | Service Areas |
| Home page banners, blog, FAQs | Homepage Banners, Carousel, Blog Posts, FAQs |
| Payments and refunds | Payments |
| Account deletion requests | Data Requests. **Complete within 30 days** |
| Staff accounts | Staff and Roles |

Hiding a button in the admin panel is not protection. The permission check must be in the backend.
