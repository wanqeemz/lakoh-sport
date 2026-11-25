# Stripe payments

Customers pay for shop / custom jersey orders and pitch bookings on Stripe's
own checkout page (Stripe Checkout). Lakoh Sport never sees card details.

## How it works

1. **Pay now** (order payment page, or *Pay now* on a held pitch booking) asks the
   backend for a Checkout Session. One open session is kept per order / booking and
   reused; an expired one is replaced.
2. The customer pays at `checkout.stripe.com` by **card** or by **scanning a QR code**
   (GrabPay, Alipay — whichever is switched on).
3. The payment is recorded only from Stripe itself:
   - the **webhook** `POST /api/payments/stripe/webhook` (signature checked), or
   - when the customer comes back (`?returned=1&session_id=…`) the backend fetches the
     session with the secret key.
   Amount, currency (MYR) and the order / booking id must all match.
4. Cancelled orders, edited orders (new total) and expired pitch holds close their
   open Stripe session, so an old link can no longer be paid.

Office › Payment shows each payment as *Stripe · Card / GrabPay*. Refunds are made in
the Stripe Dashboard (then *Record Refund* for bookings).

## Setup

See `lakoh-sport-backend/.env.stripe.example`:

| Variable | |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_…` for testing, `sk_live_…` when live |
| `STRIPE_PAYMENT_METHODS` | default `card,grabpay` (also `alipay`, `fpx`); switch each on in Dashboard › Settings › Payment methods |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` from Developers › Webhooks (needs a public HTTPS backend) |
| `FRONTEND_URL` | where customers return |

Office › Settings › *Stripe payments* shows whether the keys are set and which mode
(Test / Live) is on.

### Testing

With a test key, use card `4242 4242 4242 4242`, any future date, any CVC. GrabPay /
Alipay test pages let you choose *Authorize* or *Fail*.
Locally, without a webhook, payments are confirmed when the customer returns from
Stripe. To also test the webhook locally: `stripe listen --forward-to
localhost:5000/api/payments/stripe/webhook` (Stripe CLI) and put the printed
`whsec_…` in `STRIPE_WEBHOOK_SECRET`.

### Malaysia QR note

Stripe in Malaysia supports cards, FPX, GrabPay and Alipay; it does **not** offer
DuitNow QR. "QR payment" here means GrabPay / Alipay, whose desktop checkout shows a
QR code to scan with the app.
