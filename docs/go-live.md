# Go-live checklist

What has to change before the store is opened to the public. The backend prints
the settings that are still test or placeholder values each time it starts
("Go-live checklist" in the API log; names only, never the values).

Never commit `.env` files. They hold passwords and secret keys.

## 1. Backend `.env` (lakoh-sport-backend)

| Setting | What to put | Where to get it |
|---|---|---|
| `NODE_ENV` | `production` | — |
| `DATABASE_URL` | The live MySQL database | Your hosting |
| `JWT_SECRET` | A new long random secret (32+ characters). Changing it signs everyone out once. | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `FRONTEND_URL` | The live store address, e.g. `https://lakohsport.com` | Your domain |
| `BACKEND_PUBLIC_URL` | The live API address, e.g. `https://api.lakohsport.com` | Your domain |
| `STRIPE_SECRET_KEY` | The **live** key (`sk_live_…`), not the test key | Stripe Dashboard › Developers › API keys (switch off Test mode) |
| `STRIPE_WEBHOOK_SECRET` | The live webhook's signing secret (`whsec_…`) | Stripe Dashboard › Developers › Webhooks › Add endpoint: `https://<api>/api/payments/stripe/webhook`, events `checkout.session.completed` and `checkout.session.async_payment_succeeded` |
| `STRIPE_PAYMENT_METHODS` | Payment methods turned on in your live Stripe account, e.g. `card,grabpay` | Stripe Dashboard › Settings › Payment methods |
| `VAPID_SUBJECT` | The shop's real contact, e.g. `mailto:hello@lakohsport.com` | — |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Keep the current pair (changing it turns phone notifications off on every device) | `.env.push.example` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | The shop's email account | Your email provider (Gmail: an App Password) |
| `GOOGLE_CLIENT_ID` | Optional: shows "Continue with Google" | Google Cloud Console › APIs & Services › Credentials › OAuth client (Web). Add the live store address to *Authorized JavaScript origins*. See `.env.auth.example`. |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | Optional: shows "Continue with Facebook" | Meta for Developers › App › Settings › Basic. Switch the app to Live. See `.env.auth.example`. |

## 2. Frontend environment (lakoh-sport-frontend)

| Setting | What to put |
|---|---|
| `NEXT_PUBLIC_API_URL` | The live API address, e.g. `https://api.lakohsport.com` |
| `NEXT_PUBLIC_SITE_URL` | The live store address, e.g. `https://lakohsport.com` (used for share previews, `sitemap.xml` and `robots.txt`) |

These are read when the site is **built**, so set them before `npm run build`.

## 3. Database

On the live server, from the backend folder:

```bash
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

`migrate deploy` only applies migrations that haven't run yet. It never resets data.

## 4. Build and start

```bash
# backend
npm run build && npm start      # or your process manager (pm2, systemd…)

# frontend
npm run build && npm start
```

The site must be served over **HTTPS**: the installable app, phone
notifications, Google sign-in and Stripe all need it.

## 5. After going live

- Office › Settings: company details for invoices and reports (name, registration number, address, phone, email).
- Place one small real order and refund it in Stripe, to check payment → invoice → email.
- Turn on phone notifications on the office phone (Profile › Notifications in the office).
- Submit `https://<store>/sitemap.xml` in Google Search Console.

## Things that run on their own

The backend runs these every 5 minutes while it is up (`src/services/scheduler.ts`):

- **Match reminders**: about 1 hour before a paid booking starts (bell, phone, email).
- **Order received**: shipped orders the customer hasn't confirmed are marked received after 7 days.
- **Low stock**: the office is told once when a size drops to 5 or fewer.
- **Back in stock**: customers who tapped "Notify me" hear once the size can be bought again.
