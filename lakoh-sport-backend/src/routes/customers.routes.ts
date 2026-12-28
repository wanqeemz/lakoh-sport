// ROUTE PELANGGAN (/api/customers): daftar, log masuk (termasuk Google/Facebook dan kod email),
// profil, gambar profil, tema dan kata laluan.
import { Router, type Request, type Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import fs from "fs/promises";
import multer from "multer";
import path from "path";
import sharp from "sharp";
import { z } from "zod";
import { newPasswordSchema } from "../utils/password-policy";

import { validate } from "../middleware/validate";
import { accountLimit, loginLimit, rateLimit } from "../middleware/rate-limit";

import { 
    registerCustomerSchema,
    loginCustomerSchema
} from "../schemas/customer.schema";

import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { generateToken } from "../utils/jwt";
import { escapeHtml } from "../utils/html";
import { fromTheme, themeBodySchema, toTheme, type Theme } from "../utils/theme";
import { sendEmail } from "../services/email.service";
import { createEmailCode, resendEmailCode, verifyEmailCode } from "../utils/email-codes";
import { socialConfig, SocialAuthError, verifyFacebookToken, verifyGoogleCredential, type SocialProfile } from "../utils/social-auth";
import {
  authenticate,
  AuthRequest,
} from "../middleware/auth";

// router: semua route akaun pelanggan, dipasang di /api/customers dalam server.ts.
const router = Router();

// PROFILE_SELECT: medan profil yang selamat dihantar ke pelayar. Hash kata laluan TIDAK PERNAH termasuk.
const PROFILE_SELECT = { id: true, name: true, email: true, phone: true, avatarUrl: true, createdAt: true } as const;

// Profile pictures: re-encoded to a 256 × 256 WebP square, so only clean image data is stored.
const AVATAR_DIR = path.join(process.cwd(), "uploads", "avatars");
const AVATAR_MAX_BYTES = 3 * 1024 * 1024;
const AVATAR_SIZE = 256;
/**
 * avatarUpload: penerima fail gambar profil (multer).
 * memoryStorage: fail disimpan dalam memori dahulu, disemak dan diproses oleh sharp, barulah ditulis ke cakera.
 * limits: had saiz fail dan hanya satu fail setiap permintaan.
 */
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) callback(null, true);
    else callback(new Error("ONLY_IMAGES"));
  },
}).single("file");

/** Delete a previous avatar file (only ever inside the avatars folder). */
/**
 * FUNGSI: removeAvatarFile
 * APA: Padam fail gambar profil lama apabila pelanggan menukar atau membuangnya.
 * KESELAMATAN: hanya fail di dalam folder /uploads/avatars/ boleh dipadam, jadi nilai pelik dalam pangkalan data
 *   tidak boleh digunakan untuk memadam fail lain di server.
 */
async function removeAvatarFile(fileUrl: string | null) {
  if (!fileUrl?.startsWith("/uploads/avatars/")) return;
  const file = path.join(AVATAR_DIR, path.basename(fileUrl));
  await fs.unlink(file).catch(() => undefined);
}

