# Football facility booking

## Start using the module

1. Sign in as an ADMIN and open **Office → Facilities**.
2. Add your real football pitch, location, description, hourly MYR rate and daily opening hours. Publish it when ready. The catalogue is intentionally empty by default.
3. Customers open **Facilities**, choose a date, duration and available start time, then reserve. They open **My Bookings** to complete Billplz Sandbox payment within 15 minutes.
4. **Office → Facility Bookings** lists reservations, customer contact details and payment status. Filter by status, cancel unpaid reservations, and mark finished paid sessions completed.

## Booking rules

- One booking per pitch per slot, enforced by a unique database constraint and a transaction locking the facility row.
- Whole-hour slots, 1–4 consecutive hours, within the next 90 days. Opening hours apply every day in Asia/Kuala_Lumpur. Midnight closing is supported; overnight opening intervals and variable weekday schedules are not included.
- A reservation starts PENDING with a 15-minute hold. A verified payment callback or authenticated direct verification with Billplz confirms it. Unpaid holds become unavailable for payment when expired; availability ignores expired holds immediately, and the next reservation reclaims expired slots atomically. No background scheduler is needed for availability.
- Prices, names and locations are snapshotted at reservation time. Editing or unpublishing a facility does not change existing bookings.
- Customers can cancel upcoming unpaid reservations. Cancellation releases reserved slots transactionally.
- Paid booking cancellations require staff assistance. After processing the refund in Billplz, staff can select **Record Refund**, confirm the external refund, and release the booking. This action records the refund only; it does not issue money or invoke a refund API.
- A payment received after cancellation/expiry is recorded PAID without confirming/reclaiming a released slot. Both customer and office views display a payment-review notice; staff arrange a refund and record it. Duplicate/failed callbacks never downgrade a paid/refunded booking.

## Billplz configuration

Uses the backend's existing sandbox API key, collection ID and X Signature Key. Set a real public HTTPS `BACKEND_PUBLIC_URL` (or `BILLPLZ_BACKEND_URL`) and `FRONTEND_URL` (or `BILLPLZ_FRONTEND_URL`), then restart the backend. Localhost alone cannot receive Billplz callbacks. For local sandbox testing, direct verification on return or Check Payment can reconcile the payment without a tunnel; keep the backend in development mode. Public callbacks remain necessary for reliable automatic updates when the customer does not return.

- POST `/api/facility-bookings/:id/payments/billplz` creates/reuses the signed-in customer's bill using the stored total.
- POST `/api/facility-payments/billplz/callback` verifies the signature, collection, bill and amounts before changing the booking.
- GET `/api/facility-payments/billplz/redirect` verifies the redirect signature and returns to `/bookings`. The return page verifies the specific booking directly with Billplz once, just like the jersey payment flow. Customers can also select Check Payment for an existing unpaid bill, including an expired reservation. Only the stored bill ID, collection and exact amount are trusted. Booking history refreshes the local database every 10 seconds; it does not poll Billplz.

Official API reference: https://www.billplz.com/api/

Facility payments are recorded on bookings, separately from merchandise order payments and order revenue reports. This module enables sandbox only.

## Database and validation

Additive migration: `20261113080000_add_football_facility_bookings`. Creates `facilities`, `facility_bookings`, and `facility_booking_slots`; existing commerce data is unchanged. Prisma client must be regenerated when setting up another environment:

```sh
# Run in lakoh-sport-backend
node node_modules/prisma/build/index.js migrate deploy --config prisma7.config.ts
node node_modules/prisma/build/index.js generate --config prisma7.config.ts
```

Run from this frontend repository:

```sh
node scripts/test-facility-booking.cjs
# Uses the running localhost:5000 API and local dev DB; creates then removes its own fixtures.
node scripts/test-facility-integration.cjs
```

Tests cover date/time boundaries, validation, trusted pricing, overlap rejection, ownership, cancellation, hold expiry, bill reuse, callback signatures and amounts, duplicate notifications, late payments and refund recording. Live tests verify simultaneous reservations and database-backed slot release. Completing a real sandbox bank transaction still requires the public callback URL and sandbox credentials.
