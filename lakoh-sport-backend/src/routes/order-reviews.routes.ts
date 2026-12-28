// ROUTE ULASAN PRODUK: pelanggan sahkan pesanan diterima, tulis ulasan (bintang, teks, gambar/video),
// paparan ulasan di halaman produk, dan pengurusan ulasan di Office.
import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { rateLimit } from "../middleware/rate-limit";
import { notifyAdmins } from "../services/notifications";
import { deleteMediaFile, isVideoUrl, mediaFileExists, readMediaUpload } from "../utils/media-files";
import { orderStep } from "../utils/order-progress";
import { colorPhoto } from "../utils/product-colors";
import { markOrderReceived } from "../services/order-received";

/**
 * The customer confirms the order arrived, then rates what they bought.
 *   POST   /api/orders/:id/received               customer: "Order received" (Shipped → Delivered)
 *   GET    /api/orders/:id/reviews                customer: the order's products and their reviews
 *   PUT    /api/orders/:id/reviews/:productId     customer: write or edit a product review
 *   DELETE /api/orders/:id/reviews/:productId     customer
 *   POST   /api/product-reviews/media             customer: upload one photo / video (multipart "file")
 *   GET    /api/product-reviews/me                customer: all their product reviews + items still to review
 *   GET    /api/products/:id/reviews?page=1       public: summary + reviews for the product page
 *   GET    /api/product-reviews/highlights        public: best reviews + overall rating for the Home page
 *   GET    /api/admin/product-reviews             office: list (?filter=hidden, ?page)
 *   PATCH  /api/admin/product-reviews/:id         office: { hidden }
 *   DELETE /api/admin/product-reviews/:id         office
 * Only the customer marks an order delivered (the office can't); the scheduler does it
 * AUTO_RECEIVE_DAYS after shipping if the customer never confirms.
 */
export const orderReviewsRouter = Router();
export const adminProductReviewsRouter = Router();

const PAGE_SIZE = 10;
// firstName: hanya nama pertama pelanggan dipaparkan pada ulasan awam, untuk privasi (contoh "Wan").
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Customer";
// removeMedia: padam fail gambar/video ulasan dari server (hanya dalam folder ulasan).
const removeMedia = (urls: string[]) => Promise.all(urls.map((url) => deleteMediaFile(url, "reviews")));

export const REVIEW_MEDIA_MAX = 6;
export const REVIEW_VIDEO_MAX = 2;

/** Photos / videos stored on a review (always an array of upload urls). */
// reviewMedia: baca senarai fail media ulasan dari pangkalan data dengan selamat (hanya teks yang sah).
export function reviewMedia(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.startsWith("/uploads/reviews/")) : [];
}

// idOf: tukar parameter URL kepada id nombor positif yang sah, atau null.
function idOf(value: unknown) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// --- Order received ------------------------------------------------------------

// POST /orders/:id/received: pelanggan tekan 'Order received'.
/**
 * ROUTE: POST /api/orders/:id/received  (PELANGGAN SAHKAN BARANG DITERIMA)
 * Pesanan ditanda DELIVERED dan COMPLETED (markOrderReceived). Selepas itu barang dalam pesanan boleh diulas.
 * Jika pelanggan tidak sahkan, scheduler melakukannya secara automatik 7 hari selepas dihantar.
 */
orderReviewsRouter.post("/orders/:id/received", authenticate, async (req: AuthRequest, res) => {
  const orderId = idOf(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: "Invalid order" });
  try {
    const outcome = await markOrderReceived(orderId, { customerId: req.customerId! });
    if (!outcome.ok) return res.status(outcome.status).json({ success: false, message: outcome.message });
    return res.json({ success: true, message: "Thanks! Your order is marked as received." });
  } catch (error) {
    console.error("Order received failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update the order" });
  }
});

// --- Customer: review the products of a received order ---------------------------

// Photos / videos are uploaded one by one first, then saved with the review.
// A few files per review, but not an endless stream.
// mediaLimit: maksimum 30 muat naik media ulasan sejam bagi setiap pelanggan.
const mediaLimit = rateLimit({ name: "review-media", windowMs: 60 * 60 * 1000, max: 30, message: "Too many uploads. Please try again later." });

// POST: muat naik gambar/video untuk ulasan.
// ROUTE: POST /api/product-reviews/media - muat naik satu gambar/video ulasan. Nama fail bermula dengan id pelanggan (c<id>-...).
orderReviewsRouter.post("/product-reviews/media", authenticate, mediaLimit, async (req: AuthRequest, res) => {
  const media = await readMediaUpload(req, res, "reviews", `c${req.customerId!}-`);
  if (!media) return;
  res.status(201).json({ success: true, data: media });
});

