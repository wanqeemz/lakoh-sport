// Servis NOTIFIKASI: loceng dalam laman web, email dan push ke telefon.
// Tidak pernah 'throw' supaya kegagalan notifikasi tidak membatalkan perubahan pesanan.
import prisma from "../config/prisma";
import { Prisma, type AdminRole } from "../generated/prisma/client";
import { escapeHtml } from "../utils/html";
import { sendEmail } from "./email.service";
import { sendPush } from "./web-push";

/**
 * In-site notifications (the bell) for customers and office users, plus an
 * optional email to the customer. Everything here is best effort: it never
 * throws, so a failed notification can't undo the order change that caused it.
 * Call it after the transaction has committed.
 */
export type NotificationInput = {
  type: string;
  title: string;
  body: string;
  /** Site path, e.g. /orders/12 or /office/orders/12. */
  link?: string;
  /** Same key twice = one notification (payment callbacks can arrive more than once). */
  dedupeKey?: string;
};

// frontendUrl: alamat laman web, untuk membina pautan penuh dalam email notifikasi.
const frontendUrl = () => (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

// clip: potong teks yang terlalu panjang dan tambah "…".
const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

/** True when created, false when the dedupe key was already used. */
// Simpan notifikasi dalam pangkalan data (elak pendua menggunakan dedupe key).
/**
 * FUNGSI: insert
 * APA: Simpan satu notifikasi loceng. Jika dedupeKey sudah wujud (P2002), notifikasi itu PERNAH dihantar,
 *   jadi pulangkan false dan tidak menghantar lagi. Ini mengelak notifikasi berganda (contoh webhook diterima dua kali).
 */
async function insert(data: Prisma.NotificationUncheckedCreateInput): Promise<boolean> {
  try {
    await prisma.notification.create({ data });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

/** The phone notification for a bell notification (same title, text and link). */
// FUNGSI: pushMessage - versi notifikasi telefon (tajuk, teks dan pautan yang sama, dipendekkan).
function pushMessage(input: NotificationInput) {
  return { title: clip(input.title, 120), body: clip(input.body, 240), link: input.link, tag: input.dedupeKey ?? undefined };
}

// FUNGSI: fields - medan notifikasi untuk disimpan (jenis, tajuk, teks, pautan), dipendekkan ke had pangkalan data.
function fields(input: NotificationInput) {
  return {
    type: input.type,
    title: clip(input.title, 150),
    body: clip(input.body, 500),
    link: input.link ?? null,
  };
}

// Bina kandungan HTML email notifikasi.
// FUNGSI: emailHtml - kandungan HTML email notifikasi; nama dan teks dilalukan escapeHtml supaya selamat.
function emailHtml(name: string, input: NotificationInput, url: string | null, extraHtml = "") {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111">
    <div style="background:#10141f;padding:18px 24px;border-radius:12px 12px 0 0">
      <span style="color:#c6ff3d;font-weight:800;letter-spacing:1px;font-size:18px">LAKOH SPORT</span>
    </div>
    <div style="border:1px solid #e5e7eb;border-top:0;padding:24px;border-radius:0 0 12px 12px">
      <h2 style="margin:0 0 12px;font-size:20px">${escapeHtml(input.title)}</h2>
      <p style="margin:0 0 8px">Hi ${escapeHtml(name)},</p>
      <p style="margin:0 0 16px;line-height:1.5">${escapeHtml(input.body)}</p>
      ${extraHtml}
      ${url ? `<p style="margin:20px 0"><a href="${url}" style="background:#c6ff3d;color:#10141f;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">View details</a></p>` : ""}
      <p style="margin:16px 0 0;color:#6b7280;font-size:13px">Thank you for choosing Lakoh Sport.</p>
    </div>
  </div>`;
}

// Hantar notifikasi kepada seorang pelanggan (loceng + push, dan email jika diminta).
/**
 * Notify one customer. With `email`, the customer also gets the message by
 * email (only the first time for a given dedupe key).
 */
/**
 * FUNGSI: notifyCustomer
 * APA: Hantar notifikasi kepada SEORANG pelanggan melalui hingga tiga saluran:
 *   1. Loceng dalam laman (disimpan dalam jadual Notification).
 *   2. Notifikasi telefon (Web Push), jika pelanggan menghidupkannya.
 *   3. Email, jika options.email = true.
 * TIDAK PERNAH membaling ralat: kegagalan notifikasi hanya dicatat, supaya tidak membatalkan kerja utama (contoh bayaran).
 */
export async function notifyCustomer(
  customerId: number,
  input: NotificationInput,
  options: { email?: boolean; extraText?: string[]; extraHtml?: string } = {}
): Promise<void> {
  try {
    const created = await insert({ ...fields(input), customerId, dedupeKey: input.dedupeKey ? `${input.dedupeKey}:c` : null });
    if (created) void sendPush({ customerId }, pushMessage(input));
    if (!created || !options.email) return;

    const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { name: true, email: true } });
    if (!customer) return;
    const url = input.link ? `${frontendUrl()}${input.link}` : null;
    const sent = await sendEmail({
      to: customer.email,
      subject: `Lakoh Sport: ${input.title}`,
      text: [
        `Hi ${customer.name},`,
        "",
        input.body,
        ...(options.extraText?.length ? ["", ...options.extraText] : []),
        ...(url ? ["", `View details: ${url}`] : []),
        "",
        "Thank you for choosing Lakoh Sport.",
      ].join("\n"),
      html: emailHtml(customer.name, input, url, options.extraHtml),
    });
    if (!sent) console.error(`Notification email "${input.type}" failed for customer ${customerId}`);
  } catch (error) {
    console.error(`Customer notification "${input.type}" failed:`, error);
  }
}

// Hantar notifikasi kepada semua admin yang mempunyai peranan tertentu.
/** Notify every office user with one of these roles (default: Admins and Sales Admins, who both handle orders and bookings). */
/**
 * FUNGSI: notifyAdmins
 * APA: Hantar notifikasi loceng + telefon kepada semua staf dengan peranan tertentu (lalai: ADMIN dan SALES_ADMIN).
 * Contoh: pesanan, bayaran dan tempahan baru dihantar kepada kedua-dua peranan.
 * Setiap staf mendapat dedupeKey sendiri supaya tiada notifikasi berganda.
 */
export async function notifyAdmins(input: NotificationInput, roles: AdminRole[] = ["ADMIN", "SALES_ADMIN"]): Promise<void> {
  try {
    const admins = await prisma.admin.findMany({ where: { role: { in: roles } }, select: { id: true } });
    for (const admin of admins) {
      const created = await insert({ ...fields(input), adminId: admin.id, dedupeKey: input.dedupeKey ? `${input.dedupeKey}:a${admin.id}` : null });
      if (created) void sendPush({ adminId: admin.id }, pushMessage(input));
    }
  } catch (error) {
    console.error(`Admin notification "${input.type}" failed:`, error);
  }
}

/**
 * Phone notification only, without a new bell entry: for the next messages in a
 * chat whose earlier ones are still unread (the bell already shows the first).
 */
// FUNGSI: pushCustomer - notifikasi telefon sahaja (tanpa loceng baru) kepada seorang pelanggan.
export async function pushCustomer(customerId: number, input: NotificationInput): Promise<void> {
  await sendPush({ customerId }, pushMessage(input));
}

// FUNGSI: pushAdmins - notifikasi telefon sahaja (tanpa loceng baru) kepada semua staf dengan peranan tertentu.
export async function pushAdmins(input: NotificationInput, roles: AdminRole[] = ["ADMIN", "SALES_ADMIN"]): Promise<void> {
  try {
    const admins = await prisma.admin.findMany({ where: { role: { in: roles } }, select: { id: true } });
    await Promise.all(admins.map((admin) => sendPush({ adminId: admin.id }, pushMessage(input))));
  } catch (error) {
    console.error(`Admin push "${input.type}" failed:`, error);
  }
}
