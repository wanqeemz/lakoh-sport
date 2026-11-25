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