type OrderLine = { productId: number | null; size: string; color: string | null; product: { id: number; name: string; image: string | null; colors?: unknown } | null };

/** One entry per product in the order (team orders have one line per size), with what was bought. */
/**
 * FUNGSI: orderProducts
 * APA: Satu entri bagi setiap PRODUK dalam pesanan (pesanan pasukan mungkin ada banyak baris, satu bagi setiap saiz),
 *   bersama warna dan saiz yang dibeli, contoh "RD06 · M, L". Gambar mengikut warna yang dibeli (colorPhoto).
 * Digunakan untuk senarai "barang yang boleh diulas".
 */
function orderProducts(items: OrderLine[]) {
  const byProduct = new Map<number, { productId: number; name: string; image: string | null; colors: Set<string>; sizes: Set<string> }>();
  for (const item of items) {
    if (!item.productId || !item.product) continue;
    const entry = byProduct.get(item.productId) ?? { productId: item.productId, name: item.product.name, image: colorPhoto(item.product, item.color), colors: new Set(), sizes: new Set() };
    if (item.color) entry.colors.add(item.color);
    if (item.size) entry.sizes.add(item.size);
    byProduct.set(item.productId, entry);
  }
  return [...byProduct.values()].map((entry) => ({
    productId: entry.productId,
    name: entry.name,
    image: entry.image,
    variant: [[...entry.colors].join(", "), [...entry.sizes].join(", ")].filter(Boolean).join(" · ").slice(0, 120) || null,
  }));
}

/** The reviewed product with the picture of the colour bought ("RD06 · M": the first colour named in `variant`). */
// reviewedProduct: produk bagi satu ulasan, dengan gambar warna yang dibeli (dibaca daripada teks variant, contoh "RD06 · M").
function reviewedProduct({ product, variant }: { product: { id: number; name: string; image: string | null; colors: unknown }; variant: string | null }) {
  const color = variant?.split(" · ")[0]?.split(", ")[0];
  return { id: product.id, name: product.name, image: colorPhoto(product, color) };
}

// reviewJson: bentuk ulasan yang dihantar ke pelayar (bintang, komen, media, tersembunyi, tarikh).
const reviewJson = (review: { id: number; rating: number; comment: string; media: unknown; hidden: boolean; createdAt: Date; updatedAt: Date }) => ({
  id: review.id,
  rating: review.rating,
  comment: review.comment,
  media: reviewMedia(review.media),
  hidden: review.hidden,
  createdAt: review.createdAt,
  updatedAt: review.updatedAt,
});

// Pastikan pesanan milik pelanggan ini dan sudah diterima (baru boleh diulas).
/**
 * FUNGSI: receivedOrder
 * APA: Pastikan pesanan ialah milik pelanggan ini DAN sudah diterima, sebelum ulasan dibenarkan.
 * KENAPA: hanya pembeli sebenar yang menerima barang boleh mengulas (ulasan "Verified purchase").
 */
async function receivedOrder(orderId: number, customerId: number) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, customerId },
    select: {
      id: true,
      status: true,
      shippingStatus: true,
      items: { select: { productId: true, size: true, color: true, product: { select: { id: true, name: true, image: true, colors: true } } } },
    },
  });
  if (!order) return { error: [404, "Order not found"] as const };
  if (orderStep(order) !== "DELIVERED") return { error: [400, "You can review your items once you've confirmed the order was received."] as const };
  return { order };
}

// GET: ulasan bagi setiap produk dalam satu pesanan.
// ROUTE: GET /api/orders/:id/reviews - barang dalam pesanan ini dan ulasan pelanggan untuk setiap satu (jika ada).
orderReviewsRouter.get("/orders/:id/reviews", authenticate, async (req: AuthRequest, res) => {
  const orderId = idOf(req.params.id);
  if (!orderId) return res.status(400).json({ success: false, message: "Invalid order" });
  try {
    const found = await receivedOrder(orderId, req.customerId!);
    if ("error" in found) {
      // Not received yet: nothing to review (not an error for the order page).
      if (found.error[0] === 400) return res.json({ success: true, data: [] });
      return res.status(found.error[0]).json({ success: false, message: found.error[1] });
    }
    const products = orderProducts(found.order.items);
    const reviews = await prisma.productReview.findMany({ where: { orderId } });
    return res.json({
      success: true,
      data: products.map((product) => {
        const review = reviews.find((item) => item.productId === product.productId);
        return { ...product, review: review ? reviewJson(review) : null };
      }),
    });
  } catch (error) {
    console.error("Order reviews failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load your reviews" });
  }
});

