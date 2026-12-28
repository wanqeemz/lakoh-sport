// ROUTE CHAT: perbualan antara pelanggan (/api/chat) dan Office (/api/admin/chat).
import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { rateLimit } from "../middleware/rate-limit";
import { notifyAdmins, notifyCustomer, pushAdmins, pushCustomer } from "../services/notifications";
import { readAttachment, removeAttachment, type StoredAttachment } from "../utils/chat-attachments";

/**
 * "Chat with us": conversations between a signed-in customer and the office.
 * A customer can have several conversations; closed ones stay as history.
 * Messages can carry one image or file (multipart "file", see chat-attachments).
 *
 * Customers:  GET /api/chat/settings (public), GET /api/chat/unread,
 *             GET /api/chat/threads, POST /api/chat/threads { subject?, body? },
 *             GET /api/chat/threads/:id?after=id, POST /api/chat/threads/:id/messages { body, file? },
 *             POST /api/chat/threads/:id/read, POST /api/chat/threads/:id/close
 * Office:     GET /api/admin/chat?q=&status=, GET /api/admin/chat/unread, GET /api/admin/chat/:id?after=id,
 *             POST /api/admin/chat/:id { body, file? }, POST /api/admin/chat/:id/read,
 *             PATCH /api/admin/chat/:id { status }, GET|PUT /api/admin/chat/settings (ADMIN)
 *
 * The bell gets one notification when a new unread run starts (not one per message).
 */
export const chatRouter = Router();
export const adminChatRouter = Router();

// PAGE: paling banyak 100 mesej dihantar dalam satu permintaan.
const PAGE = 100;
const MAX_OPEN_THREADS = 5;
// bodySchema: teks mesej, maksimum 1000 aksara (boleh kosong jika ada lampiran).
const bodySchema = z.object({ body: z.string().trim().max(1000, "Messages can be up to 1000 characters").default("") }).strict();
// newThreadSchema: perbualan baru (topik dan mesej pertama).
const newThreadSchema = z
  .object({
    subject: z.string().trim().max(80, "Keep the topic under 80 characters").optional(),
    body: z.string().trim().max(1000, "Messages can be up to 1000 characters").optional(),
  })
  .strict();
// statusSchema: status perbualan, OPEN (aktif) atau CLOSED (selesai).
const statusSchema = z.object({ status: z.enum(["OPEN", "CLOSED"]) }).strict();
// sendLimit: maksimum 15 mesej seminit bagi setiap pengguna (elak spam).
const sendLimit = rateLimit({ name: "chat", windowMs: 60 * 1000, max: 15, message: "You're sending messages too quickly. Please wait a moment." });

// messageSelect: medan mesej yang dihantar ke pelayar (pengirim, teks, lampiran, masa dibaca).
const messageSelect = {
  id: true,
  sender: true,
  body: true,
  attachmentUrl: true,
  attachmentName: true,
  attachmentType: true,
  attachmentSize: true,
  readAt: true,
  createdAt: true,
  admin: { select: { name: true } },
} as const;

type MessageRow = {
  id: number;
  sender: string;
  body: string;
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  attachmentSize: number | null;
  readAt: Date | null;
  createdAt: Date;
  admin: { name: string } | null;
};

// Tetapan chat (waktu operasi, mesej sambutan).
// FUNGSI: getSettings - tetapan chat (nombor WhatsApp, waktu operasi, ucapan alu-aluan); dicipta dengan nilai lalai jika belum ada.
async function getSettings() {
  return (
    (await prisma.chatSettings.findUnique({ where: { id: 1 } })) ??
    (await prisma.chatSettings.create({ data: { id: 1 } }))
  );
}

// FUNGSI: settingsJson - bentuk tetapan chat yang dihantar ke pelayar.
function settingsJson(settings: Awaited<ReturnType<typeof getSettings>>) {
  return { whatsappNumber: settings.whatsappNumber, replyHours: settings.replyHours, welcome: settings.welcome };
}

