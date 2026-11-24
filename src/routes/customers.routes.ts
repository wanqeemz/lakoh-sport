import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import fs from "fs/promises";
import multer from "multer";
import path from "path";
import sharp from "sharp";
import { z } from "zod";
import { newPasswordSchema } from "../utils/password-policy";

import { validate } from "../middleware/validate";
import { accountLimit, loginLimit } from "../middleware/rate-limit";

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
import {
  authenticate,
  AuthRequest,
} from "../middleware/auth";

const router = Router();

const PROFILE_SELECT = { id: true, name: true, email: true, phone: true, avatarUrl: true, createdAt: true } as const;

// Profile pictures: re-encoded to a 256 × 256 WebP square, so only clean image data is stored.
const AVATAR_DIR = path.join(process.cwd(), "uploads", "avatars");
const AVATAR_MAX_BYTES = 3 * 1024 * 1024;
const AVATAR_SIZE = 256;
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) callback(null, true);
    else callback(new Error("ONLY_IMAGES"));
  },
}).single("file");

/** Delete a previous avatar file (only ever inside the avatars folder). */
async function removeAvatarFile(fileUrl: string | null) {
  if (!fileUrl?.startsWith("/uploads/avatars/")) return;
  const file = path.join(AVATAR_DIR, path.basename(fileUrl));
  await fs.unlink(file).catch(() => undefined);
}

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

router.post(
  "/login",
  loginLimit,
  validate(loginCustomerSchema),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const customer = await prisma.customer.findUnique({
        where: {
          email,
        },
      });

      if (!customer) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const passwordMatch = await bcrypt.compare(
        password,
        customer.passwordHash
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const token = generateToken({
        customerId: customer.id,
      });

      return res.status(200).json({
        success: true,
        message: "Login successful",
        data: {
            customer: {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            avatarUrl: customer.avatarUrl,
            theme: toTheme(customer.themePreference),
            },
            token,
        },
      });

    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to login",
      });
    }
  }
);

router.post(
  "/register",
  accountLimit,
  validate(registerCustomerSchema),
  async (req, res) => {

    try {

        const { name, email, password, phone } = req.body;

        const passwordHash = await bcrypt.hash(password, 12);

        const customer = await prisma.customer.create({
        data: {
            name,
            email,
            passwordHash,
            phone,
        },
        });

        return res.status(201).json({
        success: true,
        message: "Customer registered successfully",
        data: {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
        },
        });

    } catch (error) {
      console.error(error);

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return res.status(409).json({
        success: false,
        message: "Email is already registered",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Failed to register customer",
      });
    }
  }
);

const customerNameSchema = z.object({ name: z.string().trim().min(2, "Name must contain at least 2 characters").max(100) }).strict();
const customerPasswordSchema = z.object({
  currentPassword: z.string().min(1).max(1000),
  newPassword: newPasswordSchema,
}).strict();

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
const RESET_MINUTES = 30;
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address").max(191) }).strict();
const resetSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid"),
  password: newPasswordSchema,
}).strict();

// POST /api/customers/forgot-password — always the same answer, so it can't be used to find accounts.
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

router.post("/me/password", authenticate, loginLimit, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const body = customerPasswordSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId } });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    if (!await bcrypt.compare(body.data.currentPassword, customer.passwordHash)) return res.status(400).json({ success: false, message: "Current password is incorrect" });
    if (await bcrypt.compare(body.data.newPassword, customer.passwordHash)) return res.status(400).json({ success: false, message: "Choose a different new password" });
    const hash = await bcrypt.hash(body.data.newPassword, 12);
    const changed = await prisma.customer.updateMany({ where: { id: customer.id, passwordHash: customer.passwordHash }, data: { passwordHash: hash } });
    if (!changed.count) return res.status(409).json({ success: false, message: "Your account changed during this request. Please try again." });
    return res.json({ success: true, message: "Password updated successfully" });
  } catch { return res.status(500).json({ success: false, message: "Unable to change your password" }); }
});

export default router;