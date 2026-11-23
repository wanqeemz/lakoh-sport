# Billplz sandbox setup

The integration uses Billplz Sandbox only. No live payments are enabled.

1. In your sandbox Billplz dashboard, create a **Collection** (not an Open Collection). Copy its Collection ID, your API Secret Key, and your X Signature Key. Enable X Signature verification.
2. Copy the entries from `lakoh-sport-backend/.env.billplz.example` into the backend `.env` and fill them in locally. Do not put these secrets in this Next.js project's environment variables or commit them.
3. The existing names `BACKEND_PUBLIC_URL` and `FRONTEND_URL` are also supported. Set `BILLPLZ_BACKEND_URL` to a public HTTPS URL that reaches the backend on port 5000. For local development, use your preferred HTTPS tunnel. Billplz must reach this URL; localhost is not sufficient for callbacks. Set `BILLPLZ_FRONTEND_URL` to your frontend URL (normally `http://localhost:3000`). Keep the backend URL stable during a payment test.
4. Restart the backend (`npm run dev` in `lakoh-sport-backend`) and frontend (`npm run dev` here).
5. Sign in, create an order, select **Pay with Billplz Sandbox**, and complete the sandbox payment. You should return to the payment page, which checks order status for about 30 seconds. If the callback arrives later, refresh or check order history.
6. Confirm that the customer order and office payment list both show PAID. Repeat an unsuccessful attempt: the order must remain unpaid and the existing bill should be reused. Repeated callbacks must not create extra payment records or downgrade a paid order.

## Backend endpoints

- `POST /api/orders/:id/payments/billplz`: customer bearer authentication; creates/reuses an unpaid sandbox bill using the database order total in sen.
- `POST /api/payments/billplz/callback`: signed Billplz callback; verifies bill ID, collection and amounts before atomically marking payment and order paid. Repeated notifications are safe; unsuccessful attempts do not downgrade paid records.
- `GET /api/payments/billplz/redirect`: verifies the signed redirect and returns the customer to the frontend. The redirect itself does not mark an order paid.

The demo payment route is no longer mounted. Office manual confirmation is available only for manual bank transfers. Late payments on cancelled orders are recorded as paid without changing the cancellation or shipping status; review these for refunds manually.

The existing Prisma payment-tracking migration already contains `billplzBillId` and `paymentUrl`; this change needs no new schema migration. The backend should already have its existing migrations applied.

## Verification and limits

Run `node scripts/test-billplz.cjs` from the frontend project. These automated checks cover the official Billplz redirect signature example, signature tampering, amount mismatches, duplicate and unsuccessful callbacks, refunds, order ownership, cancelled orders, bill reuse, and redirects. A real sandbox transaction still requires your credentials and a public callback URL. A remote bill created immediately before a database/network failure can be orphaned; review sandbox bills after such failures.

Reference: https://www.billplz.com/api/
