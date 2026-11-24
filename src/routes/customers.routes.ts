import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import fs from "fs/promises";
import multer from "multer";
import path from "path";
import sharp from "sharp";
import { z } from "zod";

import { validate } from "../middleware/validate";

import { 
    registerCustomerSchema,
    loginCustomerSchema
} from "../schemas/customer.schema";

import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { generateToken } from "../utils/jwt";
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
  newPassword: z.string().min(8, "Use at least 8 characters").refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password must not exceed 72 UTF-8 bytes"),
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

router.post("/me/password", authenticate, async (req: AuthRequest, res) => {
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