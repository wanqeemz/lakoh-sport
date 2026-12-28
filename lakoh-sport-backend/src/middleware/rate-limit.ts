// Had bilangan cubaan (rate limit) untuk log masuk dan kata laluan,
// supaya kata laluan tidak boleh diteka berulang kali.
import { type NextFunction, type Request, type Response } from "express";

/**
 * Simple in-memory rate limit (one server process): at most `max` requests per
 * `windowMs` for each key. Used on sign-in and password endpoints to stop
 * passwords being guessed. Keys are the client IP plus, when present, the email
 * in the body, so one person guessing can't lock everyone else out.
 */
// Cipta middleware had cubaan: maksimum `max` permintaan dalam tempoh `windowMs`
// untuk setiap gabungan IP + email.
/**
 * FUNGSI: rateLimit
 * APA: Cipta penjaga had cubaan. Contoh rateLimit({ max: 10, windowMs: 15 minit }) = maksimum 10 percubaan
 *   dalam 15 minit untuk setiap orang.
 * INPUT: name (nama had, supaya had berlainan tidak bercampur), max, windowMs (tempoh dalam milisaat),
 *   message (mesej bila had dicapai).
 * CARA:
 *   - Simpan kiraan dalam Map di memori server, dengan kunci "nama|IP|email".
 *     Gabungan IP + email bermakna seorang yang cuba meneka kata laluan tidak mengunci pengguna lain.
 *   - Bila tempoh tamat, kiraan bermula semula dari 1.
 *   - Melebihi max -> balas 429 "Too Many Requests" bersama header Retry-After (berapa saat perlu tunggu).
 *   - setInterval membuang rekod lama dari semasa ke semasa supaya memori tidak membesar.
 * HAD: kiraan hilang bila server dimulakan semula, dan hanya untuk satu proses server (cukup untuk satu VPS).
 */
export function rateLimit({ name, max, windowMs, message }: { name: string; max: number; windowMs: number; message: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  // Forget old entries now and then so the map can't grow without limit.
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 200) : "";
    const key = `${name}|${req.ip ?? "unknown"}|${email}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ success: false, message });
    }
    return next();
  };
}

// 15 minit dalam milisaat (15 x 60 x 1000).
const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Had untuk log masuk pelanggan.
// loginLimit: log masuk pelanggan, maksimum 10 cubaan setiap 15 minit.
export const loginLimit = rateLimit({
  name: "login",
  max: 10,
  windowMs: FIFTEEN_MINUTES,
  message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
});

// Had untuk log masuk admin.
// adminLoginLimit: log masuk Office, maksimum 10 cubaan setiap 15 minit.
export const adminLoginLimit = rateLimit({
  name: "admin-login",
  max: 10,
  windowMs: FIFTEEN_MINUTES,
  message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
});

// Had untuk daftar akaun, lupa kata laluan dan kod email.
// accountLimit: daftar akaun, lupa kata laluan dan kod email, maksimum 5 setiap 15 minit (lebih ketat kerana setiap satu menghantar email).
export const accountLimit = rateLimit({
  name: "account",
  max: 5,
  windowMs: FIFTEEN_MINUTES,
  message: "Too many requests. Please wait 15 minutes and try again.",
});