// GET /me: maklumat pelanggan yang sedang log masuk.
router.get(
  "/me",
  authenticate,
  async (req: AuthRequest, res) => {
     if (typeof req.customerId !== "number") {
  return res.status(401).json({
    success: false,
    message: "Authentication required",
  });
}

    try {
      const customer = await prisma.customer.findUnique({
        where: {
          id: req.customerId,
        },
        select: PROFILE_SELECT,
      });

     
      if (!customer) {
        return res.status(404).json({
          success: false,
          message: "Customer not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: customer,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch customer profile",
      });
    }
  }
);

// --- Sign in & sign up -------------------------------------------------------------
// Email + password (with an emailed code to confirm the address at sign-up, and
// optionally at every sign-in), Google and Facebook.

// SignedInCustomer: maklumat pelanggan yang diperlukan untuk membina jawapan log masuk.
type SignedInCustomer = { id: number; name: string; email: string; phone: string | null; avatarUrl: string | null; themePreference: Parameters<typeof toTheme>[0] };

// Bina respons log masuk (token JWT + maklumat pelanggan).
/**
 * FUNGSI: signedIn
 * APA: Bina jawapan "log masuk berjaya": maklumat profil asas + token JWT baru (generateToken).
 * Digunakan oleh SEMUA cara log masuk (email/kata laluan, kod email, Google, Facebook), supaya jawapannya seragam.
 */
function signedIn(customer: SignedInCustomer) {
  return {
    customer: {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      avatarUrl: customer.avatarUrl,
      theme: toTheme(customer.themePreference),
    },
    token: generateToken({ customerId: customer.id }),
  };
}

// otpLimit: had cubaan kod 6 digit, maksimum 10 setiap 15 minit (bersama had 5 cubaan setiap kod).
const otpLimit = rateLimit({ name: "otp", max: 10, windowMs: 15 * 60 * 1000, message: "Too many code attempts. Please wait 15 minutes and try again." });
// ticketSchema: tiket pengesahan mesti 64 aksara heksadesimal (32 bait rawak).
const ticketSchema = z.string().regex(/^[a-f0-9]{64}$/, "This verification has ended. Please start again.");
// codeSchema: badan permintaan semakan kod: tiket + kod tepat 6 digit.
const codeSchema = z.object({ ticket: ticketSchema, code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") }).strict();

// GET /api/customers/auth-config — which sign-in buttons the store can show.
// ROUTE: GET /api/customers/auth-config - butang log masuk sosial mana yang boleh dipaparkan (Google/Facebook, ikut tetapan server).
router.get("/auth-config", (_req, res) => res.json({ success: true, data: socialConfig() }));

// POST /login: log masuk dengan email dan kata laluan.
/**
 * ROUTE: POST /api/customers/login  (LOG MASUK EMAIL + KATA LALUAN)
 * PERLINDUNGAN: loginLimit (10 cubaan / 15 minit) dan semakan Zod.
 * LANGKAH:
 *   1. Cari pelanggan ikut email (huruf kecil).
 *   2. bcrypt.compare(): bandingkan kata laluan yang ditaip dengan hash yang disimpan.
 *   3. Mesej yang SAMA untuk "tiada akaun" dan "kata laluan salah", supaya orang tidak boleh mengetahui
 *      email mana yang berdaftar.
 *   4. Akaun tanpa kata laluan (daftar melalui Google) diberitahu untuk guna butang Google.
 *   5. Jika log masuk dua langkah dihidupkan: hantar kod ke email, dan pelanggan perlu sahkan di /login/verify.
 *   6. Jika tidak: terus pulangkan token (signedIn).
 */
router.post("/login", loginLimit, validate(loginCustomerSchema), async (req, res) => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const customer = await prisma.customer.findUnique({ where: { email: email.trim().toLowerCase() } });
    // Same answer for "no account" and "wrong password", so accounts can't be discovered.
    if (!customer || !customer.passwordHash || !(await bcrypt.compare(password, customer.passwordHash))) {
      if (customer && !customer.passwordHash) {
        return res.status(401).json({
          success: false,
          message: "This account signs in with Google or Facebook. Use that button, or choose Forgot password to set a password.",
        });
      }
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    if (customer.twoFactorEnabled) {
      const ticket = await createEmailCode({ purpose: "LOGIN", email: customer.email, name: customer.name, customerId: customer.id });
      if (!ticket) return res.status(503).json({ success: false, message: "We couldn't send your sign-in code. Please try again in a moment." });
      return res.json({ success: true, message: "Enter the code we emailed you", data: { otpRequired: true, verification: ticket } });
    }
    return res.json({ success: true, message: "Login successful", data: signedIn(customer) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to login" });
  }
});

// POST /api/customers/login/verify { ticket, code } — second step when two-step sign-in is on.
// ROUTE: POST /api/customers/login/verify - langkah kedua log masuk dua langkah: semak kod 6 digit, kemudian beri token.
router.post("/login/verify", otpLimit, validate(codeSchema), async (req, res) => {
  try {
    const result = await verifyEmailCode(req.body.ticket, req.body.code, "LOGIN");
    if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
    const customer = result.record.customerId ? await prisma.customer.findUnique({ where: { id: result.record.customerId } }) : null;
    if (!customer) return res.status(410).json({ success: false, message: "This account no longer exists." });
    return res.json({ success: true, message: "Login successful", data: signedIn(customer) });
  } catch (error) {
    console.error("Sign-in code check failed:", error);
    return res.status(500).json({ success: false, message: "Unable to check the code. Please try again." });
  }
});

// POST /api/customers/register — check the details and email a code; the account is made once the code matches.
/**
 * ROUTE: POST /api/customers/register  (DAFTAR AKAUN)
 * LANGKAH:
 *   1. Email sudah berdaftar -> 409.
 *   2. Kata laluan terus di-hash dengan bcrypt (kos 12). Kata laluan asal tidak disimpan di mana-mana.
 *   3. Butiran (nama, telefon, hash) disimpan SEMENTARA bersama kod email; AKAUN BELUM DICIPTA.
 *   4. Kod 6 digit dihantar ke email. Jawapan 202 = "diterima, tunggu pengesahan".
 * KENAPA: akaun hanya wujud selepas pemilik email membuktikan email itu miliknya.
 */
router.post("/register", accountLimit, validate(registerCustomerSchema), async (req, res) => {
  try {
    const { name, password, phone } = req.body as { name: string; password: string; phone?: string };
    const email = String(req.body.email).trim().toLowerCase();
    const existing = await prisma.customer.findUnique({ where: { email }, select: { id: true } });
    if (existing) return res.status(409).json({ success: false, message: "Email is already registered. Sign in instead, or use Forgot password." });

    const passwordHash = await bcrypt.hash(password, 12);
    const ticket = await createEmailCode({ purpose: "SIGNUP", email, name: name.trim(), payload: { name: name.trim(), phone: phone?.trim() || null, passwordHash } });
    if (!ticket) return res.status(503).json({ success: false, message: "We couldn't send the verification email. Please try again in a moment." });
    return res.status(202).json({ success: true, message: "We emailed you a 6-digit code", data: { verification: ticket } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: "Failed to register customer" });
  }
});

// POST /api/customers/register/verify { ticket, code } — create the account and sign in.
// ROUTE: POST /api/customers/register/verify - kod betul -> akaun dicipta dengan emailVerifiedAt, dan pelanggan terus log masuk (201).
router.post("/register/verify", otpLimit, validate(codeSchema), async (req, res) => {
  try {
    const result = await verifyEmailCode(req.body.ticket, req.body.code, "SIGNUP");
    if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
    const details = result.record.payload as { name: string; phone: string | null; passwordHash: string };
    const customer = await prisma.customer.create({
      data: { name: details.name, email: result.record.email, phone: details.phone, passwordHash: details.passwordHash, emailVerifiedAt: new Date() },
    });
    return res.status(201).json({ success: true, message: "Account created", data: signedIn(customer) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ success: false, message: "Email is already registered. Sign in instead." });
    }
    console.error("Sign-up code check failed:", error);
    return res.status(500).json({ success: false, message: "Unable to create your account. Please try again." });
  }
});

// POST /api/customers/email-code/resend { ticket } — a fresh code (sign-up or sign-in).
// ROUTE: POST /api/customers/email-code/resend - hantar kod baru (selepas tunggu 60 saat), untuk daftar atau log masuk.
router.post("/email-code/resend", otpLimit, validate(z.object({ ticket: ticketSchema }).strict()), async (req, res) => {
  try {
    const result = await resendEmailCode(req.body.ticket);
    if (!result.ok) return res.status(result.status).json({ success: false, message: result.message });
    return res.json({ success: true, message: "We sent a new code", data: { verification: result.data } });
  } catch (error) {
    console.error("Resend code failed:", error);
    return res.status(500).json({ success: false, message: "Unable to send a new code. Please try again." });
  }
});

/** Find the customer for a Google / Facebook profile: by provider id, then by email (linking it), else a new account. */
// Cari atau cipta akaun pelanggan dari profil Google/Facebook.
/**
 * FUNGSI: socialCustomer
 * APA: Cari atau cipta akaun pelanggan untuk log masuk Google/Facebook.
 * URUTAN:
 *   1. Akaun yang sudah dipautkan dengan id Google/Facebook ini -> guna terus.
 *   2. Akaun dengan email yang sama -> pautkan id sosial kepadanya.
 *      KESELAMATAN: jika email akaun itu BELUM PERNAH disahkan, mungkin orang lain mendaftar dengan email ini.
 *      Kata laluannya dibuang supaya hanya pemilik sebenar (yang disahkan oleh Google) boleh masuk.
 *   3. Tiada akaun -> cipta akaun baru tanpa kata laluan, email dianggap sudah disahkan oleh Google.
 */
async function socialCustomer(provider: "google" | "facebook", profile: SocialProfile) {
  const idField = provider === "google" ? "googleId" : "facebookId";
  const linked = await prisma.customer.findUnique({ where: provider === "google" ? { googleId: profile.id } : { facebookId: profile.id } });
  if (linked) return linked;
  const byEmail = await prisma.customer.findUnique({ where: { email: profile.email } });
  if (byEmail) {
    // The provider confirmed this email address, so it's the same person. If the
    // account's email was never confirmed, someone else may have signed up with
    // this address: drop that password (and two-step sign-in) so only the real
    // owner can get in. They can set a new password in Password & Security.
    const unconfirmed = !byEmail.emailVerifiedAt;
    return prisma.customer.update({
      where: { id: byEmail.id },
      data: { [idField]: profile.id, emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(), ...(unconfirmed ? { passwordHash: null, twoFactorEnabled: false } : {}) },
    });
  }
  return prisma.customer.create({ data: { name: profile.name.slice(0, 100), email: profile.email, passwordHash: null, emailVerifiedAt: new Date(), [idField]: profile.id } });
}

/**
 * FUNGSI: socialRoute
 * APA: Bina route log masuk sosial yang seragam untuk Google dan Facebook.
 * LANGKAH: semak token yang dihantar pelayar -> sahkan token itu terus dengan Google/Facebook (verify) ->
 *   socialCustomer() -> pulangkan token Lakoh Sport kita.
 * KENAPA DISAHKAN DI SERVER: pelayar boleh menghantar apa sahaja. Hanya profil yang disahkan oleh Google sendiri dipercayai.
 */
function socialRoute(provider: "google" | "facebook", field: "credential" | "accessToken", verify: (token: string) => Promise<SocialProfile>) {
  const schema = z.object({ [field]: z.string().min(10).max(5000) }).strict();
  return async (req: Request, res: Response) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Sign-in failed. Please try again." });
    try {
      const profile = await verify(String((parsed.data as Record<string, string>)[field]));
      const customer = await socialCustomer(provider, profile);
      return res.json({ success: true, message: "Login successful", data: signedIn(customer) });
    } catch (error) {
      if (error instanceof SocialAuthError) return res.status(error.status).json({ success: false, message: error.message });
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return res.status(409).json({ success: false, message: "This account is already linked to another sign-in. Please use your email and password." });
      }
      console.error(`${provider} sign-in failed:`, error);
      return res.status(500).json({ success: false, message: "Sign-in failed. Please try again." });
    }
  };
}

// POST /api/customers/auth/google { credential } and /auth/facebook { accessToken }.
// ROUTE: POST /api/customers/auth/google { credential } dan /auth/facebook { accessToken } - log masuk sosial.
router.post("/auth/google", loginLimit, socialRoute("google", "credential", verifyGoogleCredential));
router.post("/auth/facebook", loginLimit, socialRoute("facebook", "accessToken", verifyFacebookToken));

// GET /api/customers/me/security — password, two-step sign-in and linked accounts.
// ROUTE: GET /api/customers/me/security - status keselamatan akaun: ada kata laluan, dua langkah hidup, Google/Facebook dipautkan.
router.get("/me/security", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId }, select: { passwordHash: true, twoFactorEnabled: true, googleId: true, facebookId: true, email: true } });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    return res.json({
      success: true,
      data: { email: customer.email, hasPassword: Boolean(customer.passwordHash), twoFactorEnabled: customer.twoFactorEnabled, google: Boolean(customer.googleId), facebook: Boolean(customer.facebookId) },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load your security settings" });
  }
});

