import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { rateLimit } from "../middleware/rate-limit";
import { notifyAdmins, notifyCustomer } from "../services/notifications";

/**
 * "Chat with us": one conversation per customer with the office.
 *
 * Customers:  GET /api/chat/settings (public), GET /api/chat?after=id, GET /api/chat/unread,
 *             POST /api/chat { body }, POST /api/chat/read
 * Office:     GET /api/admin/chat?q=, GET /api/admin/chat/unread, GET /api/admin/chat/:id?after=id,
 *             POST /api/admin/chat/:id { body }, POST /api/admin/chat/:id/read,
 *             GET|PUT /api/admin/chat/settings (ADMIN)
 *
 * The bell gets one notification when a new unread run starts (not one per message).
 */
export const chatRouter = Router();
export const adminChatRouter = Router();

const PAGE = 100;
const messageSchema = z.object({ body: z.string().trim().min(1, "Type a message").max(1000, "Messages can be up to 1000 characters") }).strict();
const sendLimit = rateLimit({ name: "chat", windowMs: 60 * 1000, max: 15, message: "You're sending messages too quickly. Please wait a moment." });

const messageSelect = { id: true, sender: true, body: true, readAt: true, createdAt: true, admin: { select: { name: true } } } as const;

async function getSettings() {
  return (
    (await prisma.chatSettings.findUnique({ where: { id: 1 } })) ??
    (await prisma.chatSettings.create({ data: { id: 1 } }))
  );
}

function settingsJson(settings: Awaited<ReturnType<typeof getSettings>>) {
  return { whatsappNumber: settings.whatsappNumber, replyHours: settings.replyHours, welcome: settings.welcome };
}

function messageJson(message: { id: number; sender: string; body: string; readAt: Date | null; createdAt: Date; admin: { name: string } | null }) {
  return {
    id: message.id,
    sender: message.sender,
    body: message.body,
    readAt: message.readAt,
    createdAt: message.createdAt,
    // Customers see the first name of who replied.
    adminName: message.admin?.name.trim().split(/\s+/)[0] ?? null,
  };
}

/** Messages after `after` (or the latest page), oldest first. */
async function messagesOf(threadId: number, afterParam: unknown) {
  const after = Number(afterParam);
  if (Number.isSafeInteger(after) && after > 0) {
    const rows = await prisma.chatMessage.findMany({ where: { threadId, id: { gt: after } }, orderBy: { id: "asc" }, take: PAGE, select: messageSelect });
    return rows.map(messageJson);
  }
  const rows = await prisma.chatMessage.findMany({ where: { threadId }, orderBy: { id: "desc" }, take: PAGE, select: messageSelect });
  return rows.reverse().map(messageJson);
}

function fail(res: Response, error: unknown, message: string) {
  console.error(message, error);
  return res.status(500).json({ success: false, message });
}

/* ---------- Customer ---------- */

chatRouter.get("/settings", async (_req, res) => {
  try {
    return res.json({ success: true, data: settingsJson(await getSettings()) });
  } catch (error) {
    return fail(res, error, "Unable to load chat settings");
  }
});

chatRouter.get("/unread", authenticate, async (req: AuthRequest, res) => {
  try {
    const unread = await prisma.chatMessage.count({ where: { thread: { customerId: req.customerId! }, sender: "ADMIN", readAt: null } });
    return res.json({ success: true, unread });
  } catch (error) {
    return fail(res, error, "Unable to load messages");
  }
});

chatRouter.get("/", authenticate, async (req: AuthRequest, res) => {
  try {
    const thread = await prisma.chatThread.findUnique({ where: { customerId: req.customerId! }, select: { id: true } });
    if (!thread) return res.json({ success: true, data: [], unread: 0 });
    const [data, unread] = await Promise.all([
      messagesOf(thread.id, req.query.after),
      prisma.chatMessage.count({ where: { threadId: thread.id, sender: "ADMIN", readAt: null } }),
    ]);
    return res.json({ success: true, data, unread });
  } catch (error) {
    return fail(res, error, "Unable to load messages");
  }
});

chatRouter.post("/", authenticate, sendLimit, async (req: AuthRequest, res) => {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
  const customerId = req.customerId!;
  try {
    const { message, startsUnreadRun } = await prisma.$transaction(async (tx) => {
      const thread = await tx.chatThread.upsert({
        where: { customerId },
        create: { customerId },
        update: { lastMessageAt: new Date() },
        select: { id: true },
      });
      const waiting = await tx.chatMessage.count({ where: { threadId: thread.id, sender: "CUSTOMER", readAt: null } });
      const created = await tx.chatMessage.create({ data: { threadId: thread.id, sender: "CUSTOMER", body: parsed.data.body }, select: messageSelect });
      return { message: created, startsUnreadRun: waiting === 0, threadId: thread.id };
    });
    if (startsUnreadRun) {
      const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { name: true } });
      void notifyAdmins(
        {
          type: "CHAT_MESSAGE",
          title: `New message from ${customer?.name ?? "a customer"}`,
          body: parsed.data.body.slice(0, 200),
          link: `/office/chat?customer=${customerId}`,
        },
        ["ADMIN", "SALES_ADMIN"]
      );
    }
    return res.status(201).json({ success: true, data: messageJson(message) });
  } catch (error) {
    return fail(res, error, "Unable to send your message");
  }
});

