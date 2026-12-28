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
// Tempoh sah kod: 10 minit. Selepas itu pelanggan perlu minta kod baru.
export const CODE_MINUTES = 10;
// Bilangan maksimum cubaan salah untuk satu kod: 5. Selepas itu kod dianggap tamat (elak orang meneka 1,000,000 kombinasi).
const MAX_ATTEMPTS = 5;
// Masa menunggu sebelum boleh minta kod baru: 60 saat (elak email dihantar bertalu-talu).
const RESEND_SECONDS = 60;

// sha256: tukar teks kepada cap jari (hash) sehala. Digunakan untuk 'tiket' supaya tiket sebenar tidak disimpan.
const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
// secret: kunci rahsia untuk HMAC kod. Guna JWT_SECRET server; nilai sandaran hanya untuk pembangunan tempatan.
const secret = () => process.env.JWT_SECRET || "lakoh-email-codes";
/**
 * codeHash: HMAC bagi "tiket:kod". Ini yang disimpan dalam pangkalan data, BUKAN kod 6 digit itu sendiri.
 * Walaupun seseorang dapat membaca pangkalan data, dia tidak dapat tahu kodnya.
 */
const codeHash = (ticket: string, code: string) => crypto.createHmac("sha256", secret()).update(`${ticket}:${code}`).digest("hex");
// newCode: jana kod 6 digit secara rawak yang selamat (crypto.randomInt), contoh 004219 (sifar di depan dikekalkan).
const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

/** "wa***@gmail.com" for showing where the code went. */
/**
 * FUNGSI: maskEmail
 * APA: Sembunyikan sebahagian email untuk dipaparkan, contoh "wa****@gmail.com".
 * KENAPA: skrin "kami telah hantar kod ke ..." tidak mendedahkan email penuh kepada orang yang melihat skrin.
 */
export function maskEmail(email: string) {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(6, user.length - 2)))}@${domain}`;
}

// SUBJECT dan REASON: tajuk dan ayat email ikut tujuan kod (SIGNUP = daftar akaun, LOGIN = log masuk dua langkah).
const SUBJECT: Record<EmailCodePurpose, string> = {
  SIGNUP: "Your Lakoh Sport verification code",
  LOGIN: "Your Lakoh Sport sign-in code",
};
const REASON: Record<EmailCodePurpose, string> = {
  SIGNUP: "Use this code to confirm your email and finish creating your Lakoh Sport account.",
  LOGIN: "Use this code to finish signing in to your Lakoh Sport account.",
};

// Hantar email yang mengandungi kod kepada pelanggan.
/**
 * FUNGSI: emailCode
 * APA: Hantar email yang mengandungi kod kepada pelanggan (versi teks biasa dan HTML).
 * INPUT: purpose (SIGNUP/LOGIN), email, nama pelanggan, kod.
 * OUTPUT: true jika berjaya dihantar.
 * NOTA KESELAMATAN: nama pelanggan dilalukan melalui escapeHtml supaya tiada kod HTML jahat dalam email.
 * PEMBANGUNAN TEMPATAN: jika email belum disediakan, kod ditulis dalam log server supaya masih boleh diuji.
 *   Di server sebenar (production) ini tidak berlaku.
 */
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

/**
 * CodeTicket: apa yang dihantar balik ke pelayar selepas kod dihantar:
 *   ticket (rahsia rawak yang dipegang pelayar), email bertopeng, masa tamat, dan masa boleh hantar semula.
 */
export type CodeTicket = { ticket: string; email: string; expiresAt: Date; resendAt: Date };

// Cipta kod baru dan hantar ke email (kod lama untuk tujuan sama dibatalkan).
/** Start a verification: replaces any earlier unused code for the same email and purpose. */
/**
 * FUNGSI: createEmailCode
 * APA: Mula satu pengesahan email: cipta kod baru dan hantar ke email pelanggan.
 * INPUT:
 *   - purpose: SIGNUP atau LOGIN.
 *   - email, name: penerima.
 *   - payload (pilihan): data yang perlu disimpan sementara, contoh butiran pendaftaran
 *     yang hanya disimpan sebagai akaun selepas kod disahkan.
 *   - customerId (pilihan): untuk log masuk dua langkah akaun sedia ada.
 * OUTPUT: CodeTicket, atau null jika email gagal dihantar.
 * LANGKAH:
 *   1. Jana tiket rawak 32 bait dan kod 6 digit.
 *   2. Dalam satu transaksi: padam kod lama yang belum dipakai untuk email + tujuan yang sama,
 *      kemudian simpan rekod baru (hash tiket, HMAC kod, masa tamat).
 *   3. Hantar email. Tiket asal hanya diberi kepada pelayar; pangkalan data hanya ada hash-nya.
 */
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

// CheckResult: keputusan semakan kod. Berjaya (bersama rekod) atau gagal (bersama kod status HTTP dan mesej).
type CheckResult =
  | { ok: true; record: { id: number; email: string; payload: Prisma.JsonValue; customerId: number | null } }
  | { ok: false; status: number; message: string };

// Semak kod yang dimasukkan pelanggan; jika betul, kod itu terus dianggap digunakan.
/** Check a code. On success the code is used up (it can't be used twice). */
/**
 * FUNGSI: verifyEmailCode
 * APA: Semak kod 6 digit yang ditaip pelanggan.
 * INPUT: ticket (dari pelayar), code (6 digit), purpose.
 * OUTPUT: { ok: true, record } jika betul; jika salah, { ok: false, status, message }.
 * LANGKAH:
 *   1. Cari rekod melalui hash tiket. Tiada, tujuan berbeza, atau sudah dipakai -> "expired".
 *   2. Sudah lepas 10 minit, atau sudah 5 cubaan salah -> "expired".
 *   3. Bandingkan HMAC dengan timingSafeEqual. Fungsi ini mengambil masa yang sama sama ada
 *      betul atau salah, jadi penyerang tidak boleh meneka kod dengan mengukur masa jawapan.
 *   4. Salah: tambah bilangan cubaan dan beritahu baki cubaan.
 *   5. Betul: tandakan "sudah dipakai" dengan syarat usedAt masih kosong. Jika dua permintaan
 *      menghantar kod yang sama serentak, hanya satu berjaya (kod tidak boleh dipakai dua kali).
 */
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
/**
 * FUNGSI: resendEmailCode
 * APA: Hantar kod BARU untuk pengesahan yang sama (butang "Resend code").
 * INPUT: ticket.
 * OUTPUT: CodeTicket baru, atau ralat (sudah tamat, perlu tunggu, atau email gagal).
 * PERATURAN:
 *   - Mesti tunggu 60 saat sejak kod terakhir dihantar (status 429 jika belum).
 *   - Kod baru menggantikan kod lama, bilangan cubaan diset semula ke 0, dan masa tamat 10 minit dikira semula.
 *   - Nama untuk email diambil dari data pendaftaran, atau dari akaun pelanggan, atau "there".
 */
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