// An admin counts as online while the office has made a request in the last 2 minutes.
const ONLINE_MS = 2 * 60 * 1000;
// Semak sama ada ada admin yang 'online' sekarang.
/**
 * FUNGSI: officeOnline
 * APA: true jika ada staf yang aktif di Office baru-baru ini (lastSeenAt, dikemas kini oleh admin-auth.ts).
 * Kotak chat pelanggan menggunakannya untuk menunjukkan "online" atau "kami akan membalas secepat mungkin".
 */
async function officeOnline() {
  const admin = await prisma.admin.findFirst({ where: { lastSeenAt: { gte: new Date(Date.now() - ONLINE_MS) } }, select: { id: true } });
  return Boolean(admin);
}

// FUNGSI: messageJson - bentuk satu mesej untuk pelayar.
function messageJson(message: MessageRow) {
  return {
    id: message.id,
    sender: message.sender,
    body: message.body,
    attachment: message.attachmentUrl
      ? { url: message.attachmentUrl, name: message.attachmentName ?? "file", type: message.attachmentType ?? "application/octet-stream", size: message.attachmentSize ?? 0 }
      : null,
    readAt: message.readAt,
    createdAt: message.createdAt,
    // Customers see the first name of who replied.
    adminName: message.admin?.name.trim().split(/\s+/)[0] ?? null,
  };
}

/** Short text for previews and notifications. */
// FUNGSI: preview - teks pendek mesej terakhir untuk senarai perbualan; jika hanya lampiran, tunjuk nama fail.
function preview(body: string, attachment: { name: string; type: string } | null | undefined) {
  if (body) return body.slice(0, 200);
  if (!attachment) return "";
  return attachment.type.startsWith("image/") ? "📷 Photo" : `📎 ${attachment.name}`;
}

/** Messages after `after` (or the latest page), oldest first. */
// Dapatkan mesej dalam satu perbualan (hanya yang baru jika 'after' diberi).
// FUNGSI: messagesOf - mesej satu perbualan, atau hanya mesej selepas id tertentu (untuk semakan mesej baru berkala).
async function messagesOf(threadId: number, afterParam: unknown) {
  const after = Number(afterParam);
  if (Number.isSafeInteger(after) && after > 0) {
    const rows = await prisma.chatMessage.findMany({ where: { threadId, id: { gt: after } }, orderBy: { id: "asc" }, take: PAGE, select: messageSelect });
    return rows.map(messageJson);
  }
  const rows = await prisma.chatMessage.findMany({ where: { threadId }, orderBy: { id: "desc" }, take: PAGE, select: messageSelect });
  return rows.reverse().map(messageJson);
}

// threadSelect: medan perbualan untuk senarai (topik, status, mesej terakhir, pelanggan).
const threadSelect = {
  id: true,
  subject: true,
  status: true,
  closedAt: true,
  lastMessageAt: true,
  createdAt: true,
  messages: { orderBy: { id: "desc" as const }, take: 1, select: { body: true, sender: true, createdAt: true, attachmentName: true, attachmentType: true } },
};

type ThreadRow = {
  id: number;
  subject: string | null;
  status: string;
  closedAt: Date | null;
  lastMessageAt: Date;
  createdAt: Date;
  messages: { body: string; sender: string; createdAt: Date; attachmentName: string | null; attachmentType: string | null }[];
};

// FUNGSI: threadJson - bentuk satu perbualan bersama bilangan mesej belum dibaca.
function threadJson(thread: ThreadRow, unread: number) {
  const last = thread.messages[0];
  return {
    id: thread.id,
    subject: thread.subject,
    status: thread.status,
    closedAt: thread.closedAt,
    lastMessageAt: thread.lastMessageAt,
    createdAt: thread.createdAt,
    lastMessage: last
      ? { body: preview(last.body, last.attachmentName ? { name: last.attachmentName, type: last.attachmentType ?? "" } : null), sender: last.sender, createdAt: last.createdAt }
      : null,
    unread,
  };
}

// FUNGSI: unreadByThread - kira mesej belum dibaca bagi setiap perbualan, daripada pihak lain (pelanggan atau staf).
async function unreadByThread(threadIds: number[], sender: "CUSTOMER" | "ADMIN") {
  if (!threadIds.length) return new Map<number, number>();
  const rows = await prisma.chatMessage.groupBy({ by: ["threadId"], where: { threadId: { in: threadIds }, sender, readAt: null }, _count: { _all: true } });
  return new Map(rows.map((row) => [row.threadId, row._count._all]));
}