// PUT /api/customers/me/two-factor { enabled, currentPassword } — email code at every password sign-in.
// ROUTE: PUT /api/customers/me/two-factor - hidup/matikan log masuk dua langkah. Perlu kata laluan semasa untuk pengesahan.
router.put("/me/two-factor", authenticate, loginLimit, validate(z.object({ enabled: z.boolean(), currentPassword: z.string().min(1, "Enter your current password").max(1000) }).strict()), async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId }, select: { passwordHash: true } });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    if (!customer.passwordHash) return res.status(400).json({ success: false, message: "Set a password first: two-step sign-in protects password sign-ins." });
    if (!(await bcrypt.compare(req.body.currentPassword, customer.passwordHash))) return res.status(400).json({ success: false, message: "Current password is incorrect" });
    await prisma.customer.update({ where: { id: req.customerId }, data: { twoFactorEnabled: req.body.enabled } });
    return res.json({ success: true, message: req.body.enabled ? "Two-step sign-in is on" : "Two-step sign-in is off", data: { twoFactorEnabled: req.body.enabled } });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to update two-step sign-in" });
  }
});

// customerNameSchema dan customerPasswordSchema: peraturan untuk tukar nama dan tukar kata laluan.
const customerNameSchema = z.object({ name: z.string().trim().min(2, "Name must contain at least 2 characters").max(100) }).strict();
const customerPasswordSchema = z.object({
  currentPassword: z.string().max(1000).optional(),
  newPassword: newPasswordSchema,
}).strict();

