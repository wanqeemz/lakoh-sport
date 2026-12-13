// ROUTE NOTIFIKASI (loceng): senarai dan tanda 'sudah dibaca' untuk pelanggan dan admin.
import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";

/**
 * The notification bell.
 *   Customers:    GET  /api/notifications            POST /api/notifications/read
 *   Office users: GET  /api/admin/notifications      POST /api/admin/notifications/read
 * GET ?limit=1..50 (default 20) returns the latest notifications and the unread count.
 * POST { ids?: number[] } marks those (or, without ids, all) as read.
 */
export const notificationsRouter = Router();
export const adminNotificationsRouter = Router();

type Owner = { customerId: number } | { adminId: number };

const readSchema = z.object({ ids: z.array(z.number().int().positive()).max(100).optional() }).strict();

// Senaraikan notifikasi terkini milik pelanggan/admin.
async function list(owner: Owner, limitParam: unknown, res: Response) {
  const limit = Math.min(Math.max(Number(limitParam) || 20, 1), 50);
  try {
    const [data, unread] = await Promise.all([
      prisma.notification.findMany({
        where: owner,
        orderBy: { id: "desc" },
        take: limit,
        select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
      }),
      prisma.notification.count({ where: { ...owner, readAt: null } }),
    ]);
    return res.json({ success: true, data, unread });
  } catch (error) {
    console.error("List notifications failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load notifications" });
  }
}

// Tandakan notifikasi sebagai sudah dibaca.
async function markRead(owner: Owner, body: unknown, res: Response) {
  const parsed = readSchema.safeParse(body ?? {});
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid notification list" });
  try {
    await prisma.notification.updateMany({
      where: { ...owner, readAt: null, ...(parsed.data.ids ? { id: { in: parsed.data.ids } } : {}) },
      data: { readAt: new Date() },
    });
    const unread = await prisma.notification.count({ where: { ...owner, readAt: null } });
    return res.json({ success: true, unread });
  } catch (error) {
    console.error("Mark notifications read failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update notifications" });
  }
}

notificationsRouter.use(authenticate);
// Route pelanggan.
notificationsRouter.get("/", (req: AuthRequest, res) => list({ customerId: req.customerId! }, req.query.limit, res));
notificationsRouter.post("/read", (req: AuthRequest, res) => markRead({ customerId: req.customerId! }, req.body, res));

adminNotificationsRouter.use(authenticateAdmin);
// Route admin.
adminNotificationsRouter.get("/", (req: AdminAuthRequest, res) => list({ adminId: req.adminId! }, req.query.limit, res));
adminNotificationsRouter.post("/read", (req: AdminAuthRequest, res) => markRead({ adminId: req.adminId! }, req.body, res));