// FUNGSI: idParam - tukar id dalam URL kepada nombor yang sah.
function idParam(param: unknown) {
  const id = Number(param);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// FUNGSI: fail - catat ralat dalam log dan balas mesej umum kepada pengguna.
function fail(res: Response, error: unknown, message: string) {
  console.error(message, error);
  return res.status(500).json({ success: false, message });
}

/** Body text and optional attachment of a new message; sends the 400 itself when invalid. */
// Baca mesej yang dihantar (teks dan/atau lampiran) dari request.
/**
 * FUNGSI: readMessage
 * APA: Baca mesej yang dihantar: lampiran (jika ada, disemak dan disimpan oleh readAttachment) dan teks.
 * PERATURAN: mesti ada teks ATAU lampiran. Jika teks tidak sah, lampiran yang baru disimpan dipadam semula.
 */
async function readMessage(req: AuthRequest | AdminAuthRequest, res: Response) {
  const attachment = await readAttachment(req, res);
  if (attachment === undefined) return null;
  const parsed = bodySchema.safeParse({ body: typeof req.body?.body === "string" ? req.body.body : "" });
  if (!parsed.success) {
    await removeAttachment(attachment?.url);
    res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
    return null;
  }
  if (!parsed.data.body && !attachment) {
    res.status(400).json({ success: false, message: "Type a message or attach a file" });
    return null;
  }
  return { body: parsed.data.body, attachment };
}

// attachmentData: medan lampiran untuk disimpan dalam mesej (URL, nama, jenis, saiz).
const attachmentData = (attachment: StoredAttachment | null) =>
  attachment ? { attachmentUrl: attachment.url, attachmentName: attachment.name, attachmentType: attachment.type, attachmentSize: attachment.size } : {};

/* ---------- Customer ---------- */

// --- Route untuk PELANGGAN ---
// ROUTE: GET /api/chat/settings (AWAM) - tetapan kotak chat dan sama ada Office sedang online.
chatRouter.get("/settings", async (_req, res) => {
  try {
    const [settings, online] = await Promise.all([getSettings(), officeOnline()]);
    return res.json({ success: true, data: { ...settingsJson(settings), online } });
  } catch (error) {
    return fail(res, error, "Unable to load chat settings");
  }
});

// ROUTE: GET /api/chat/unread - bilangan mesej belum dibaca untuk pelanggan (titik merah pada butang chat).
chatRouter.get("/unread", authenticate, async (req: AuthRequest, res) => {
  try {
    const unread = await prisma.chatMessage.count({ where: { thread: { customerId: req.customerId! }, sender: "ADMIN", readAt: null } });
    return res.json({ success: true, unread });
  } catch (error) {
    return fail(res, error, "Unable to load messages");
  }
});

// ROUTE: GET /api/chat/threads - perbualan pelanggan ini.
chatRouter.get("/threads", authenticate, async (req: AuthRequest, res) => {
  try {
    const threads = await prisma.chatThread.findMany({ where: { customerId: req.customerId! }, orderBy: { lastMessageAt: "desc" }, take: 50, select: threadSelect });
    const unread = await unreadByThread(threads.map((thread) => thread.id), "ADMIN");
    return res.json({ success: true, data: threads.map((thread) => threadJson(thread, unread.get(thread.id) ?? 0)) });
  } catch (error) {
    return fail(res, error, "Unable to load your conversations");
  }
});

// POST: pelanggan mulakan perbualan baru.
// ROUTE: POST /api/chat/threads - mula perbualan baru dengan mesej pertama; Office dimaklumkan.
chatRouter.post("/threads", authenticate, sendLimit, async (req: AuthRequest, res) => {
  const parsed = newThreadSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
  const customerId = req.customerId!;
  try {
    const open = await prisma.chatThread.count({ where: { customerId, status: "OPEN" } });
    if (open >= MAX_OPEN_THREADS) {
      return res.status(409).json({ success: false, message: `You have ${open} open conversations. Close one before starting another.` });
    }
    const thread = await prisma.chatThread.create({
      data: {
        customerId,
        subject: parsed.data.subject || null,
        ...(parsed.data.body ? { messages: { create: { sender: "CUSTOMER", body: parsed.data.body } } } : {}),
      },
      select: threadSelect,
    });
    if (parsed.data.body) await alertOffice(customerId, thread.id, parsed.data.body);
    return res.status(201).json({ success: true, data: threadJson(thread, 0) });
  } catch (error) {
    return fail(res, error, "Unable to start a conversation");
  }
});

/** The customer's own conversation, or null (404 sent). */
// FUNGSI: ownThread - pastikan perbualan itu milik pelanggan yang log masuk (pelanggan lain mendapat 404).
async function ownThread(req: AuthRequest, res: Response) {
  const id = idParam(req.params.id);
  const thread = id ? await prisma.chatThread.findFirst({ where: { id, customerId: req.customerId! }, select: threadSelect }) : null;
  if (!thread) {
    res.status(404).json({ success: false, message: "Conversation not found" });
    return null;
  }
  return thread;
}

// ROUTE: GET /api/chat/threads/:id - mesej satu perbualan milik pelanggan ini.
chatRouter.get("/threads/:id", authenticate, async (req: AuthRequest, res) => {
  try {
    const thread = await ownThread(req, res);
    if (!thread) return;
    const [messages, unread] = await Promise.all([
      messagesOf(thread.id, req.query.after),
      prisma.chatMessage.count({ where: { threadId: thread.id, sender: "ADMIN", readAt: null } }),
    ]);
    return res.json({ success: true, data: { thread: threadJson(thread, unread), messages } });
  } catch (error) {
    return fail(res, error, "Unable to load messages");
  }
});

// FUNGSI: alertOffice - hantar notifikasi kepada SEMUA staf, Admin dan Sales Admin, bila pelanggan menghantar mesej.
// Setiap mesej naik di telefon; loceng hanya ditambah untuk mesej pertama yang belum dibaca (bell = true).
async function alertOffice(customerId: number, threadId: number, text: string, bell = true) {
  const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { name: true } });
  const alert = bell ? notifyAdmins : pushAdmins;
  void alert(
    {
      type: "CHAT_MESSAGE",
      title: `New message from ${customer?.name ?? "a customer"}`,
      body: text,
      link: `/office/chat?thread=${threadId}`,
    },
    ["ADMIN", "SALES_ADMIN"]
  );
}

