// KOD EMAIL 6 digit (OTP) untuk pengesahan pendaftaran dan log masuk dua langkah.
import crypto from "crypto";

import prisma from "../config/prisma";
import type { EmailCodePurpose, Prisma } from "../generated/prisma/client";
import { sendEmail } from "../services/email.service";
import { escapeHtml } from "./html";

/**
 * 6-digit email codes (OTP) for sign-up verification and two-step sign-in.
 *
 * The browser keeps a random "ticket" for the verification; the database only
 * has its SHA-256 and an HMAC of the code, so neither can be read back. A code
 * lasts 10 minutes, allows 5 wrong tries, and a new one can be sent after 60 s.
 */

// Kod sah 10 minit, maksimum 5 cubaan salah, boleh hantar semula selepas 60 saat.
export const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const secret = () => process.env.JWT_SECRET || "lakoh-email-codes";
const codeHash = (ticket: string, code: string) => crypto.createHmac("sha256", secret()).update(`${ticket}:${code}`).digest("hex");
const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

/** "wa***@gmail.com" for showing where the code went. */
export function maskEmail(email: string) {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(6, user.length - 2)))}@${domain}`;
}

const SUBJECT: Record<EmailCodePurpose, string> = {
  SIGNUP: "Your Lakoh Sport verification code",
  LOGIN: "Your Lakoh Sport sign-in code",
};
const REASON: Record<EmailCodePurpose, string> = {
  SIGNUP: "Use this code to confirm your email and finish creating your Lakoh Sport account.",
  LOGIN: "Use this code to finish signing in to your Lakoh Sport account.",
};

// Hantar email yang mengandungi kod kepada pelanggan.
async function emailCode(purpose: EmailCodePurpose, email: string, name: string, code: string) {
  const sent = await sendEmail({
    to: email,
    subject: `${code} · ${SUBJECT[purpose]}`,
    text: [`Hi ${name},`, "", REASON[purpose], "", `Code: ${code}`, "", `It expires in ${CODE_MINUTES} minutes. If this wasn't you, ignore this email and nobody can use it.`].join("\n"),
    html: `
      <p>Hi ${escapeHtml(name)},</p>
      <p>${REASON[purpose]}</p>
      <p style="font-size:28px;font-weight:700;letter-spacing:8px;margin:16px 0">${code}</p>
      <p>It expires in ${CODE_MINUTES} minutes. If this wasn't you, ignore this email and nobody can use it.</p>
    `,
  });
  // Without email set up (local development) the code is shown in the server log instead.
  if (!sent && process.env.NODE_ENV !== "production") console.warn(`[email code] ${purpose} code for ${email}: ${code}`);
  return sent || process.env.NODE_ENV !== "production";
}

export type CodeTicket = { ticket: string; email: string; expiresAt: Date; resendAt: Date };

// Cipta kod baru dan hantar ke email (kod lama untuk tujuan sama dibatalkan).
/** Start a verification: replaces any earlier unused code for the same email and purpose. */
export async function createEmailCode(input: {
  purpose: EmailCodePurpose;
  email: string;
  name: string;
  payload?: Prisma.InputJsonValue;
  customerId?: number;
}): Promise<CodeTicket | null> {
  const ticket = crypto.randomBytes(32).toString("hex");
  const code = newCode();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CODE_MINUTES * 60_000);
  await prisma.$transaction([
    prisma.emailCode.deleteMany({ where: { email: input.email, purpose: input.purpose, usedAt: null } }),
    prisma.emailCode.create({
      data: {
        ticketHash: sha256(ticket),
        purpose: input.purpose,
        email: input.email,
        codeHash: codeHash(ticket, code),
        ...(input.payload === undefined ? {} : { payload: input.payload }),
        ...(input.customerId === undefined ? {} : { customerId: input.customerId }),
        sentAt: now,
        expiresAt,
      },
    }),
  ]);
  if (!(await emailCode(input.purpose, input.email, input.name, code))) return null;
  return { ticket, email: maskEmail(input.email), expiresAt, resendAt: new Date(now.getTime() + RESEND_SECONDS * 1000) };
}

type CheckResult =
  | { ok: true; record: { id: number; email: string; payload: Prisma.JsonValue; customerId: number | null } }
  | { ok: false; status: number; message: string };

// Semak kod yang dimasukkan pelanggan; jika betul, kod itu terus dianggap digunakan.
/** Check a code. On success the code is used up (it can't be used twice). */
export async function verifyEmailCode(ticket: string, code: string, purpose: EmailCodePurpose): Promise<CheckResult> {
  const record = await prisma.emailCode.findUnique({ where: { ticketHash: sha256(ticket) } });
  const expired = { ok: false as const, status: 410, message: "This code has expired. Request a new one." };
  if (!record || record.purpose !== purpose || record.usedAt) return expired;
  if (record.expiresAt <= new Date() || record.attempts >= MAX_ATTEMPTS) return expired;

  const expected = Buffer.from(record.codeHash, "hex");
  const given = Buffer.from(codeHash(ticket, code), "hex");
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    const updated = await prisma.emailCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } }, select: { attempts: true } });
    const left = MAX_ATTEMPTS - updated.attempts;
    return left > 0
      ? { ok: false, status: 400, message: `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` }
      : { ok: false, status: 410, message: "Too many wrong codes. Request a new one." };
  }
  // Claim it, so two requests with the same code can't both succeed.
  const claimed = await prisma.emailCode.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!claimed.count) return expired;
  return { ok: true, record: { id: record.id, email: record.email, payload: record.payload, customerId: record.customerId } };
}

// Hantar semula kod baru untuk pengesahan yang sama.
/** Send a fresh code for the same verification (after the 60 s wait). */
export async function resendEmailCode(ticket: string): Promise<{ ok: true; data: CodeTicket } | { ok: false; status: number; message: string }> {
  const record = await prisma.emailCode.findUnique({ where: { ticketHash: sha256(ticket) } });
  if (!record || record.usedAt) return { ok: false, status: 410, message: "This verification has ended. Please start again." };
  const wait = Math.ceil((record.sentAt.getTime() + RESEND_SECONDS * 1000 - Date.now()) / 1000);
  if (wait > 0) return { ok: false, status: 429, message: `Please wait ${wait} seconds before asking for a new code.` };

  const code = newCode();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CODE_MINUTES * 60_000);
  await prisma.emailCode.update({ where: { id: record.id }, data: { codeHash: codeHash(ticket, code), attempts: 0, sentAt: now, expiresAt } });
  const payload = record.payload as { name?: string } | null;
  const name =
    payload?.name ?? (record.customerId ? (await prisma.customer.findUnique({ where: { id: record.customerId }, select: { name: true } }))?.name : null) ?? "there";
  if (!(await emailCode(record.purpose, record.email, name, code))) return { ok: false, status: 503, message: "We couldn't send the email. Please try again in a moment." };
  return { ok: true, data: { ticket, email: maskEmail(record.email), expiresAt, resendAt: new Date(now.getTime() + RESEND_SECONDS * 1000) } };
}
