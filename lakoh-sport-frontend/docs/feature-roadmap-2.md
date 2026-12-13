# Lakoh Sport — second request (25 Nov 2026)

Same rule as before: keep the current Lakoh Sport look; add features in the existing style.

Status: **Done** · **In progress** · **To do** · **Needs setup** (code done, needs keys from the owner).

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 2 | Custom jersey Size Guide: chest, length, sleeve, shoulder; how to choose; responsive | Done | Customize › 6 Players › Size guide: chest, length, shoulder, sleeve (A–D diagram), cm/inch, Kids/Adult, picked sizes marked, Find my size (body chest → size). `JERSEY_SIZE_CHART` in lib/custom-jersey.ts also drives production grading. |
| 3 | Shop Size Chart (Shopee style) for Jersey and Pants, not accessories; visible before add to cart | Done | "Size chart" on jersey and pants product pages (and Team order): table, how to measure, cm/inch, chosen size marked. Office › Settings › Shop size charts edits the values (table `size_charts`). |
| 4 | Chat: history, previous conversations, image/file attachments, clearer UI; logged-in only | Done | Several conversations per customer (topics, open / closed history), photos and files up to 10 MB (content-checked, EXIF removed, documents download), day separators, end chat. Office › Messages: Open / Closed / All, close / reopen, the customer's other conversations, attachments. Guests see Log in / Sign up. The reference image was not attached to the request. |
| 5 | Guests can't chat, add to cart, buy, book or use customer-only features; show Login / Sign up prompt | Done | `requireLogin()` + Log in / Sign up prompt: add to cart, buy now, team order (save, logo upload), pitch booking; chat for guests shows Log in / Sign up; checkout, designer and profile already needed sign-in. |
| 6 | Sign in: email + password, Google, Facebook, email OTP verification | Done · Google/Facebook need setup | Sign up asks for a 6-digit email code before the account is made; optional two-step sign-in (email code after the password) in Profile › Password & Security, which also lets Google/Facebook accounts set a password. "Continue with Google / Facebook" buttons appear once the backend has GOOGLE_CLIENT_ID and FACEBOOK_APP_ID + FACEBOOK_APP_SECRET (see lakoh-sport-backend/.env.auth.example); the server checks each token with Google / Facebook and links accounts by verified email. |

## Third request (25 Nov 2026): review media, product videos, Stripe

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 7 | Review page: customers attach photos and videos | Done | Profile › My Review: up to 6 files (2 videos), uploaded as they are chosen. Photos are re-saved without EXIF/GPS; videos (MP4/MOV/WebM, 50 MB) are checked by file signature. Shown as thumbnails with a viewer on the Home page and in Office › Reviews. Stored in `reviews.media`, files in `uploads/reviews/c<customerId>-…`; removed files are deleted. |
| 8 | Shop: several photos and videos per product, only the main photo before opening | Done | Office › Products: up to 10 items, 2 of them videos; the first must be a photo (the main picture used by the shop list, cart and orders). The product page gallery plays videos (pausing when you swipe away). |
| 9 | Payment with Stripe: card and QR | Done · needs Stripe keys | Stripe Checkout for shop / custom orders and pitch bookings: card + GrabPay (QR on desktop) by default, `STRIPE_PAYMENT_METHODS` adds Alipay / FPX. Paid status only comes from Stripe (signed webhook or a server-side check when the customer returns). Billplz removed; old Billplz records stay for history. Setup: see `docs/stripe-payments.md` and `lakoh-sport-backend/.env.stripe.example`. Stripe has no DuitNow QR in Malaysia. |

## Fourth request (25 Nov 2026): invoices and one order flow

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 10 | Invoice after payment (order, customer, payment, company details); office saves it, customer downloads it | Done | Issued automatically when an order is paid (`invoices` table, numbered INV-YYYY-00001) with the company details copied in. PDF from the backend (pdfkit): office › Order › *Invoice*, customer › Order › *Download invoice*. Company details: Office › Settings › *Company details (invoices)*. |
| 11 | Admin Orders: Shipping & Tracking combined with Order Status, synced | Done | One *Order Process & Tracking* card at the top of the office order page: `PATCH /api/admin/orders/:id/progress` changes order status and shipping status together and records history; paying moves Pending → Confirmed automatically. |
| 12 | Flow Pending → Confirmed → Processing → Ready to Ship → Shipped → Delivered | Done | Same 6 steps for customers and office (`lib/order-progress.ts`, backend `utils/order-progress.ts`). Delivered = Completed. Can't go back before Processing; Shipped needs courier + tracking; custom jerseys pack after production. |
| 13 | Tracking status in the Order Process; shipping locked while Pending / Confirmed | Done | Courier, tracking number (copy), *Track parcel* link inside the process card; locked with a note while Pending / Confirmed, open from Processing. |
| 14 | Process / tracking at the top | Done | First card on both the customer and office order pages; custom jerseys keep their *Design & Production* steps below it. |