const productReviewSchema = z
  .object({
    rating: z.number().int().min(1, "Choose 1 to 5 stars").max(5, "Choose 1 to 5 stars"),
    comment: z.string().trim().min(3, "Write a few words about it").max(1000, "Keep it under 1000 characters"),
    // Uploaded first with POST /api/product-reviews/media; only this customer's own files are accepted.
    media: z
      .array(z.string().regex(/^\/uploads\/reviews\/c\d+-[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov|webm)$/, "Invalid photo or video"))
      .max(REVIEW_MEDIA_MAX, `Add up to ${REVIEW_MEDIA_MAX} photos and videos`)
      .refine((list) => new Set(list).size === list.length, "Each photo or video can only be added once")
      .refine((list) => list.filter(isVideoUrl).length <= REVIEW_VIDEO_MAX, `Add up to ${REVIEW_VIDEO_MAX} videos`)
      .optional(),
  })
  .strict();

// reviewLimit: maksimum 20 simpanan ulasan setiap 15 minit.
const reviewLimit = rateLimit({ name: "product-review", windowMs: 15 * 60 * 1000, max: 20, message: "Too many review updates. Please try again later." });

// PUT: tulis atau kemas kini ulasan untuk satu produk.
/**
 * ROUTE: PUT /api/orders/:id/reviews/:productId  (TULIS ATAU UBAH ULASAN)
 * Satu ulasan bagi setiap produk dalam setiap pesanan (upsert: cipta jika belum ada, kemas kini jika sudah).
 * Setiap fail media mesti milik pelanggan ini dan benar-benar wujud di server. Office dimaklumkan tentang ulasan baru.
 */
orderReviewsRouter.put("/orders/:id/reviews/:productId", authenticate, reviewLimit, async (req: AuthRequest, res) => {
  const orderId = idOf(req.params.id);
  const productId = idOf(req.params.productId);
  if (!orderId || !productId) return res.status(400).json({ success: false, message: "Invalid order or product" });
  const body = productReviewSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  const customerId = req.customerId!;
  try {
    const found = await receivedOrder(orderId, customerId);
    if ("error" in found) return res.status(found.error[0]).json({ success: false, message: found.error[1] });
    const product = orderProducts(found.order.items).find((item) => item.productId === productId);
    if (!product) return res.status(400).json({ success: false, message: "This product isn't in the order." });

    const existing = await prisma.productReview.findUnique({ where: { orderId_productId: { orderId, productId } }, select: { media: true } });
    const before = reviewMedia(existing?.media);
    const after = body.data.media ?? before;
    for (const url of after) {
      if (!url.startsWith(`/uploads/reviews/c${customerId}-`) || !(await mediaFileExists(url, "reviews"))) {
        return res.status(400).json({ success: false, message: "A photo or video is missing. Please upload it again." });
      }
    }
    const fields = { rating: body.data.rating, comment: body.data.comment, media: after, variant: product.variant };
    const review = await prisma.productReview.upsert({
      where: { orderId_productId: { orderId, productId } },
      create: { orderId, productId, customerId, ...fields },
      update: fields,
    });
    await removeMedia(before.filter((url) => !after.includes(url)));
    if (!existing) {
      void notifyAdmins(
        {
          type: "NEW_PRODUCT_REVIEW",
          title: `New review · ${review.rating}★ · ${product.name}`,
          body: `"${review.comment.slice(0, 140)}"${after.length ? ` + ${after.length} photo/video${after.length > 1 ? "s" : ""}` : ""}`,
          link: "/office/reviews?kind=product",
        },
        ["ADMIN", "SALES_ADMIN"]
      );
    }
    return res.json({ success: true, message: existing ? "Review updated" : "Thanks for your review!", data: reviewJson(review) });
  } catch (error) {
    console.error("Save product review failed:", error);
    return res.status(500).json({ success: false, message: "Unable to save your review" });
  }
});

// DELETE: padam ulasan sendiri.
// ROUTE: DELETE /api/orders/:id/reviews/:productId - pelanggan padam ulasannya sendiri (berserta fail media).
orderReviewsRouter.delete("/orders/:id/reviews/:productId", authenticate, async (req: AuthRequest, res) => {
  const orderId = idOf(req.params.id);
  const productId = idOf(req.params.productId);
  if (!orderId || !productId) return res.status(400).json({ success: false, message: "Invalid order or product" });
  try {
    const review = await prisma.productReview.findFirst({ where: { orderId, productId, customerId: req.customerId! }, select: { id: true, media: true } });
    if (!review) return res.status(404).json({ success: false, message: "Review not found" });
    await prisma.productReview.delete({ where: { id: review.id } });
    await removeMedia(reviewMedia(review.media));
    return res.json({ success: true, message: "Your review has been removed." });
  } catch (error) {
    console.error("Delete product review failed:", error);
    return res.status(500).json({ success: false, message: "Unable to remove the review" });
  }
});

