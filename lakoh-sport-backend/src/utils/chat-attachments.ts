// Lampiran CHAT (gambar atau dokumen) - semak, simpan dan padam fail dengan selamat.
import crypto from "crypto";
import fs from "fs/promises";
import multer from "multer";
import path from "path";
import sharp, { type Metadata } from "sharp";
import type { Request, Response } from "express";

/**
 * Chat attachments: one image or document per message, up to 10 MB.
 * The content is checked (not just the name): images are decoded and
 * re-saved without their metadata (location etc.), documents must start with
 * the right signature. Files get a random name under uploads/chat and are
 * served with nosniff; documents download instead of opening (server.ts).
 */

export const CHAT_UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");
export const CHAT_MAX_BYTES = 10 * 1024 * 1024;

// Multer simpan fail dalam memori dahulu supaya kandungannya boleh disemak sebelum disimpan.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: CHAT_MAX_BYTES, files: 1, fields: 4 } }).single("file");

export type StoredAttachment = { url: string; name: string; type: string; size: number };

type Kind = { ext: string; type: string; check: (data: Buffer) => boolean };
const startsWith = (data: Buffer, ...bytes: number[]) => bytes.every((byte, index) => data[index] === byte);
const isText = (data: Buffer) => !data.subarray(0, 8192).includes(0);

// Senarai jenis dokumen yang dibenarkan dan cara menyemak 'tandatangan' fail itu.
const DOCUMENTS: Record<string, Kind> = {
  pdf: { ext: "pdf", type: "application/pdf", check: (d) => d.subarray(0, 5).toString("latin1") === "%PDF-" },
  docx: { ext: "docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", check: (d) => startsWith(d, 0x50, 0x4b, 0x03, 0x04) },
  xlsx: { ext: "xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", check: (d) => startsWith(d, 0x50, 0x4b, 0x03, 0x04) },
  pptx: { ext: "pptx", type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", check: (d) => startsWith(d, 0x50, 0x4b, 0x03, 0x04) },
  doc: { ext: "doc", type: "application/msword", check: (d) => startsWith(d, 0xd0, 0xcf, 0x11, 0xe0) },
  xls: { ext: "xls", type: "application/vnd.ms-excel", check: (d) => startsWith(d, 0xd0, 0xcf, 0x11, 0xe0) },
  ppt: { ext: "ppt", type: "application/vnd.ms-powerpoint", check: (d) => startsWith(d, 0xd0, 0xcf, 0x11, 0xe0) },
  zip: { ext: "zip", type: "application/zip", check: (d) => startsWith(d, 0x50, 0x4b, 0x03, 0x04) },
  txt: { ext: "txt", type: "text/plain", check: isText },
  csv: { ext: "csv", type: "text/csv", check: isText },
};

export const CHAT_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip";
const ACCEPTED_TEXT = "Images (PNG, JPG, WebP, GIF) or PDF, Word, Excel, PowerPoint, CSV, TXT and ZIP files";

class AttachmentError extends Error {}

/** A safe display name: no folders, no control characters, at most 120 characters. */
function cleanName(original: string, ext: string) {
  const base = path.basename(original).replace(/[\u0000-\u001f\u007f"\\/<>:|?*]+/g, "").trim();
  const stem = base.replace(/\.[^.]*$/, "").slice(0, 100) || "file";
  return `${stem}.${ext}`;
}

// Simpan satu fail: semak jenisnya, buang metadata gambar, beri nama rawak.
async function store(file: Express.Multer.File): Promise<StoredAttachment> {
  const data = file.buffer;
  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  let output: Buffer;
  let kind: { ext: string; type: string };

  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext) || file.mimetype.startsWith("image/")) {
    let metadata: Metadata;
    try {
      metadata = await sharp(data, { limitInputPixels: 50_000_000, animated: true }).metadata();
    } catch {
      throw new AttachmentError("This image is damaged or not a real image.");
    }
    const format = metadata.format;
    if (format === "gif") {
      output = data; // keep animation; GIFs carry no camera metadata
      kind = { ext: "gif", type: "image/gif" };
    } else if (format === "png" || format === "jpeg" || format === "webp") {
      // Re-save: applies the camera rotation and drops EXIF / GPS data.
      const image = sharp(data, { limitInputPixels: 50_000_000 }).rotate().resize(2560, 2560, { fit: "inside", withoutEnlargement: true });
      output = format === "png" ? await image.png().toBuffer() : format === "webp" ? await image.webp({ quality: 88 }).toBuffer() : await image.jpeg({ quality: 88 }).toBuffer();
      kind = { ext: format === "jpeg" ? "jpg" : format, type: `image/${format}` };
    } else {
      throw new AttachmentError(`This file type isn't supported. Send ${ACCEPTED_TEXT}.`);
    }
  } else {
    const document = DOCUMENTS[ext];
    if (!document) throw new AttachmentError(`This file type isn't supported. Send ${ACCEPTED_TEXT}.`);
    if (!document.check(data)) throw new AttachmentError(`This file doesn't look like a real .${ext} file.`);
    output = data;
    kind = document;
  }

  await fs.mkdir(CHAT_UPLOAD_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}.${kind.ext}`;
  await fs.writeFile(path.join(CHAT_UPLOAD_DIR, filename), output);
  return { url: `/uploads/chat/${filename}`, name: cleanName(file.originalname, kind.ext), type: kind.type, size: output.length };
}

/**
 * Reads an optional "file" field (multipart) and stores it. JSON requests pass
 * straight through. Resolves with the attachment, null, or sends a 400.
 */
export function readAttachment(req: Request, res: Response): Promise<StoredAttachment | null | undefined> {
  if (!req.is("multipart/form-data")) return Promise.resolve(null);
  return new Promise((resolve) => {
    upload(req, res, async (error: unknown) => {
      if (error) {
        const tooLarge = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE";
        res.status(400).json({ success: false, message: tooLarge ? "Files can be up to 10 MB." : "Unable to read the file. Please try again." });
        return resolve(undefined);
      }
      if (!req.file) return resolve(null);
      try {
        resolve(await store(req.file));
      } catch (err) {
        res.status(400).json({ success: false, message: err instanceof AttachmentError ? err.message : "Unable to save the file. Please try again." });
        resolve(undefined);
      }
    });
  });
}

/** Remove a stored attachment (only ever inside uploads/chat). */
export async function removeAttachment(url: string | null | undefined) {
  if (!url?.startsWith("/uploads/chat/")) return;
  await fs.unlink(path.join(CHAT_UPLOAD_DIR, path.basename(url))).catch(() => undefined);
}
