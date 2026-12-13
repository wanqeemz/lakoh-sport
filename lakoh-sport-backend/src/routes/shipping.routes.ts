// ROUTE PENGHANTARAN: kadar penghantaran, sebut harga di checkout, dan tetapan di Office.
import { Router } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { categoryGrams, getShippingSettings, parcelGrams, shippingQuote, ZONE_LABELS } from "../utils/shipping";
import { CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER, customJerseyUnitPrice } from "../utils/custom-jersey";
import { Prisma, type ShippingSettings } from "../generated/prisma/client";
import { activeFabrics } from "../utils/fabrics";

/**
 * Delivery rates.
 *   GET  /api/shipping/rates          (public: rate card)
 *   POST /api/shipping/quote          (public: the fee for a cart, shown at checkout)
 *   GET /api/admin/shipping-settings  (admin)
 *   PUT /api/admin/shipping-settings  (admin)
 */

function toJson(settings: ShippingSettings) {
  return {
    westFirstKg: Number(settings.westFirstKg),
    westExtraKg: Number(settings.westExtraKg),
    eastFirstKg: Number(settings.eastFirstKg),
    eastExtraKg: Number(settings.eastExtraKg),
    freeShippingMin: settings.freeShippingMin === null ? null : Number(settings.freeShippingMin),
    packagingGrams: settings.packagingGrams,
    jerseyGrams: settings.jerseyGrams,
    pantsGrams: settings.pantsGrams,
    socksGrams: settings.socksGrams,
    accessoryGrams: settings.accessoryGrams,
    customJerseyGrams: settings.customJerseyGrams,
    updatedAt: settings.updatedAt,
  };
}

export const shippingRouter = Router();

// GET /rates: kadar penghantaran setiap zon.
shippingRouter.get("/rates", async (_req, res) => {
  try {
    const settings = await getShippingSettings(prisma);
    res.json({ success: true, data: toJson(settings) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load delivery rates" });
  }
});

// The delivery charge for a cart, worked out exactly as placing the order would.
const quoteSchema = z
  .object({
    state: z.string().trim().min(2).max(100),
    products: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive().max(100) }).strict()).max(100),
    customJerseys: z.number().int().min(0).max(CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER),
    // Custom jerseys per fabric, for fabric surcharges in the items total.
    fabrics: z
      .array(z.object({ code: z.string().trim().min(1).max(40), quantity: z.number().int().positive().max(CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER) }).strict())
      .max(50)
      .optional(),
  })
  .strict();

// POST /quote: kira kos penghantaran untuk troli pelanggan.
shippingRouter.post("/quote", async (req, res) => {
  const body = quoteSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: "Invalid cart" });
  try {
    const { state, products: lines, customJerseys } = body.data;
    const settings = await getShippingSettings(prisma);
    const products = await prisma.product.findMany({
      where: { id: { in: [...new Set(lines.map((line) => line.productId))] } },
      select: { id: true, price: true, category: true },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    let subtotal = new Prisma.Decimal(0);
    let itemGrams = 0;
    for (const line of lines) {
      const product = byId.get(line.productId);
      if (!product) continue;
      subtotal = subtotal.plus(product.price.mul(line.quantity));
      itemGrams += categoryGrams(settings, product.category) * line.quantity;
    }
    if (customJerseys > 0) {
      subtotal = subtotal.plus(customJerseyUnitPrice(customJerseys).mul(customJerseys));
      itemGrams += settings.customJerseyGrams * customJerseys;
      const surcharges = new Map((await activeFabrics(prisma)).map((fabric) => [fabric.code, fabric.surcharge]));
      for (const line of body.data.fabrics ?? []) {
        subtotal = subtotal.plus((surcharges.get(line.code) ?? new Prisma.Decimal(0)).mul(line.quantity));
      }
    }
    const quote = shippingQuote(settings, { state, grams: parcelGrams(settings, itemGrams), subtotal });
    res.json({
      success: true,
      data: { zone: quote.zone, zoneLabel: ZONE_LABELS[quote.zone], grams: quote.grams, fee: Number(quote.fee), free: quote.free },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to work out delivery" });
  }
});

const money = z.number().min(0, "Cannot be negative").max(10000).multipleOf(0.01, "Use at most 2 decimal places");
const grams = z.number().int("Use whole grams").min(0).max(50000);

const settingsSchema = z
  .object({
    westFirstKg: money,
    westExtraKg: money,
    eastFirstKg: money,
    eastExtraKg: money,
    freeShippingMin: money.nullable(),
    packagingGrams: grams,
    jerseyGrams: grams,
    pantsGrams: grams,
    socksGrams: grams,
    accessoryGrams: grams,
    customJerseyGrams: grams,
  })
  .strict();

// --- Route Office: tetapan kadar penghantaran ---
export const adminShippingRouter = Router();
adminShippingRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));

adminShippingRouter.get("/", async (_req, res) => {
  try {
    res.json({ success: true, data: toJson(await getShippingSettings(prisma)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load delivery rates" });
  }
});

adminShippingRouter.put("/", async (req, res) => {
  const body = settingsSchema.safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ success: false, message: body.error.issues[0]?.message ?? "Invalid delivery rates", errors: body.error.issues });
  }
  try {
    const settings = await prisma.shippingSettings.upsert({
      where: { id: 1 },
      update: body.data,
      create: { id: 1, ...body.data },
    });
    res.json({ success: true, data: toJson(settings) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save delivery rates" });
  }
});