// POST: pelanggan hantar mesej dalam perbualan.
/**
 * ROUTE: POST /api/chat/threads/:id/messages - pelanggan hantar mesej (teks dan/atau lampiran).
 * Perbualan yang sudah DITUTUP tidak menerima mesej pelanggan (409: mula perbualan baru).
 * Hanya balasan staf yang membuka semula perbualan yang ditutup.
 */
chatRouter.post("/threads/:id/messages", authenticate, sendLimit, async (req: AuthRequest, res) => {
  const customerId = req.customerId!;
  const id = idParam(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Conversation not found" });
  const input = await readMessage(req, res);
  if (!input) return;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const thread = await tx.chatThread.findFirst({ where: { id, customerId }, select: { id: true, status: true } });
      if (!thread) return { error: 404 as const };
      if (thread.status === "CLOSED") return { error: 409 as const };
      const waiting = await tx.chatMessage.count({ where: { threadId: id, sender: "CUSTOMER", readAt: null } });
      await tx.chatThread.update({ where: { id }, data: { lastMessageAt: new Date() } });
      const message = await tx.chatMessage.create({ data: { threadId: id, sender: "CUSTOMER", body: input.body, ...attachmentData(input.attachment) }, select: messageSelect });
      return { message, startsUnreadRun: waiting === 0 };
    });
    if ("error" in result) {
      await removeAttachment(input.attachment?.url);
      return result.error === 404
        ? res.status(404).json({ success: false, message: "Conversation not found" })
        : res.status(409).json({ success: false, message: "This conversation is closed. Start a new one to keep chatting." });
    }
    await alertOffice(customerId, id, preview(input.body, input.attachment), result.startsUnreadRun);
    return res.status(201).json({ success: true, data: messageJson(result.message) });
  } catch (error) {
    await removeAttachment(input.attachment?.url);
    return fail(res, error, "Unable to send your message");
  }
});

