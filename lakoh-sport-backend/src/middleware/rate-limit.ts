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

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Had untuk log masuk pelanggan.
export const loginLimit = rateLimit({
  name: "login",
  max: 10,
  windowMs: FIFTEEN_MINUTES,
  message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
});

// Had untuk log masuk admin.
export const adminLoginLimit = rateLimit({
  name: "admin-login",
  max: 10,
  windowMs: FIFTEEN_MINUTES,
  message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
});

// Had untuk daftar akaun, lupa kata laluan dan kod email.
export const accountLimit = rateLimit({
  name: "account",
  max: 5,
  windowMs: FIFTEEN_MINUTES,
  message: "Too many requests. Please wait 15 minutes and try again.",
});