// --- Customer: all their product reviews (Profile › My Review) ------------------------

// GET: semua ulasan yang ditulis oleh pelanggan ini.
// ROUTE: GET /api/product-reviews/me - semua ulasan pelanggan ini, dan barang daripada pesanan diterima yang belum diulas.
orderReviewsRouter.get("/product-reviews/me", authenticate, async (req: AuthRequest, res) => {
  const customerId = req.customerId!;
  try {
    const [reviews, orders] = await Promise.all([
      prisma.productReview.findMany({
        where: { customerId },
        include: { product: { select: { id: true, name: true, image: true, colors: true } }, order: { select: { id: true, orderNumber: true } } },
        orderBy: { updatedAt: "desc" },
      }),
      // Received orders (newest first) to find products still waiting for a review.
      prisma.order.findMany({
        where: { customerId, status: { not: "CANCELLED" }, OR: [{ status: "COMPLETED" }, { shippingStatus: "DELIVERED" }] },
        select: {
          id: true,
          orderNumber: true,
          updatedAt: true,
          items: { select: { productId: true, size: true, color: true, product: { select: { id: true, name: true, image: true, colors: true } } } },
        },
        orderBy: { updatedAt: "desc" },
        take: 50,
      }),
    ]);
    const reviewed = new Set(reviews.map((review) => `${review.orderId}:${review.productId}`));
    const toReview = orders.flatMap((order) =>
      orderProducts(order.items)
        .filter((product) => !reviewed.has(`${order.id}:${product.productId}`))
        .map((product) => ({ ...product, order: { id: order.id, orderNumber: order.orderNumber } }))
    );
    return res.json({
      success: true,
      data: {
        reviews: reviews.map((review) => ({ ...reviewJson(review), variant: review.variant, product: reviewedProduct(review), order: review.order })),
        toReview,
      },
    });
  } catch (error) {
    console.error("My product reviews failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load your product reviews" });
  }
});

// --- Home page: the best product reviews ----------------------------------------------

// HIGHLIGHTS: bilangan ulasan terbaik yang dipaparkan di laman utama.
const HIGHLIGHTS = 6;

