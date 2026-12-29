# How the system works

[Back to the handbook](README.md)

The server code named here is in `nmpro/services/api/domains/`.

## Sign-in

| Who | How | Result |
|---|---|---|
| Customer app | Firebase sends the SMS and checks the code. The app sends the Firebase ID token to `POST /auth/firebase/` | Access token (1 hour) and refresh token (15 days, renewed on use) |
| Partner app | Same, but `POST /auth/firebase/partner/`, which also applies the partner rules | Access token (15 days) and refresh token (30 days) |
| Website | Firebase in the browser, then the API | Session cookie |
| Staff | Phone and password, `POST /auth/password/login/` | Session cookie |

- These lifetimes are the code defaults. Production can override them with settings.
- Apps send `Authorization: Bearer <access token>`. They keep tokens in the phone's secure storage and refresh them automatically.
- Browser requests need a CSRF token from `GET /auth/csrf/`. The customer app also needs it for `/auth/firebase/`. The
  partner app instead identifies itself with the header `X-NMPRO-Client: partner-app`.
- On Android, Firebase only sends a code when the app's **signing certificate is registered**. This is the most common
  cause of broken sign-in. See [TROUBLESHOOTING.md](TROUBLESHOOTING.md#sign-in-code-does-not-arrive).

## Booking, step by step

| Step | API call | What the server does |
|---|---|---|
| 1. Load the catalogue | `GET /catalog/` | Active categories, services, packages, prices, banners |
| 2. Choose an address | `/customers/addresses/` | Saves the address and optional map pin |
| 3. Check the area | `POST /serviceability/check/` | Matches the address to a service **zone** with coverage |
| 4. See times | `GET /availability/slots/` | Bookable slots. The app offers the first 3 days that have any |
| 5. Hold a slot | `POST /checkout/holds/` | Reserves it for 5 minutes by default |
| 6. Get the price | `POST /checkout/quote/` | Total, advance due now, and payment policy |
| 7. Confirm | `POST /bookings/` with an `Idempotency-Key` header | Rechecks slot and price, then creates the booking |
| 8. Pay, if needed | `payment-order/`, Razorpay, `payment-verify/` | See below |

**Always send the same `Idempotency-Key` when retrying one booking.** That is what stops a double tap or bad network
creating two bookings. If a price changed after the quote, the server refuses with 409 and the customer reviews a new quote.

## Booking statuses

Defined in `bookings/states.py`. Any other change is refused with a 409.

```text
DRAFT ─► AWAITING_PAYMENT ─► CONFIRMED ─► TECHNICIAN_ASSIGNED ─► TECHNICIAN_EN_ROUTE
     └─► CONFIRMED_UNPAID ──────┘                                        │
         (pay at visit)                                       TECHNICIAN_ARRIVED
                                                                         │
                              CLOSED ◄─ COMPLETED ◄─ IN_PROGRESS ◄───────┘

Other endings: CANCELLED, EXPIRED (unpaid too long). PAYMENT_FAILED can be retried.
```

The diagram shows the usual route. Some steps can be skipped, for example `TECHNICIAN_ASSIGNED` straight to `IN_PROGRESS`.
If you add a status, also update `customer/src/utils/bookingStatus.ts`, the website, the admin panel and the
`OPEN_BOOKING_STATUSES` lists in the backend.

## Payments

The quote's `payment_policy` decides what happens:

| Policy | Meaning |
|---|---|
| `PREPAID` | Pay everything online before the booking is confirmed |
| `ADVANCE` | Pay part online now and the rest at the visit |
| `PAY_AT_VISIT` | Confirmed immediately, paid at the visit |

1. The app asks for `POST /bookings/{id}/payment-order/`. The **server** creates the Razorpay order and sets the amount.
2. Razorpay Checkout opens (in a WebView in the app).
3. The app sends Razorpay's signed result to `payment-verify/`. The server checks the signature.
4. Razorpay also calls `POST /payments/webhooks/razorpay/`. This settles the payment even if the customer closed the app.

Never treat a payment as successful because the app says so. Only the server's booking status counts. Refunds are requested
and approved by staff, then sent through Razorpay. Automatic partner payouts are **not implemented**, and the code refuses to turn them on.

## Cancellation and rescheduling

Rules are in `bookings/cancellation_policy.py`, and the current values are at `GET /policies/cancellation/`.

- As of 29 December 2026: free up to 8 hours before, one free reschedule, every fee ₹0, refunds started within 7 business days.
- Each booking stores the terms shown when it was made. A later policy change never affects an older booking.
- A customer reschedule endpoint exists (`POST /bookings/{id}/reschedule/`), but the customer app has no button for it and
  asks people to contact support.

## How a job reaches a partner

Code: `technicians/broadcast.py`. When a booking is confirmed, the server offers it at the same time to every partner who is:

- verified, active and **online**;
- working in the booking's zone, with a verified skill for that service;
- inside a paid membership period;
- free at that time, with 30 minutes for travel;
- able to pay the lead charge, when the wallet is on.

The first to accept gets the job and the other offers are withdrawn. Partners who already have a job that day receive the
offer about 4 minutes later, or immediately if nobody else is eligible. Offers close 10 minutes before the visit, and staff
can assign someone from the admin panel.

**No partner received a job?** Check that list in order. One missing item is almost always the reason.

## Partner onboarding

```text
Register and upload documents ─► Staff verify ─► Partner pays joining fee ─► Staff switch on app login ─► Can take jobs
```

The app chooses its screen from the account state on the server, so moving someone forward is done in the admin panel.

## Doing the job

Internal job statuses: `ASSIGNED → EN_ROUTE → ARRIVED → INSPECTING → (AWAITING_QUOTATION_APPROVAL) → IN_PROGRESS → SERVICE_COMPLETED`.
The partner app uses a shorter route: **Start job** with the customer's start code, then **Job completed**. For
inspection-based services the partner sends a quotation that the customer approves.

## Notifications

| Channel | Used for | Code |
|---|---|---|
| Expo push | Job alerts to the partner app | `notifications/expo_push.py` |
| Web push | Job alerts in a browser | `notifications/webpush.py` |
| WhatsApp and SMS (MSG91), email (SMTP) | Customer and staff messages, when configured | `notifications/providers/` |

The **customer app has no push notifications**. The bell in its header only shows a fixed message.

## Personal data

- Account deletion: the apps call `POST /account/data-requests/`. Staff complete it from **Data Requests** in the admin
  panel within 30 days. Booking, payment and invoice records are kept without the personal details, as the law requires.
- Partner identity documents are private files and are removed after a retention period (`users/data_rights.py`).
- Location is read once, in the foreground, when the person taps for it. There is no background tracking.
