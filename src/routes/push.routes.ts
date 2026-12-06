// ROUTE WEB PUSH: daftar/batal peranti untuk menerima notifikasi di telefon.
import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { rateLimit } from "../middleware/rate-limit";
import { isPushServiceUrl, MAX_DEVICES, pushPublicKey, sendPush, type PushOwner } from "../services/web-push";

/**
 * Phone notifications (web push) for the PWA.
 *   GET  /api/push/public-key                    key the browser needs to subscribe (503 when push is off)
 *   POST /api/push/subscribe       { subscription }   customer turns notifications on for this device
 *   POST /api/push/unsubscribe     { endpoint }        … or off (also on log out)
 *   POST /api/admin/push/subscribe / unsubscribe       the same for office users
 * A device belongs to one person at a time: subscribing again moves it to whoever is signed in.
 */
export const pushRouter = Router();
export const adminPushRouter = Router();

const subscriptionSchema = z
  .object({
    endpoint: z.string().max(600).refine(isPushServiceUrl, "Unsupported push service"),
    keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  })
  .passthrough();
const subscribeSchema = z.object({ subscription: subscriptionSchema }).strict();
const unsubscribeSchema = z.object({ endpoint: z.string().max(600) }).strict();

const limiter = rateLimit({
  name: "push-subscribe",
  max: 30,
  windowMs: 15 * 60 * 1000,
  message: "Too many notification changes. Please try again later.",
});

// GET: kunci awam VAPID untuk browser.
pushRouter.get("/public-key", (_req, res) => {
  const publicKey = pushPublicKey();
  if (!publicKey) return res.status(503).json({ success: false, message: "Phone notifications are not set up yet." });
  return res.json({ success: true, publicKey });
});

// Simpan langganan push satu peranti.
async function subscribe(owner: PushOwner, body: unknown, userAgent: string | undefined, res: Response) {
  if (!pushPublicKey()) return res.status(503).json({ success: false, message: "Phone notifications are not set up yet." });
  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "This browser's notification details are not valid." });
  const { endpoint, keys } = parsed.data.subscription;
  const person = "customerId" in owner ? { customerId: owner.customerId, adminId: null } : { customerId: null, adminId: owner.adminId };

  try {
    const existing = await prisma.pushSubscription.findUnique({ where: { endpoint }, select: { customerId: true, adminId: true } });
    const isNew = !existing || existing.customerId !== person.customerId || existing.adminId !== person.adminId;
    await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent: userAgent?.slice(0, 255) ?? null, ...person },
      update: { p256dh: keys.p256dh, auth: keys.auth, userAgent: userAgent?.slice(0, 255) ?? null, ...person },
    });

    // Keep the newest devices only.
    const devices = await prisma.pushSubscription.findMany({ where: owner, orderBy: { createdAt: "desc" }, select: { id: true } });
    if (devices.length > MAX_DEVICES) {
      await prisma.pushSubscription.deleteMany({ where: { id: { in: devices.slice(MAX_DEVICES).map((device) => device.id) } } });
    }

    // A first notification, so the person sees it works on this device.
    if (isNew) {
      void sendPush(
        owner,
        {
          title: "Notifications are on",
          body: "You'll get Lakoh Sport updates on this device.",
          link: "customerId" in owner ? "/profile/notifications" : "/office/dashboard",
          tag: "push-on",
        },
        { endpoint }
      );
    }
    return res.json({ success: true, message: "Notifications are on for this device" });
  } catch (error) {
    console.error("Push subscribe failed:", error);
    return res.status(500).json({ success: false, message: "Unable to turn on notifications" });
  }
}

// Buang langganan push satu peranti.
async function unsubscribe(owner: PushOwner, body: unknown, res: Response) {
  const parsed = unsubscribeSchema.safeParse(body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid device" });
  try {
    await prisma.pushSubscription.deleteMany({ where: { ...owner, endpoint: parsed.data.endpoint } });
    return res.json({ success: true, message: "Notifications are off for this device" });
  } catch (error) {
    console.error("Push unsubscribe failed:", error);
    return res.status(500).json({ success: false, message: "Unable to turn off notifications" });
  }
}

pushRouter.post("/subscribe", authenticate, limiter, (req: AuthRequest, res) =>
  subscribe({ customerId: req.customerId! }, req.body, req.get("user-agent"), res)
);
pushRouter.post("/unsubscribe", authenticate, (req: AuthRequest, res) => unsubscribe({ customerId: req.customerId! }, req.body, res));

adminPushRouter.use(authenticateAdmin);
adminPushRouter.post("/subscribe", limiter, (req: AdminAuthRequest, res) =>
  subscribe({ adminId: req.adminId! }, req.body, req.get("user-agent"), res)
);
adminPushRouter.post("/unsubscribe", (req: AdminAuthRequest, res) => unsubscribe({ adminId: req.adminId! }, req.body, res));