// PATCH /me: kemas kini profil pelanggan (nama, telefon, alamat).
// ROUTE: PATCH /api/customers/me - tukar nama pelanggan.
router.patch("/me", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const body = customerNameSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const customer = await prisma.customer.update({ where: { id: req.customerId }, data: body.data, select: PROFILE_SELECT });
    return res.json({ success: true, data: customer });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return res.status(404).json({ success: false, message: "Customer not found" });
    return res.status(500).json({ success: false, message: "Unable to update your profile" });
  }
});
// GET / PUT /api/customers/me/theme — this customer's own light / dark theme.
// ROUTE: GET dan PUT /api/customers/me/theme - simpan pilihan light/dark mode pada akaun, supaya ia sama di semua peranti.
router.get("/me/theme", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId }, select: { themePreference: true } });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    return res.json({ success: true, data: { theme: toTheme(customer.themePreference) } });
  } catch (error) {
    console.error("Failed to fetch customer theme:", error);
    return res.status(500).json({ success: false, message: "Unable to load your theme" });
  }
});

router.put("/me/theme", authenticate, validate(themeBodySchema), async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const { theme } = req.body as { theme: Theme };
  try {
    await prisma.customer.update({ where: { id: req.customerId }, data: { themePreference: fromTheme(theme) } });
    return res.json({ success: true, data: { theme } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return res.status(404).json({ success: false, message: "Customer not found" });
    console.error("Failed to save customer theme:", error);
    return res.status(500).json({ success: false, message: "Unable to save your theme" });
  }
});

// POST /api/customers/me/avatar  (multipart: file) — set or replace the profile picture.
/**
 * ROUTE: POST /api/customers/me/avatar  (MUAT NAIK GAMBAR PROFIL)
 * LANGKAH: multer terima fail -> sharp buka fail untuk sahkan ia benar-benar gambar PNG/JPG/WebP (bukan sekadar
 *   nama fail) -> dipotong menjadi segi empat dan dikecilkan -> disimpan dengan nama rawak di uploads/avatars
 *   -> gambar lama dipadam.
 * KENAPA DIPROSES SEMULA: membuang data tersembunyi dalam fail dan mengelak fail yang menyamar sebagai gambar.
 */
router.post("/me/avatar", authenticate, (req: AuthRequest, res) => {
  avatarUpload(req, res, async (uploadError: unknown) => {
    if (uploadError) {
      const tooLarge = uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE";
      return res.status(400).json({
        success: false,
        message: tooLarge ? "Image is too large. Maximum size is 3MB." : "Only PNG, JPG and WebP images are accepted.",
      });
    }
    const customerId = req.customerId;
    if (typeof customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
    if (!req.file) return res.status(400).json({ success: false, message: "Please choose an image to upload." });

    let output: Buffer;
    try {
      const image = sharp(req.file.buffer, { limitInputPixels: 40_000_000, failOn: "error" });
      const metadata = await image.metadata();
      if (!["png", "jpeg", "webp"].includes(metadata.format ?? "")) {
        return res.status(400).json({ success: false, message: "Only PNG, JPG and WebP images are accepted." });
      }
      if (!metadata.width || !metadata.height || metadata.width < 64 || metadata.height < 64) {
        return res.status(400).json({ success: false, message: "Image is too small (minimum 64 × 64 pixels)." });
      }
      output = await image
        .rotate() // apply camera orientation from EXIF
        .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "attention" })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      return res.status(400).json({ success: false, message: "The image file is invalid or corrupted." });
    }

    try {
      const existing = await prisma.customer.findUnique({ where: { id: customerId }, select: { avatarUrl: true } });
      if (!existing) return res.status(404).json({ success: false, message: "Customer not found" });

      await fs.mkdir(AVATAR_DIR, { recursive: true });
      const filename = `${crypto.randomUUID()}.webp`;
      await fs.writeFile(path.join(AVATAR_DIR, filename), output);

      const customer = await prisma.customer.update({
        where: { id: customerId },
        data: { avatarUrl: `/uploads/avatars/${filename}` },
        select: PROFILE_SELECT,
      });
      await removeAvatarFile(existing.avatarUrl);
      return res.json({ success: true, data: customer });
    } catch (error) {
      console.error("Avatar upload failed:", error);
      return res.status(500).json({ success: false, message: "Unable to save your profile picture. Please try again." });
    }
  });
});