chatRouter.post("/read", authenticate, async (req: AuthRequest, res) => {
  try {
    await prisma.chatMessage.updateMany({ where: { thread: { customerId: req.customerId! }, sender: "ADMIN", readAt: null }, data: { readAt: new Date() } });
    return res.json({ success: true, unread: 0 });
  } catch (error) {
    return fail(res, error, "Unable to update messages");
  }
});

/* ---------- Office ---------- */

adminChatRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

const settingsSchema = z
  .object({
    whatsappNumber: z
      .string()
      .trim()
      .transform((value) => value.replace(/[\s-]/g, ""))
      .refine((value) => value === "" || /^\+?\d{9,15}$/.test(value), "Enter the WhatsApp number with country code, e.g. 60123456789")
      // Malaysian numbers typed as 012… become 6012… (wa.me needs the country code).
      .transform((value) => value.replace(/^\+/, "").replace(/^0/, "60") || null),
    replyHours: z.string().trim().min(2).max(120),
    welcome: z.string().trim().min(2).max(300),
  })
  .strict();

adminChatRouter.get("/settings", async (_req, res) => {
  try {
    return res.json({ success: true, data: settingsJson(await getSettings()) });
  } catch (error) {
    return fail(res, error, "Unable to load chat settings");
  }
});

adminChatRouter.put("/settings", authorizeAdmin("ADMIN"), async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
  try {
    const settings = await prisma.chatSettings.upsert({ where: { id: 1 }, create: { id: 1, ...parsed.data }, update: parsed.data });
    return res.json({ success: true, data: settingsJson(settings) });
  } catch (error) {
    return fail(res, error, "Unable to save chat settings");
  }
});

/** Number of conversations waiting for a reply (for the sidebar badge). */
adminChatRouter.get("/unread", async (_req, res) => {
  try {
    const waiting = await prisma.chatThread.count({ where: { messages: { some: { sender: "CUSTOMER", readAt: null } } } });
    return res.json({ success: true, unread: waiting });
  } catch (error) {
    return fail(res, error, "Unable to load messages");
  }
});

adminChatRouter.get("/", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  try {
    const threads = await prisma.chatThread.findMany({
      where: q ? { customer: { OR: [{ name: { contains: q } }, { email: { contains: q } }] } } : {},
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      select: {
        id: true,
        lastMessageAt: true,
        customer: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } },
        messages: { orderBy: { id: "desc" }, take: 1, select: { body: true, sender: true, createdAt: true } },
      },
    });
    const unread = await prisma.chatMessage.groupBy({
      by: ["threadId"],
      where: { threadId: { in: threads.map((thread) => thread.id) }, sender: "CUSTOMER", readAt: null },
      _count: { _all: true },
    });
    const unreadBy = new Map(unread.map((row) => [row.threadId, row._count._all]));
    return res.json({
      success: true,
      data: threads.map((thread) => ({
        id: thread.id,
        lastMessageAt: thread.lastMessageAt,
        customer: thread.customer,
        lastMessage: thread.messages[0] ?? null,
        unread: unreadBy.get(thread.id) ?? 0,
      })),
    });
  } catch (error) {
    return fail(res, error, "Unable to load conversations");
  }
});

function threadId(param: unknown) {
  const id = Number(param);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

adminChatRouter.get("/:id", async (req, res) => {
  const id = threadId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  try {
    const thread = await prisma.chatThread.findUnique({
      where: { id },
      select: { id: true, customer: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } } },
    });
    if (!thread) return res.status(404).json({ success: false, message: "Conversation not found" });
    return res.json({ success: true, data: { ...thread, messages: await messagesOf(id, req.query.after) } });
  } catch (error) {
    return fail(res, error, "Unable to load the conversation");
  }
});

adminChatRouter.post("/:id", async (req: AdminAuthRequest, res) => {
  const id = threadId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const thread = await tx.chatThread.findUnique({ where: { id }, select: { id: true, customerId: true } });
      if (!thread) return null;
      const waiting = await tx.chatMessage.count({ where: { threadId: id, sender: "ADMIN", readAt: null } });
      // Replying means the customer's messages have been seen.
      await tx.chatMessage.updateMany({ where: { threadId: id, sender: "CUSTOMER", readAt: null }, data: { readAt: new Date() } });
      await tx.chatThread.update({ where: { id }, data: { lastMessageAt: new Date() } });
      const message = await tx.chatMessage.create({ data: { threadId: id, sender: "ADMIN", adminId: req.adminId!, body: parsed.data.body }, select: messageSelect });
      return { message, customerId: thread.customerId, startsUnreadRun: waiting === 0 };
    });
    if (!result) return res.status(404).json({ success: false, message: "Conversation not found" });
    if (result.startsUnreadRun) {
      void notifyCustomer(result.customerId, {
        type: "CHAT_REPLY",
        title: "New reply from Lakoh Sport",
        body: parsed.data.body.slice(0, 200),
        link: "/?chat=open",
      });
    }
    return res.status(201).json({ success: true, data: messageJson(result.message) });
  } catch (error) {
    return fail(res, error, "Unable to send the reply");
  }
});

adminChatRouter.post("/:id/read", async (req, res) => {
  const id = threadId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  try {
    await prisma.chatMessage.updateMany({ where: { threadId: id, sender: "CUSTOMER", readAt: null }, data: { readAt: new Date() } });
    return res.json({ success: true });
  } catch (error) {
    return fail(res, error, "Unable to update the conversation");
  }
});
