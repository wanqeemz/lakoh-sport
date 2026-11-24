# Lakoh Sport — feature roadmap (requested 24 Nov 2026)

Rule for every item: keep the current Lakoh Sport look (dark theme, lime accent, logo,
typography, navbar, buttons). Add features in the existing style; do not redesign.

Status: **Done** = already in the site · **Partly** = some of it exists · **To do** = not started.

| # | Feature | Status | What exists / what is missing |
|---|---------|--------|-------------------------------|
| 1 | Chat with Admin (floating button, chat box, WhatsApp hand-off, unread badge) | To do | Nothing yet. Needs a messages table, customer + office chat views, unread counts. |
| 2a | Designer: zoom out further | To do | 3D view limits zoom to distance 3–8 (`components/jersey/custom-jersey-3d.tsx`). |
| 2b | 2D mockup saved for customer and admin | Partly | Office job sheet draws the design on a canvas; no saved 2D image on the order yet. |
| 2c | Production-ready print template for admin | Partly | Printable job sheet at `/print/orders/:id`; no print-file (artwork template) export. |
| 2d | Description / special instructions | Done | "Notes" step in the designer, shown to admin and on the job sheet. |
| 2e | Name and number option | Done | "With / without names & numbers" choice. |
| 2f | Upload team logos, sponsor logos, images | Done | Artwork step in the designer. |
| 2g | Adult and children's sizes | To do | Sizes are XS–XXL only (`JERSEY_SIZES` in `lib/custom-jersey.ts`). |
| 2h | Multiple jersey colours | Done | Colours step. |
| 2i | Collar own colour, both cuffs one colour, waist own colour | Done | Trim colour groups. |
| 3 | Bulk order of existing (shop) jerseys with per-player size, name, number, logo, notes | To do | Shop products are ordered by size and quantity only. |
| 4 | Promo codes (field before payment, auto discount, admin management) | Done | Checkout promo field; % or RM off items, min spend, cap, dates, total and per-customer limits; Office › Promo Codes. |
| 5a | Facility status: Available / Fully booked / Closed / Under maintenance | Done | Status for each day and on each pitch card (today); booked vs passed slots. |
| 5b | Block unavailable slots | Done | Taken and past slots cannot be booked (server checks too). |
| 5c | Company holiday / closure dates shown to customers | Done | Office › Facilities › Closures & Holidays; closed days marked in the date strip, "Closed dates" box, site-wide notice bar; server refuses bookings. |
| 6a | Home "Find your match" cards less square, more attractive | Done | Rounded cards with a light photo stage, lime corner, category and sold-out tags, hover lift. |
| 6b | Simplify "Design your kit" section to the essential CTA | Done | Feature boxes turned into a plain list; one "Start customizing" button. |
| 6c | Customer reviews on Home | Done | "What teams say" section: overall rating + up to 6 chosen reviews. |
| 7 | Subtle cursor glow in the theme colours | To do | Must respect reduced-motion and touch devices. |
| 8 | Reviews: customers rate + comment, admin approves, selected ones on Home | Done | Profile › My Review; Office › Reviews (approve, reject, show on Home, delete). |
| 9 | Notifications: bell icon, in-site + email on status change, admin alerts; new custom-jersey status flow | Partly | Email is sent when an order ships. No bell, no in-site notifications, no admin alerts. New flow: Order Received → Payment Confirmed → Design Submitted → Design Under Review → Design Approved → Sent to Production → Production in Progress → Production Completed → Ready for Delivery/Collection → Completed. |
| 10 | Admin order management: full details, status updates, approve design / request revision, download production template | Partly | Order details, files, players, notes and status updates exist; no design approval / revision step; template download depends on #2c. |
| 11a | Profile picture + username in header | Done | |
| 11b | Order history | Done | Profile › My Orders. |
| 11c | Saved designs in profile | To do | |
| 11d | Notifications in profile | To do | Depends on #9. |

## Suggested order

1. Reviews (#8) then Home reviews + Home tweaks (#6) — small, visible.
2. Promo codes (#4).
3. Facility status and closure dates (#5).
4. Notifications + new custom-jersey status flow (#9), then design approval in Office (#10).
5. Children's sizes, zoom, 2D mockup and print template (#2).
6. Bulk shop-jersey orders (#3).
7. Chat with Admin (#1).
8. Saved designs and notifications in profile (#11), cursor glow (#7).