// DELETE /api/customers/me/avatar — back to initials.
// ROUTE: DELETE /api/customers/me/avatar - buang gambar profil (kembali kepada huruf awal nama).
router.delete("/me/avatar", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const existing = await prisma.customer.findUnique({ where: { id: req.customerId }, select: { avatarUrl: true } });
    if (!existing) return res.status(404).json({ success: false, message: "Customer not found" });
    const customer = await prisma.customer.update({ where: { id: req.customerId }, data: { avatarUrl: null }, select: PROFILE_SELECT });
    await removeAvatarFile(existing.avatarUrl);
    return res.json({ success: true, data: customer });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to remove your profile picture" });
  }
});

// --- Forgot password ---------------------------------------------------------
// RESET_MINUTES: pautan reset kata laluan sah selama 30 minit.
const RESET_MINUTES = 30;
// hashToken: SHA-256 bagi token reset. Pangkalan data hanya menyimpan hash, jadi pautan tidak boleh dibina semula daripada pangkalan data.
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address").max(191) }).strict();
const resetSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid"),
  password: newPasswordSchema,
}).strict();

// POST /api/customers/forgot-password — always the same answer, so it can't be used to find accounts.
/**
 * ROUTE: POST /api/customers/forgot-password  (LUPA KATA LALUAN)
 * LANGKAH:
 *   1. Jawapan SENTIASA sama ("jika akaun wujud, kami telah hantar pautan"), sama ada email berdaftar atau tidak,
 *      supaya route ini tidak boleh digunakan untuk mencari akaun.
 *   2. Jana token rawak 32 bait; pautan lama dibatalkan (hanya satu pautan aktif).
 *   3. Simpan hash token dengan masa tamat 30 minit, dan email pautan /reset-password?token=...
 */