// ROUTE: POST /api/chat/threads/:id/read - tandakan mesej staf sebagai sudah dibaca oleh pelanggan.
chatRouter.post("/threads/:id/read", authenticate, async (req: AuthRequest, res) => {
  try {
    const thread = await ownThread(req, res);
    if (!thread) return;
    await prisma.chatMessage.updateMany({ where: { threadId: thread.id, sender: "ADMIN", readAt: null }, data: { readAt: new Date() } });
    return res.json({ success: true });
  } catch (error) {
    return fail(res, error, "Unable to update messages");
  }
});

// POST: pelanggan tutup perbualan.
// ROUTE: POST /api/chat/threads/:id/close - pelanggan tutup perbualan.
chatRouter.post("/threads/:id/close", authenticate, async (req: AuthRequest, res) => {
  try {
    const thread = await ownThread(req, res);
    if (!thread) return;
    const updated = await prisma.chatThread.update({ where: { id: thread.id }, data: { status: "CLOSED", closedAt: new Date() }, select: threadSelect });
    return res.json({ success: true, data: threadJson(updated, 0) });
  } catch (error) {
    return fail(res, error, "Unable to close the conversation");
  }
});

/* ---------- Office ---------- */

// Semua route chat Office: Admin dan Sales Admin (kecuali tukar tetapan, Admin sahaja).
adminChatRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

// settingsSchema: tetapan chat yang Office boleh ubah.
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

// --- Route untuk OFFICE (admin) ---
// ROUTE OFFICE: GET /api/admin/chat/settings - tetapan chat semasa.
adminChatRouter.get("/settings", async (_req, res) => {
  try {
    return res.json({ success: true, data: settingsJson(await getSettings()) });
  } catch (error) {
    return fail(res, error, "Unable to load chat settings");
  }
});

// ROUTE OFFICE: PUT /api/admin/chat/settings (ADMIN) - simpan nombor WhatsApp, waktu operasi dan ucapan.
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
// ROUTE OFFICE: GET /api/admin/chat/unread - jumlah mesej pelanggan belum dibaca (lencana pada menu Messages).
adminChatRouter.get("/unread", async (_req, res) => {
  try {
    const waiting = await prisma.chatThread.count({ where: { messages: { some: { sender: "CUSTOMER", readAt: null } } } });
    return res.json({ success: true, unread: waiting });
  } catch (error) {
    return fail(res, error, "Unable to load messages");
  }
});

// customerSelect: maklumat pelanggan dipaparkan dalam peti mesej Office.
const customerSelect = { id: true, name: true, email: true, phone: true, avatarUrl: true } as const;

// GET: senarai semua perbualan pelanggan.
// ROUTE OFFICE: GET /api/admin/chat - senarai perbualan (Open/Closed/All), boleh dicari ikut nama, email atau topik.
adminChatRouter.get("/", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const status = req.query.status === "OPEN" || req.query.status === "CLOSED" ? req.query.status : undefined;
  const customerId = idParam(req.query.customer);
  try {
    const threads = await prisma.chatThread.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(customerId ? { customerId } : {}),
        ...(q ? { OR: [{ subject: { contains: q } }, { customer: { OR: [{ name: { contains: q } }, { email: { contains: q } }] } }] } : {}),
      },
      orderBy: { lastMessageAt: "desc" },
      take: 100,
      select: { ...threadSelect, customer: { select: customerSelect } },
    });
    const unread = await unreadByThread(threads.map((thread) => thread.id), "CUSTOMER");
    return res.json({
      success: true,
      data: threads.map((thread) => ({ ...threadJson(thread, unread.get(thread.id) ?? 0), customer: thread.customer })),
    });
  } catch (error) {
    return fail(res, error, "Unable to load conversations");
  }
});

