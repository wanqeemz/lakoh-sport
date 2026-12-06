// Muat naik GAMBAR dan VIDEO untuk galeri produk dan ulasan pelanggan (dengan semakan keselamatan).
import crypto from "crypto";
import fs from "fs/promises";
import multer from "multer";
import path from "path";
import sharp from "sharp";
import type { Request, Response } from "express";

/**
 * Photo and video uploads for product galleries and customer reviews.
 * One file per request. The content is checked, not only the name:
 *   - photos (JPG, PNG, WebP) are decoded and saved again, which applies the
 *     camera rotation and drops EXIF / GPS data;
 *   - videos (MP4, MOV, WebM) must start with the right file signature.
 * Files get a random name in their folder under /uploads (served with nosniff).
 */

export const MEDIA_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const MEDIA_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";

const VIDEO_EXT = /\.(mp4|mov|webm)$/i;
/** True when a stored media url is a video (by its extension). */
export const isVideoUrl = (url: string) => VIDEO_EXT.test(url);

export type StoredMedia = { url: string; kind: "image" | "video"; size: number };

class MediaError extends Error {}

// Multer: terima satu fail dalam memori, had saiz video 50 MB.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MEDIA_VIDEO_MAX_BYTES, files: 1, fields: 2 },
}).single("file");

// Kenal pasti jenis video (MP4/MOV/WebM) dari bait awal fail.
function videoKind(data: Buffer): { ext: string } | null {
  if (data.length > 12 && data.subarray(4, 8).toString("latin1") === "ftyp") {
    const brand = data.subarray(8, 12).toString("latin1");
    return { ext: brand === "qt  " ? "mov" : "mp4" };
  }
  if (data[0] === 0x1a && data[1] === 0x45 && data[2] === 0xdf && data[3] === 0xa3) return { ext: "webm" };
  return null;
}

// Simpan fail: gambar diproses semula (buang data GPS/EXIF), video disemak dahulu.
async function save(file: Express.Multer.File, folder: string, prefix: string): Promise<StoredMedia> {
  const data = file.buffer;
  if (!data.length) throw new MediaError("The file is empty.");
  const name = `${prefix}${crypto.randomUUID()}`;
  const dir = path.join(process.cwd(), "uploads", folder);
  await fs.mkdir(dir, { recursive: true });

  const video = videoKind(data);
  if (video) {
    const filename = `${name}.${video.ext}`;
    await fs.writeFile(path.join(dir, filename), data);
    return { url: `/uploads/${folder}/${filename}`, kind: "video", size: data.length };
  }

  if (data.length > MEDIA_IMAGE_MAX_BYTES) throw new MediaError("Photos can be up to 10 MB.");
  let format: string | undefined;
  try {
    format = (await sharp(data, { limitInputPixels: 50_000_000 }).metadata()).format;
  } catch {
    throw new MediaError("This file isn't a supported photo or video. Use JPG, PNG, WebP, MP4, MOV or WebM.");
  }
  if (format !== "jpeg" && format !== "png" && format !== "webp") {
    throw new MediaError("This file isn't a supported photo or video. Use JPG, PNG, WebP, MP4, MOV or WebM.");
  }
  const image = sharp(data, { limitInputPixels: 50_000_000 }).rotate().resize(2000, 2000, { fit: "inside", withoutEnlargement: true });
  const output = format === "png" ? await image.png().toBuffer() : format === "webp" ? await image.webp({ quality: 88 }).toBuffer() : await image.jpeg({ quality: 88 }).toBuffer();
  const filename = `${name}.${format === "jpeg" ? "jpg" : format}`;
  await fs.writeFile(path.join(dir, filename), output);
  return { url: `/uploads/${folder}/${filename}`, kind: "image", size: output.length };
}

/**
 * Read one "file" field from a multipart request and store it in
 * uploads/<folder>. Sends the error response itself and returns null when the
 * file is missing or not allowed.
 */
export function readMediaUpload(req: Request, res: Response, folder: string, prefix = ""): Promise<StoredMedia | null> {
  return new Promise((resolve) => {
    upload(req, res, async (error: unknown) => {
      if (error) {
        const tooBig = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE";
        res.status(400).json({ success: false, message: tooBig ? "Videos can be up to 50 MB and photos up to 10 MB." : "Upload one photo or video at a time." });
        return resolve(null);
      }
      if (!req.file) {
        res.status(400).json({ success: false, message: "Choose a photo or video to upload." });
        return resolve(null);
      }
      try {
        resolve(await save(req.file, folder, prefix));
      } catch (failure) {
        const message = failure instanceof MediaError ? failure.message : "Unable to save the file. Please try again.";
        if (!(failure instanceof MediaError)) console.error("Media upload failed:", failure);
        res.status(400).json({ success: false, message });
        resolve(null);
      }
    });
  });
}

/** Delete a stored media file (only inside uploads/<folder>). Never throws. */
export async function deleteMediaFile(url: string | null | undefined, folder: string) {
  if (!url || !url.startsWith(`/uploads/${folder}/`)) return;
  const filename = path.basename(url);
  if (!/^[\w.-]+$/.test(filename)) return;
  try {
    await fs.unlink(path.join(process.cwd(), "uploads", folder, filename));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("Failed to delete media file:", error);
  }
}

/** Whether a stored media file is really there. */
export async function mediaFileExists(url: string, folder: string) {
  if (!url.startsWith(`/uploads/${folder}/`)) return false;
  const filename = path.basename(url);
  if (!/^[\w.-]+$/.test(filename)) return false;
  try {
    return (await fs.stat(path.join(process.cwd(), "uploads", folder, filename))).isFile();
  } catch {
    return false;
  }
}