router.post("/forgot-password", accountLimit, async (req, res) => {
  const body = forgotSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  const reply = { success: true, message: "If an account uses that email, we've sent a link to reset the password. Check your inbox." };
  try {
    const customer = await prisma.customer.findUnique({ where: { email: body.data.email }, select: { id: true, name: true, email: true } });
    if (!customer) return res.json(reply);

    const token = crypto.randomBytes(32).toString("hex");
    // One live link at a time: requesting a new one retires the old ones.
    await prisma.$transaction([
      prisma.passwordReset.deleteMany({ where: { customerId: customer.id } }),
      prisma.passwordReset.create({
        data: { customerId: customer.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60000) },
      }),
    ]);

    const frontend = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
    const link = `${frontend}/reset-password?token=${token}`;
    const sent = await sendEmail({
      to: customer.email,
      subject: "Reset your Lakoh Sport password",
      text: [
        `Hi ${customer.name},`,
        "",
        "We received a request to reset your Lakoh Sport password. Open this link to choose a new one:",
        link,
        "",
        `The link works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email.`,
      ].join("\n"),
      html: `
        <p>Hi ${escapeHtml(customer.name)},</p>
        <p>We received a request to reset your Lakoh Sport password.</p>
        <p><a href="${link}">Choose a new password</a></p>
        <p>The link works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email.</p>
      `,
    });
    if (!sent) console.error(`Password reset email failed for customer ${customer.id}`);
    return res.json(reply);
  } catch (error) {
    console.error("Forgot password failed:", error);
    return res.status(500).json({ success: false, message: "Unable to send the reset link. Please try again." });
  }
});