## Fifth request (25 Nov 2026): product colors

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 15 | A product in several colors; the office types each color's name | Done | Office › product form › *Comes in several colors*: name (typed by the office, e.g. "Navy", "Merah Hitam"), swatch, own photos/videos (up to 6, optional) and order. *Stock per color* table under Sizes & Stock. Stored in `products.colors` (JSON); `product_variants.color` ("" = no colors, unique per product + color + size); `order_items.color` keeps the name bought. |
| 16 | Customers pick a color, then a size | Done | Product page *Color* buttons (sold-out colors crossed out); the gallery shows that color's photos; sizes and stock follow the color. Team orders use one color for the team. Shop cards show the color dots. Cart, checkout, orders, office, print sheet and invoice show "Color · Size"; stock is taken and returned per color and size. |

## Sixth request (26 Nov 2026): match countdown and teams

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 17 | Remaining time and date for a booked game; optional teams; upcoming matches on the home page | Done | `facility_bookings.homeTeam/awayTeam/showOnHome`. Booking form *Match (optional)* (team names only); *Add/Edit match* in My Bookings (`PATCH /api/facility-bookings/:id/match`). Countdown (days/hrs/min/sec, Live now, Full time) on the booking, My Bookings and the home page. Home *Upcoming matches* (`GET /api/facilities/matches`): every paid, confirmed booking ("Game on" when no team names), no customer details; `showOnHome` defaults to true and is only the office switch *Hide from home page*. |
| 18 | Team order artwork (logo, sponsors, sleeves, other), all optional; team orders go through production like 3D designs | Done | Team order builder *Artwork*: Team logo, Sponsor (front/back), Left/Right sleeve, up to 3 Other with a note (`order_items.teamArtwork`; logo also in `teamLogoUrl`; old carts with `logoUploadId` still work). Team orders now count as made to order (`productionItemsWhere`): Design & production card, stage moves, "finish production before shipping", customer progress; print job sheet has a Team order page (artwork + players). |

## Seventh request (26 Nov 2026): customer design gallery and saved designs in the designer

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 19 | Show customers' 3D designs on the home page | Done | Shown in 2D: the 3D snapshot (front + back) saved with each design, so the home page does not load the 3D engine. Customer opts in per design in My Designs (*Share on Home page*); office approves in *Customer Designs* (`/office/designs`, `GET/PATCH /api/admin/jersey-designs`). `jersey_designs.galleryStatus` (PRIVATE/PENDING/APPROVED/REJECTED) + `galleryAt`; changing an approved design sends it back to PENDING. Home *Designed by you.* (`GET /api/jersey-designs/gallery`, newest 12, first name only, tap to enlarge). |
| 20 | See other saved designs from the designer | Done | *My saved designs* button (hero and under Save) opens a side panel with every saved design (preview, style, jerseys, date, *Open now*, *On Home page*); open one, start a new design or go to My Designs. Warns first when changes to the open design are not saved. |

## Eighth request (26 Nov 2026): installable app (PWA)

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 21 | Lakoh Sport as a PWA | Done | `app/manifest.ts` (name, navy theme, icons in `public/icons/` incl. maskable, shortcuts: Shop, Design a jersey, Book a pitch, My orders). Service worker `public/sw.js`, registered from <head> in production builds only (`SW_REGISTER_SCRIPT` in `lib/pwa.ts`; dev removes it): pages network first with a saved copy for offline, `/_next/static` cache first, images/models stale-while-revalidate; never caches the API, office, admin, print or payment pages. No connection on a page not saved → `/offline?from=…` ("Try again" goes back). "Install the app" in the footer (browser install window, or Share › Add to Home Screen steps on iPhone/iPad); "You're offline" notice. `next.config.ts` headers: `sw.js` never cached. Install works only on HTTPS (or localhost). Bump `VERSION` in `sw.js` after changing it. The offline page and Home are saved on install (never trimmed). On iPhone the home screen app has its own storage, separate from Safari: it must be opened online once. Tested on an iPhone through a Cloudflare quick tunnel (26 Nov 2026). |
| 22 | Phone notifications (web push) | Done | Every bell notification (customer and office) also goes to the person's devices that turned it on: orders, custom jerseys, bookings, reviews, designs, chat. Backend: `push_subscriptions` table, `src/services/web-push.ts` (VAPID keys in `.env`, see `.env.push.example`; only real push services accepted; 404/410 devices removed; up to 10 devices each), routes `/api/push/*` and `/api/admin/push/*`. Frontend: `lib/push.ts`, `components/pwa/push-toggle.tsx` in Profile › Notifications, Office › Settings and the bell; `public/sw.js` shows the notification (icon + `icons/badge-96.png`) and opens its page when tapped. Log out (or another customer signing in) turns it off on that device. iPhone: iOS 16.4+, from the Home Screen app only. Set `VAPID_SUBJECT` to the business contact before going live. |

### Later (agreed 26 Nov 2026)
- **Match reminders by push**, e.g. "Your match at Lakoh Arena starts in 1 hour": needs a scheduler in the backend (a timer that checks upcoming paid bookings every few minutes and sends each reminder once, using `notifyCustomer` with a dedupe key so it is never sent twice).

