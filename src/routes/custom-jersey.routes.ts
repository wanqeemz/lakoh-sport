// ROUTE JERSI CUSTOM (/api/custom-jersey): jadual harga dan muat naik gambar logo untuk designer.
import { Router } from "express";
import multer from "multer";
import sharp from "sharp";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { CUSTOM_JERSEY_PRICE_TIERS } from "../utils/custom-jersey";

/**
 * Customer uploads for self-designed jerseys.
 *   POST /api/custom-jersey/uploads   (multipart: file, kind=ARTWORK|PREVIEW)
 *   GET  /api/custom-jersey/pricing
 */
export const customJerseyRouter = Router();

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_UPLOADS_PER_HOUR = 60;
const UPLOAD_DIR = path.join(process.cwd(), "uploads", "custom-jerseys");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype === "image/png" || file.mimetype === "image/jpeg") {
      callback(null, true);
    } else {
      callback(new Error("ONLY_PNG_JPG"));
    }
  },
}).single("file");

// GET /pricing: jadual harga ikut kuantiti.
customJerseyRouter.get("/pricing", (_req, res) => {
  res.json({ success: true, data: { tiers: CUSTOM_JERSEY_PRICE_TIERS } });
});

// POST /uploads: pelanggan muat naik gambar/logo untuk diletak pada jersi.
customJerseyRouter.post("/uploads", authenticate, (req: AuthRequest, res) => {
  upload(req, res, async (uploadError: unknown) => {
    if (uploadError) {
      const tooLarge =
        uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE";
      return res.status(400).json({
        success: false,
        message: tooLarge
          ? "File is too large. Maximum size is 5MB."
          : "Only PNG and JPG images are accepted.",
      });
    }

    const customerId = req.customerId;
    if (typeof customerId !== "number") {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please choose an image to upload." });
    }

    const kind = req.body?.kind === "PREVIEW" ? "PREVIEW" : "ARTWORK";

    try {
      const recent = await prisma.customJerseyUpload.count({
        where: { customerId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
      });
      if (recent >= MAX_UPLOADS_PER_HOUR) {
        return res.status(429).json({
          success: false,
          message: "Too many uploads. Please wait a while and try again.",
        });
      }

      // Check the real file content, not just the declared type, then re-encode
      // so only clean image data is stored.
      let output: Buffer;
      let format: "png" | "jpeg";
      let width: number;
      let height: number;

      try {
        const image = sharp(req.file.buffer, { limitInputPixels: 40_000_000, failOn: "error" });
        const metadata = await image.metadata();

        if (metadata.format !== "png" && metadata.format !== "jpeg") {
          return res.status(400).json({ success: false, message: "Only PNG and JPG images are accepted." });
        }
        if (!metadata.width || !metadata.height || metadata.width < 32 || metadata.height < 32) {
          return res.status(400).json({ success: false, message: "Image is too small (minimum 32 × 32 pixels)." });
        }

        format = metadata.format;
        const pipeline = image.rotate(); // apply camera orientation from EXIF
        const result =
          format === "png"
            ? await pipeline.png().toBuffer({ resolveWithObject: true })
            : await pipeline.jpeg({ quality: 95 }).toBuffer({ resolveWithObject: true });

        output = result.data;
        width = result.info.width;
        height = result.info.height;
      } catch {
        return res.status(400).json({ success: false, message: "The image file is invalid or corrupted." });
      }

      await fs.mkdir(UPLOAD_DIR, { recursive: true });
      const filename = `${crypto.randomUUID()}.${format === "png" ? "png" : "jpg"}`;
      await fs.writeFile(path.join(UPLOAD_DIR, filename), output);

      const originalName =
        path.basename(req.file.originalname || "image").replace(/[^\w.\- ()]/g, "_").slice(0, 200) || "image";

      const saved = await prisma.customJerseyUpload.create({
        data: {
          customerId,
          kind,
          fileUrl: `/uploads/custom-jerseys/${filename}`,
          originalName,
          mimeType: format === "png" ? "image/png" : "image/jpeg",
          width,
          height,
          sizeBytes: output.length,
        },
        select: { id: true, kind: true, fileUrl: true, originalName: true, width: true, height: true },
      });

      return res.status(201).json({ success: true, data: saved });
    } catch (error) {
      console.error("Custom jersey upload failed:", error);
      return res.status(500).json({ success: false, message: "Unable to upload image. Please try again." });
    }
  });
});