// POST /api/customers/reset-password — set a new password with the emailed link.
/**
 * ROUTE: POST /api/customers/reset-password  (TETAPKAN KATA LALUAN BARU)
 * LANGKAH (dalam transaksi): cari token melalui hash -> mesti belum dipakai dan belum tamat -> "tuntut" pautan
 *   dahulu (usedAt) supaya pautan yang sama tidak boleh dipakai dua kali -> simpan hash kata laluan baru ->
 *   padam pautan lain.
 */
router.post("/reset-password", accountLimit, async (req, res) => {
  const body = resetSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const done = await prisma.$transaction(async (tx) => {
      const reset = await tx.passwordReset.findUnique({ where: { tokenHash: hashToken(body.data.token) } });
      if (!reset || reset.usedAt || reset.expiresAt <= new Date()) return false;
      // Claim the link first, so two requests with the same link can't both succeed.
      const claimed = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
      if (!claimed.count) return false;
      await tx.customer.update({ where: { id: reset.customerId }, data: { passwordHash } });
      await tx.passwordReset.deleteMany({ where: { customerId: reset.customerId, id: { not: reset.id } } });
      return true;
    });
    if (!done) return res.status(400).json({ success: false, message: "This reset link has expired or was already used. Please request a new one." });
    return res.json({ success: true, message: "Your password has been reset. You can sign in now." });
  } catch (error) {
    console.error("Reset password failed:", error);
    return res.status(500).json({ success: false, message: "Unable to reset your password. Please try again." });
  }
});

// POST /me/password: tukar kata laluan (perlu kata laluan semasa).
/**
 * ROUTE: POST /api/customers/me/password  (TUKAR KATA LALUAN SEMASA LOG MASUK)
 * Mesti betulkan kata laluan semasa, dan kata laluan baru mesti berbeza.
 * updateMany dengan syarat hash lama: jika kata laluan berubah di tempat lain pada masa yang sama, permintaan ini ditolak (409).
 */
router.post("/me/password", authenticate, loginLimit, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const body = customerPasswordSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId } });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    if (customer.passwordHash) {
      if (!await bcrypt.compare(body.data.currentPassword ?? "", customer.passwordHash)) return res.status(400).json({ success: false, message: "Current password is incorrect" });
      if (await bcrypt.compare(body.data.newPassword, customer.passwordHash)) return res.status(400).json({ success: false, message: "Choose a different new password" });
    }
    const hash = await bcrypt.hash(body.data.newPassword, 12);
    const changed = await prisma.customer.updateMany({ where: { id: customer.id, passwordHash: customer.passwordHash }, data: { passwordHash: hash } });
    if (!changed.count) return res.status(409).json({ success: false, message: "Your account changed during this request. Please try again." });
    return res.json({ success: true, message: "Password updated successfully" });
  } catch { return res.status(500).json({ success: false, message: "Unable to change your password" }); }
});

export default router;