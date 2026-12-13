// ROUTE KOD PROMO: pelanggan semak kod semasa checkout, Office urus kod promo.
import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { rateLimit } from "../middleware/rate-limit";
import { Prisma, type PromoCode } from "../generated/prisma/client";
import { normalizePromoCode, PromoError, promoUsage, redeemPromo } from "../utils/promo";

/**
 * Promo codes.
 *   POST   /api/promo-codes/check        (customer: preview the discount on a cart)
 *   GET    /api/admin/promo-codes        (office: list with uses)
 *   POST   /api/admin/promo-codes        (office)
 *   PUT    /api/admin/promo-codes/:id    (office)
 *   DELETE /api/admin/promo-codes/:id    (office; only codes never used)
 * The discount on an order is always worked out again on the server when the order is placed.
 */

const promoJson = (promo: PromoCode, used = 0) => ({
  id: promo.id,
  code: promo.code,
  description: promo.description,
  type: promo.type,
  value: Number(promo.value),
  maxDiscount: promo.maxDiscount === null ? null : Number(promo.maxDiscount),
  minSubtotal: Number(promo.minSubtotal),
  startsAt: promo.startsAt,
  endsAt: promo.endsAt,
  usageLimit: promo.usageLimit,
  perCustomerLimit: promo.perCustomerLimit,
  isActive: promo.isActive,
  used,
  createdAt: promo.createdAt,
});

export const promoRouter = Router();

// Stop codes being guessed by trying many in a row.
const checkLimit = rateLimit({ name: "promo-check", windowMs: 15 * 60 * 1000, max: 20, message: "Too many promo code attempts. Please try again later." });

const checkSchema = z
  .object({
    code: z.string().trim().min(1, "Enter a promo code").max(40),
    subtotal: z.number().min(0).max(1_000_000),
  })
  .strict();

// POST /check: semak kod promo dan kira diskaun untuk troli pelanggan.
promoRouter.post("/check", authenticate, checkLimit, async (req: AuthRequest, res) => {
  const body = checkSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const { promo, discount } = await redeemPromo(prisma as unknown as Prisma.TransactionClient, {
      code: body.data.code,
      customerId: req.customerId!,
      subtotal: new Prisma.Decimal(body.data.subtotal).toDecimalPlaces(2),
      lock: false,
    });
    res.json({
      success: true,
      data: { code: promo.code, description: promo.description, type: promo.type, value: Number(promo.value), discount: Number(discount) },
    });
  } catch (error) {
    if (error instanceof PromoError) return res.status(400).json({ success: false, message: error.message });
    console.error(error);
    res.status(500).json({ success: false, message: "Unable to check the promo code" });
  }
});

// --- Office -----------------------------------------------------------------

// --- Route Office ---
export const adminPromoRouter = Router();
adminPromoRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));

const optionalDate = z
  .union([z.iso.datetime({ offset: true }), z.literal(""), z.null()])
  .optional()
  .transform((value) => (value ? new Date(value) : null));
const optionalCount = z
  .union([z.number().int().min(1).max(1_000_000), z.null()])
  .optional()
  .transform((value) => value ?? null);

const promoSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "Code needs at least 3 characters")
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, "Code can use letters, numbers, - and _ only")
      .transform(normalizePromoCode),
    description: z.string().trim().max(200).optional().transform((value) => value || null),
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.number().positive("Enter the discount").max(100_000).multipleOf(0.01, "Use at most 2 decimal places"),
    maxDiscount: z.union([z.number().positive().max(100_000).multipleOf(0.01), z.null()]).optional().transform((value) => value ?? null),
    minSubtotal: z.number().min(0).max(1_000_000).multipleOf(0.01).default(0),
    startsAt: optionalDate,
    endsAt: optionalDate,
    usageLimit: optionalCount,
    perCustomerLimit: optionalCount,
    isActive: z.boolean(),
  })
  .strict()
  .refine((value) => value.type !== "PERCENT" || value.value <= 100, { message: "A percentage can't be more than 100", path: ["value"] })
  .refine((value) => !value.startsAt || !value.endsAt || value.startsAt < value.endsAt, { message: "The end date must be after the start date", path: ["endsAt"] });

// GET: senarai kod promo beserta bilangan penggunaan.
adminPromoRouter.get("/", async (_req, res) => {
  try {
    const promos = await prisma.promoCode.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
    const usage = await promoUsage(prisma, promos.map((promo) => promo.id));
    res.json({ success: true, data: promos.map((promo) => promoJson(promo, usage.get(promo.id) ?? 0)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load promo codes" });
  }
});

function saveError(res: Response, error: unknown, fallback: string) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "Another promo already uses this code" });
    if (error.code === "P2025") return res.status(404).json({ success: false, message: "Promo code not found" });
  }
  console.error(error);
  return res.status(500).json({ success: false, message: fallback });
}

const toData = (value: z.infer<typeof promoSchema>) => ({
  ...value,
  maxDiscount: value.type === "PERCENT" ? value.maxDiscount : null,
});

// POST: cipta kod promo baru.
adminPromoRouter.post("/", async (req, res) => {
  const body = promoSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const promo = await prisma.promoCode.create({ data: toData(body.data) });
    res.status(201).json({ success: true, data: promoJson(promo) });
  } catch (error) {
    saveError(res, error, "Failed to create the promo code");
  }
});

// PUT: kemas kini kod promo (kod yang sudah digunakan tidak boleh ditukar nama).
adminPromoRouter.put("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid promo code" });
  const body = promoSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const current = await prisma.promoCode.findUnique({ where: { id } });
    if (!current) return res.status(404).json({ success: false, message: "Promo code not found" });
    const used = (await promoUsage(prisma, [id])).get(id) ?? 0;
    // Orders keep the code as typed; once used, the code itself can't change.
    if (used > 0 && body.data.code !== current.code) {
      return res.status(409).json({ success: false, message: "This code has been used on orders, so it can't be renamed. Create a new code instead." });
    }
    const promo = await prisma.promoCode.update({ where: { id }, data: toData(body.data) });
    res.json({ success: true, data: promoJson(promo, used) });
  } catch (error) {
    saveError(res, error, "Failed to update the promo code");
  }
});

// DELETE: padam kod promo (hanya jika belum digunakan dalam pesanan).
adminPromoRouter.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid promo code" });
  try {
    const orders = await prisma.order.count({ where: { promoCodeId: id } });
    if (orders > 0) {
      return res.status(409).json({ success: false, message: `Used on ${orders} order${orders === 1 ? "" : "s"}. Turn it off instead so the order history stays complete.` });
    }
    await prisma.promoCode.delete({ where: { id } });
    res.json({ success: true, message: "Promo code deleted" });
  } catch (error) {
    saveError(res, error, "Failed to delete the promo code");
  }
});