// ROUTE OFFICE: GET /api/admin/chat/:id - satu perbualan bersama pelanggan dan mesejnya.
adminChatRouter.get("/:id", async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  try {
    const thread = await prisma.chatThread.findUnique({ where: { id }, select: { ...threadSelect, customer: { select: customerSelect } } });
    if (!thread) return res.status(404).json({ success: false, message: "Conversation not found" });
    // The customer's other conversations, for the history list beside this one.
    const others = await prisma.chatThread.findMany({
      where: { customerId: thread.customer.id, id: { not: id } },
      orderBy: { lastMessageAt: "desc" },
      take: 20,
      select: { id: true, subject: true, status: true, lastMessageAt: true },
    });
    return res.json({
      success: true,
      data: { thread: { ...threadJson(thread, 0), customer: thread.customer }, others, messages: await messagesOf(id, req.query.after) },
    });
  } catch (error) {
    return fail(res, error, "Unable to load the conversation");
  }
});

// POST: admin balas mesej pelanggan.
// ROUTE OFFICE: POST /api/admin/chat/:id - staf membalas; pelanggan menerima notifikasi. Pelanggan hanya nampak nama pertama staf.
adminChatRouter.post("/:id", async (req: AdminAuthRequest, res) => {
  const id = idParam(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  const input = await readMessage(req, res);
  if (!input) return;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const thread = await tx.chatThread.findUnique({ where: { id }, select: { id: true, customerId: true } });
      if (!thread) return null;
      const waiting = await tx.chatMessage.count({ where: { threadId: id, sender: "ADMIN", readAt: null } });
      // Replying means the customer's messages have been seen; a reply reopens a closed conversation.
      await tx.chatMessage.updateMany({ where: { threadId: id, sender: "CUSTOMER", readAt: null }, data: { readAt: new Date() } });
      await tx.chatThread.update({ where: { id }, data: { lastMessageAt: new Date(), status: "OPEN", closedAt: null } });
      const message = await tx.chatMessage.create({
        data: { threadId: id, sender: "ADMIN", adminId: req.adminId!, body: input.body, ...attachmentData(input.attachment) },
        select: messageSelect,
      });
      return { message, customerId: thread.customerId, startsUnreadRun: waiting === 0 };
    });
    if (!result) {
      await removeAttachment(input.attachment?.url);
      return res.status(404).json({ success: false, message: "Conversation not found" });
    }
    // Every reply reaches the phone; the bell gets one entry per run of unread replies.
    const alert = result.startsUnreadRun ? notifyCustomer : pushCustomer;
    void alert(result.customerId, {
      type: "CHAT_REPLY",
      title: "New reply from Lakoh Sport",
      body: preview(input.body, input.attachment),
      link: `/?chat=${id}`,
    });
    return res.status(201).json({ success: true, data: messageJson(result.message) });
  } catch (error) {
    await removeAttachment(input.attachment?.url);
    return fail(res, error, "Unable to send the reply");
  }
});

// ROUTE OFFICE: POST /api/admin/chat/:id/read - tandakan mesej pelanggan sebagai sudah dibaca.
adminChatRouter.post("/:id/read", async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  try {
    await prisma.chatMessage.updateMany({ where: { threadId: id, sender: "CUSTOMER", readAt: null }, data: { readAt: new Date() } });
    return res.json({ success: true });
  } catch (error) {
    return fail(res, error, "Unable to update the conversation");
  }
});

// ROUTE OFFICE: PATCH /api/admin/chat/:id { status } - tutup atau buka semula perbualan.
adminChatRouter.patch("/:id", async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid conversation" });
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Choose open or closed" });
  try {
    const exists = await prisma.chatThread.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return res.status(404).json({ success: false, message: "Conversation not found" });
    const closed = parsed.data.status === "CLOSED";
    const thread = await prisma.chatThread.update({
      where: { id },
      data: { status: parsed.data.status, closedAt: closed ? new Date() : null },
      select: { ...threadSelect, customer: { select: customerSelect } },
    });
    return res.json({ success: true, data: { ...threadJson(thread, 0), customer: thread.customer } });
  } catch (error) {
    return fail(res, error, "Unable to update the conversation");
  }
});