## Ninth request (26 Nov 2026): store polish, delivery by the customer, product reviews, motion

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 23 | Office stock boxes: typing replaces the 0 | Done | Stock inputs select their number on focus; the colour × size table shows empty (placeholder 0) instead of 0. |
| 24 | The customer confirms delivery, then reviews the products | Done | `POST /api/orders/:id/received` (Shipped → Delivered/Completed); the office can no longer mark Delivered (progress card shows "Waiting for the customer"). Shipped notice/email say to tap "Order received". `product_reviews` table (one per product per order; stars, comment, photos/videos via `/api/product-reviews/media`), shown at once on the product page ("Verified purchase", average + breakdown; rating by the price); Office › Reviews › Product reviews to hide/delete. Customer order page: "Has your parcel arrived?" card, then "Rate your items". |
| 25 | Product page: description under the photos | Done | `ProductDetails` (description folded with "Read more" + specs) under the gallery on wide screens, after the buy box on phones. |
| 26 | Artwork: print safe zone + its button | Done | Red edge band (2 cm, less on narrow parts) and a yellow safe line in the editor only; "Print safe zone" toggle next to the grid; warning when the selected item crosses it (not for full designs). |
| 27 | Logos centred left–right, height up to the customer | Done | Dragging near a part's centre line snaps onto it (guide line; hold Alt to place freely); "Centre left–right" keeps the height. |
| 28 | GSAP, Motion and Lenis | Done | `components/motion/`: Lenis smooth scroll on store pages (not the office; native in the 3D view, nested scroll areas and modal dialogs; off for "reduce motion"), synced with GSAP ScrollTrigger; `Reveal` fades Home/product sections in on scroll; Motion for the hero lines and the countdown digits. |
| 29 | 3D view: reset icon instead of a full-screen-looking one | Done | "Reset view (whole jersey)" with a ↺ icon. |

## Tenth request (27 Nov 2026)

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 30 | GSAP, Motion and Lenis on every page | Done | `SmoothScroll` moved to the root layout: store, sign-in pages and the office (not `/print`). `components/motion/auto-reveal.ts`: cards (`[data-slot=card]`, `.bg-card.border`, `[data-reveal]`) and card-less sections fade up when they scroll into view, and fade in on screen after a page change or when lists load; the first paint is left alone. Opt out with `data-reveal-skip`; `<Reveal>` parts are left to themselves. Dialogs, menus and select lists hold the page still. Off for "reduce motion". |
| 31 | "Save my design" easier to notice in the 3D designer | Done | Save button in the designer header and on the 3D view, a stronger button in the order card with a status line ("Not saved yet" / "Saved as …"), a labelled Save button in the phone bar, and an amber pulsing dot on them while there are unsaved changes. |

## Eleventh request (27 Nov 2026): "buat semuanya" + dashboard reports

| # | Feature | Status | Notes |
|---|---------|--------|-------|
| 32 | Hydration warning | Done | auto-reveal waited for nothing: it marked server HTML before React hydrated it (e.g. profile). Now it keeps its own list (no DOM attribute) and only touches elements React has taken over. |
| 33 | Scheduler | Done | Backend `src/services/scheduler.ts`, every 5 minutes: match reminders (~1 h before a paid booking; bell, phone, email), auto "order received" 7 days after shipping (`src/services/order-received.ts`, shared with the customer's button), low-stock alerts to the office (once per drop, `product_variants.lowStockNotifiedAt`), back-in-stock alerts. |
| 34 | Go-live preparation | Done (keys are the owner's to add) | `docs/go-live.md` checklist; the API prints the settings still on test/placeholder values at start-up (`src/utils/go-live-check.ts`, names only); frontend `.env.example` with `NEXT_PUBLIC_SITE_URL`. |
| 35 | SEO | Done | Product pages: title, description, canonical, Open Graph / Twitter image; `metadataBase` from `NEXT_PUBLIC_SITE_URL`; `app/sitemap.ts` (main pages + products, hourly) and `app/robots.ts` (private pages kept out). |
| 36 | Wishlist | Done | `wishlist_items`; `/api/wishlist`; heart on product page and shop cards (one shared list, `components/products/wishlist-button.tsx`); Profile › Wishlist. |
| 37 | Notify me when back in stock | Done | `stock_alerts`; `/api/stock-alerts`; "Sold out in your size?" chips under the size picker; sent once by the scheduler. |
| 38 | Low-stock alert for the office | Done | Bell + phone notification (Admin and Sales admin) when a size drops to 5 or fewer; dashboard "Inventory watch" (#inventory). |
| 39 | Sales reports on the dashboard | Done | Monthly / Yearly switch with month and year pickers; total, shop, bookings, new customers with change vs the previous period; stacked bars by day / month (tooltip, table view); best sellers; payment methods. `GET /api/admin/reports` (admins only). |
| 40 | PDF report | Done | "Download PDF": `GET /api/admin/reports/pdf` (pdfkit): company header, 8 headline figures with change, sales chart, best sellers, payment methods, orders by status, notes. |
| 41 | Share a design with the team | Done | `jersey_designs.shareToken`; Profile › My Designs › link button: copy / WhatsApp / turn off; view-only page `/designs/shared/<token>` (no player names; sizes summary; share preview image). |
