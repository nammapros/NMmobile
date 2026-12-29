# Customer app

[Back to the handbook](README.md)

Folder: `customer/`. Expo SDK 58, React Native 0.88, TypeScript. Android package `com.nammapros.customer`.
The iOS settings exist, but iOS has not been set up or released.

## Where things are

| Path | Contents |
|---|---|
| `App.tsx` | The frame: four tabs, floating cart, all pop-ups, Android back button |
| `src/state/AppContext.tsx` | Shared state: tab, catalogue, location, cart, user, which pop-up is open |
| `src/api.ts` | **Every** call to the backend, saved login, automatic token refresh |
| `src/screens/HomeScreen.tsx`, `ServicesScreen.tsx`, `BookingsScreen.tsx`, `AccountScreen.tsx` | The four tabs |
| `src/screens/ServiceDetailModal.tsx` | One service with its packages |
| `src/screens/CartModal.tsx` | Cart, address, slot, price, booking and payment. The largest and most sensitive file |
| `src/screens/OtpModal.tsx`, `src/services/firebaseAuth.ts` | Phone sign-in |
| `src/screens/LocationModal.tsx`, `src/components/AddressFormModal.tsx` | Location and addresses |
| `src/components/RazorpayCheckout.tsx` | Razorpay in a WebView |
| `src/components/CategoryGrid.tsx`, `src/assets.ts` | Home tiles and bundled images |
| `src/policy.ts` | Cancellation policy text, filled in with the server's current values |
| `src/theme.ts` | Colours, spacing, fonts. The main colour is `#800020` |
| `src/utils/` | Small tested helpers: slots, statuses, search, phone numbers, errors |
| `__tests__/` | Automated tests |

There is no navigation library. `AppContext` holds the active tab and which pop-up is open. All four tabs stay mounted and
are hidden with `display: none`, so a screen does not reload when the customer returns to it.

## Common changes

| I want to change | Where |
|---|---|
| Services, prices, descriptions, photos, banners | **Admin panel**. No app release needed |
| Which areas are served | **Admin panel → Service Areas** |
| Support phone, WhatsApp, email | `app.json` → `extra.support`, the fallbacks in `src/config.ts`, and then search `src/` for the old number |
| Privacy, terms, policy links | `app.json` → `extra.legal` |
| Cancellation hours and fees | Backend settings. The app text follows them |
| Cancellation policy wording | `src/policy.ts` **and** the website's `/cancellation-policy` page |
| FAQ and About text | `src/screens/HelpSupportModal.tsx`, `src/screens/AccountScreen.tsx` |
| Colours | `src/theme.ts` |
| Home tiles | `src/components/CategoryGrid.tsx`. A tile is hidden when its category has no active service |
| A new API call | Add it to `src/api.ts` and its type to `src/types.ts` |

Anything that lives in the app's code reaches customers only through a new Play release.

## Rules for this app

- Show errors with the helpers in `src/utils/errors.ts`, so customers never see technical text.
- `__tests__/noFakeData.test.js` fails if someone adds invented ratings, prices, discounts or arrival times. Fix the code, not the test.
- The backend switcher in Account appears only in development builds.
- Crash reporting (Sentry) is built in but off until `EXPO_PUBLIC_SENTRY_DSN` is set for the build.
- Release builds shrink code and resources. A change that works in development can still fail in release, so test a
  `preview` build when you add a native library.

More detail: [customer/README.md](../customer/README.md) and [customer/AUTH_SETUP.md](../customer/AUTH_SETUP.md).