// GET: ulasan terbaik untuk dipaparkan di laman utama.
// ROUTE: GET /api/product-reviews/highlights (AWAM) - purata bintang keseluruhan dan ulasan 4 hingga 5 bintang terbaik untuk laman utama.
orderReviewsRouter.get("/product-reviews/highlights", async (_req, res) => {
  try {
    const visible = { hidden: false };
    const [summary, rows] = await Promise.all([
      prisma.productReview.aggregate({ where: visible, _avg: { rating: true }, _count: { _all: true } }),
      // Highest rated first, then the newest; only 4★ and 5★ make the Home page.
      prisma.productReview.findMany({
        where: { ...visible, rating: { gte: 4 } },
        include: { customer: { select: { name: true, avatarUrl: true } }, product: { select: { id: true, name: true } } },
        orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
        take: HIGHLIGHTS,
      }),
    ]);
    return res.json({
      success: true,
      data: {
        average: summary._avg.rating === null ? null : Math.round(summary._avg.rating * 10) / 10,
        count: summary._count._all,
        reviews: rows.map((row) => ({
          id: row.id,
          rating: row.rating,
          comment: row.comment,
          media: reviewMedia(row.media),
          variant: row.variant,
          name: firstName(row.customer.name),
          avatarUrl: row.customer.avatarUrl,
          product: row.product,
          createdAt: row.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("Review highlights failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load reviews" });
  }
});

// --- Product page -------------------------------------------------------------------

/** Average and count of a product's visible reviews (also used by the product API). */
// Purata bintang dan bilangan ulasan bagi satu produk.
// FUNGSI: productReviewSummary - purata bintang dan bilangan ulasan yang dipaparkan bagi satu produk (untuk halaman produk).
export async function productReviewSummary(productId: number) {
  const [summary, groups] = await Promise.all([
    prisma.productReview.aggregate({ where: { productId, hidden: false }, _avg: { rating: true }, _count: { _all: true } }),
    prisma.productReview.groupBy({ by: ["rating"], where: { productId, hidden: false }, _count: { _all: true } }),
  ]);
  const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const group of groups) breakdown[group.rating] = group._count._all;
  return {
    average: summary._avg.rating === null ? null : Math.round(summary._avg.rating * 10) / 10,
    count: summary._count._all,
    breakdown,
  };
}

// GET: ulasan yang dipaparkan di halaman produk.
// ROUTE: GET /api/products/:id/reviews (AWAM) - ulasan yang tidak disembunyikan bagi satu produk, dengan halaman.
orderReviewsRouter.get("/products/:id/reviews", async (req, res) => {
  const productId = idOf(req.params.id);
  if (!productId) return res.status(400).json({ success: false, message: "Invalid product" });
  const page = Math.max(1, Math.min(100, Number(req.query.page) || 1));
  try {
    const [summary, rows] = await Promise.all([
      productReviewSummary(productId),
      prisma.productReview.findMany({
        where: { productId, hidden: false },
        include: { customer: { select: { name: true, avatarUrl: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);
    return res.json({
      success: true,
      data: {
        summary,
        reviews: rows.map((row) => ({
          id: row.id,
          rating: row.rating,
          comment: row.comment,
          media: reviewMedia(row.media),
          variant: row.variant,
          name: firstName(row.customer.name),
          avatarUrl: row.customer.avatarUrl,
          createdAt: row.createdAt,
        })),
        pagination: { page, totalPages: Math.max(1, Math.ceil(summary.count / PAGE_SIZE)) },
      },
    });
  } catch (error) {
    console.error("Product reviews failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load reviews" });
  }
});

// --- Office ---------------------------------------------------------------------------

adminProductReviewsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

const adminQuery = z.object({
  filter: z.enum(["all", "visible", "hidden"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});

// --- Route Office: semak, sembunyi dan padam ulasan ---
// ROUTE OFFICE: GET /api/admin/product-reviews - semua ulasan, ditapis ikut dipaparkan/disembunyikan (Admin dan Sales Admin).
adminProductReviewsRouter.get("/", async (req, res) => {
  const query = adminQuery.safeParse(req.query);
  if (!query.success) return res.status(400).json({ success: false, message: "Invalid filter" });
  const { filter, page } = query.data;
  const where: Prisma.ProductReviewWhereInput = filter === "all" ? {} : { hidden: filter === "hidden" };
  try {
    const [rows, total, hidden, all] = await Promise.all([
      prisma.productReview.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, email: true, avatarUrl: true } },
          product: { select: { id: true, name: true, image: true, colors: true } },
          order: { select: { id: true, orderNumber: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * 20,
        take: 20,
      }),
      prisma.productReview.count({ where }),
      prisma.productReview.count({ where: { hidden: true } }),
      prisma.productReview.count(),
    ]);
    return res.json({
      success: true,
      data: rows.map((row) => ({ ...reviewJson(row), variant: row.variant, customer: row.customer, product: reviewedProduct(row), order: row.order })),
      counts: { all, visible: all - hidden, hidden },
      pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / 20)) },
    });
  } catch (error) {
    console.error("Admin product reviews failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load product reviews" });
  }
});

const hideSchema = z.object({ hidden: z.boolean() }).strict();

// ROUTE OFFICE: PATCH /api/admin/product-reviews/:id { hidden } - sembunyikan atau paparkan semula ulasan.
adminProductReviewsRouter.patch("/:id", async (req, res) => {
  const id = idOf(req.params.id);
  const body = hideSchema.safeParse(req.body);
  if (!id || !body.success) return res.status(400).json({ success: false, message: "Invalid request" });
  try {
    const review = await prisma.productReview.update({ where: { id }, data: { hidden: body.data.hidden } });
    return res.json({ success: true, data: reviewJson(review) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return res.status(404).json({ success: false, message: "Review not found" });
    }
    console.error("Hide product review failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update the review" });
  }
});

// ROUTE OFFICE: DELETE /api/admin/product-reviews/:id - padam ulasan berserta fail medianya.
adminProductReviewsRouter.delete("/:id", async (req, res: Response) => {
  const id = idOf(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid review" });
  try {
    const review = await prisma.productReview.findUnique({ where: { id }, select: { media: true } });
    if (!review) return res.status(404).json({ success: false, message: "Review not found" });
    await prisma.productReview.delete({ where: { id } });
    await removeMedia(reviewMedia(review.media));
    return res.json({ success: true, message: "Review deleted" });
  } catch (error) {
    console.error("Delete product review failed:", error);
    return res.status(500).json({ success: false, message: "Unable to delete the review" });
  }
});
