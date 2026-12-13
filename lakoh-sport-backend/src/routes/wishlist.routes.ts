// ROUTE WISHLIST dan 'NOTIFY ME' (makluman stok kembali).
import { Router } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";

/**
 * Wishlist (heart on products, Profile › Wishlist):
 *   GET    /api/wishlist               the customer's saved products, newest first
 *   GET    /api/wishlist/ids           just the product IDs (to fill the hearts)
 *   PUT    /api/wishlist/:productId    add
 *   DELETE /api/wishlist/:productId    remove
 *
 * Back-in-stock alerts ("Notify me" on a sold-out size; sent by the scheduler):
 *   GET    /api/stock-alerts?productId=  the sizes this customer is waiting for
 *   POST   /api/stock-alerts             { productId, color, size }
 *   DELETE /api/stock-alerts?productId=&color=&size=
 */
export const wishlistRouter = Router();
export const stockAlertsRouter = Router();
wishlistRouter.use(authenticate);
stockAlertsRouter.use(authenticate);

export const MAX_WISHLIST = 200;
const MAX_WAITING_ALERTS = 50;

const limit = rateLimit({ name: "wishlist", windowMs: 60 * 1000, max: 60, message: "Too many changes at once. Please wait a moment." });

function productIdOf(value: unknown) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// --- Wishlist ---------------------------------------------------------------------

// GET: senarai produk dalam wishlist pelanggan.
wishlistRouter.get("/", async (req: AuthRequest, res) => {
  try {
    const items = await prisma.wishlistItem.findMany({
      where: { customerId: req.customerId! },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        createdAt: true,
        product: {
          select: {
            id: true,
            name: true,
            price: true,
            image: true,
            category: true,
            isActive: true,
            variants: { where: { stock: { gt: 0 } }, select: { id: true }, take: 1 },
          },
        },
      },
    });
    return res.json({
      success: true,
      data: items.map(({ createdAt, product: { variants, price, ...product } }) => ({
        ...product,
        price: price.toString(),
        inStock: product.isActive && variants.length > 0,
        addedAt: createdAt,
      })),
    });
  } catch (error) {
    console.error("Wishlist failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load your wishlist" });
  }
});

wishlistRouter.get("/ids", async (req: AuthRequest, res) => {
  try {
    const items = await prisma.wishlistItem.findMany({ where: { customerId: req.customerId! }, select: { productId: true } });
    return res.json({ success: true, data: items.map((item) => item.productId) });
  } catch (error) {
    console.error("Wishlist ids failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load your wishlist" });
  }
});

// PUT: tambah produk ke wishlist.
wishlistRouter.put("/:productId", limit, async (req: AuthRequest, res) => {
  const productId = productIdOf(req.params.productId);
  if (!productId) return res.status(400).json({ success: false, message: "Invalid product" });
  const customerId = req.customerId!;
  try {
    const product = await prisma.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } });
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    const count = await prisma.wishlistItem.count({ where: { customerId } });
    if (count >= MAX_WISHLIST) {
      return res.status(400).json({ success: false, message: `Your wishlist is full (${MAX_WISHLIST} items). Remove some to add more.` });
    }
    await prisma.wishlistItem.upsert({
      where: { customerId_productId: { customerId, productId } },
      create: { customerId, productId },
      update: {},
    });
    return res.json({ success: true, message: "Added to your wishlist" });
  } catch (error) {
    console.error("Wishlist add failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update your wishlist" });
  }
});

// DELETE: buang produk dari wishlist.
wishlistRouter.delete("/:productId", limit, async (req: AuthRequest, res) => {
  const productId = productIdOf(req.params.productId);
  if (!productId) return res.status(400).json({ success: false, message: "Invalid product" });
  try {
    await prisma.wishlistItem.deleteMany({ where: { customerId: req.customerId!, productId } });
    return res.json({ success: true, message: "Removed from your wishlist" });
  } catch (error) {
    console.error("Wishlist remove failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update your wishlist" });
  }
});

// --- Back-in-stock alerts -------------------------------------------------------------

const alertSchema = z
  .object({
    productId: z.coerce.number().int().positive(),
    color: z.string().trim().max(40).default(""),
    size: z.string().trim().min(1).max(191),
  })
  .strict();

stockAlertsRouter.get("/", async (req: AuthRequest, res) => {
  const productId = productIdOf(req.query.productId);
  if (!productId) return res.status(400).json({ success: false, message: "Invalid product" });
  try {
    const alerts = await prisma.stockAlert.findMany({
      where: { customerId: req.customerId!, productId, notifiedAt: null },
      select: { color: true, size: true },
    });
    return res.json({ success: true, data: alerts });
  } catch (error) {
    console.error("Stock alerts failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load your alerts" });
  }
});

// POST: minta dimaklumkan apabila saiz yang habis ada stok semula.
stockAlertsRouter.post("/", limit, async (req: AuthRequest, res) => {
  const parsed = alertSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ success: false, message: "Choose a size first" });
  const { productId, color, size } = parsed.data;
  const customerId = req.customerId!;
  try {
    const variant = await prisma.productVariant.findFirst({
      where: { productId, color, size, product: { isActive: true } },
      select: { stock: true },
    });
    if (!variant) return res.status(404).json({ success: false, message: "That size isn't sold for this product" });
    if (variant.stock > 0) return res.status(409).json({ success: false, message: "Good news: this size is in stock. You can buy it now." });
    const waiting = await prisma.stockAlert.count({ where: { customerId, notifiedAt: null } });
    if (waiting >= MAX_WAITING_ALERTS) {
      return res.status(400).json({ success: false, message: `You're already waiting for ${MAX_WAITING_ALERTS} items. Remove some alerts first.` });
    }
    await prisma.stockAlert.upsert({
      where: { customerId_productId_color_size: { customerId, productId, color, size } },
      create: { customerId, productId, color, size },
      update: { notifiedAt: null, createdAt: new Date() },
    });
    return res.json({ success: true, message: "We'll let you know when it's back in stock." });
  } catch (error) {
    console.error("Stock alert failed:", error);
    return res.status(500).json({ success: false, message: "Unable to save the alert" });
  }
});

// DELETE: batalkan permintaan makluman stok.
stockAlertsRouter.delete("/", limit, async (req: AuthRequest, res) => {
  const parsed = alertSchema.safeParse({ productId: req.query.productId, color: req.query.color ?? "", size: req.query.size });
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid alert" });
  const { productId, color, size } = parsed.data;
  try {
    await prisma.stockAlert.deleteMany({ where: { customerId: req.customerId!, productId, color, size, notifiedAt: null } });
    return res.json({ success: true, message: "Alert removed" });
  } catch (error) {
    console.error("Stock alert remove failed:", error);
    return res.status(500).json({ success: false, message: "Unable to remove the alert" });
  }
});
