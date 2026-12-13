// ROUTE SAIZ: senarai saiz yang dijual, dan Office boleh tambah/padam saiz.
import { Router } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { BUILT_IN_SIZES, SIZE_CODE, clearSizeCache, isKidsSize, listSizes } from "../utils/sizes";

/**
 * Product sizes.
 *   GET    /api/sizes               every size, in shop order
 *   POST   /api/admin/sizes {code}  add a size (adult e.g. "3XL", kids age e.g. "16Y")
 *   DELETE /api/admin/sizes/:code   remove an added size that no product uses
 */

async function sizesJson() {
  const custom = new Set((await prisma.productSize.findMany({ select: { code: true } })).map((row) => row.code));
  return (await listSizes()).map((code) => ({ code, kids: isKidsSize(code), builtIn: BUILT_IN_SIZES.includes(code), custom: custom.has(code) }));
}

export const sizesRouter = Router();
// GET: senarai saiz.
sizesRouter.get("/", async (_req, res) => {
  try {
    return res.json({ success: true, data: await sizesJson() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load the sizes" });
  }
});

export const adminSizesRouter = Router();
adminSizesRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

const addSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase().replace(/\s+/g, ""))
      .pipe(z.string().regex(SIZE_CODE, "Use up to 5 letters or numbers, e.g. 3XL or 16Y").refine((value) => value !== "FREE", "Free size is already there")),
  })
  .strict();

// POST: Office tambah saiz baru (contoh 3XL).
adminSizesRouter.post("/", async (req, res) => {
  const body = addSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message ?? "Invalid size" });
  const code = body.data.code;
  try {
    if ((await listSizes()).includes(code)) return res.status(409).json({ success: false, message: `${code} is already in the list.` });
    await prisma.productSize.create({ data: { code } });
    clearSizeCache();
    return res.status(201).json({ success: true, message: `${code} added. Tick it on the products that come in this size.`, data: await sizesJson() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to add the size" });
  }
});

// DELETE: Office padam saiz tambahan.
adminSizesRouter.delete("/:code", async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  try {
    if (BUILT_IN_SIZES.includes(code)) return res.status(400).json({ success: false, message: "Built-in sizes can't be removed." });
    const used = await prisma.productVariant.count({ where: { size: code } });
    if (used) return res.status(409).json({ success: false, message: `${code} is used by ${used} product${used > 1 ? "s" : ""}. Untick it on those products first.` });
    await prisma.productSize.deleteMany({ where: { code } });
    clearSizeCache();
    return res.json({ success: true, message: `${code} removed.`, data: await sizesJson() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to remove the size" });
  }
});
