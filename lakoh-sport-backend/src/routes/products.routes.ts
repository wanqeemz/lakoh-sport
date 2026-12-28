// ROUTE PRODUK (/api/products): senarai dan butiran untuk kedai,
// tambah/ubah/padam/sembunyi produk dan muat naik gambar untuk Office.

import { Router } from "express";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";

import {
  PRODUCT_CATEGORIES,
  createProductSchema,
  updateProductSchema
} from "../schemas/product.schema";

// import { ZodError } from "zod";
import { validate } from "../middleware/validate";
import { uploadProductImage } from "../config/upload";
import { deleteProductImage } from "../utils/product-image";
import { productSizeChart } from "./size-charts.routes";
import { isVideoUrl, readMediaUpload } from "../utils/media-files";
import { unknownSizes } from "../utils/sizes";
import { productReviewSummary } from "./order-reviews.routes";

/** Reply 400 when a variant uses a size that isn't in Office › Settings › Sizes. */
// Tolak saiz yang tidak wujud dalam senarai saiz kedai.
/**
 * FUNGSI: rejectUnknownSizes
 * APA: Sebelum menyimpan produk, pastikan setiap saiz stok wujud dalam senarai saiz kedai (Office > Settings > Product sizes).
 * OUTPUT: true jika ada saiz yang tidak dikenali (dan jawapan 400 sudah dihantar), false jika semua sah.
 */
async function rejectUnknownSizes(variants: { size: string }[], res: import("express").Response) {
  const unknown = await unknownSizes(variants.map((variant) => variant.size));
  if (!unknown.length) return false;
  res.status(400).json({ success: false, message: `Unknown size ${unknown.join(", ")}. Add it in Settings › Product sizes first.` });
  return true;
}

// VariantInput: satu saiz (dan warna) produk daripada borang Office, sudah disemak oleh Zod.
type VariantInput = { color: string; size: string; stock: number; seenStock?: number };

/**
 * FUNGSI: saveVariants
 * APA: Kemas kini saiz/warna dan stok sesuatu produk tanpa memadam baris yang sedia ada.
 * CARA:
 *   1. Kunci semua varian produk ini, supaya pesanan serentak menunggu.
 *   2. Varian yang tiada lagi dalam borang dipadam; yang baru dicipta.
 *   3. Varian sedia ada: jika borang menghantar seenStock (stok semasa borang dibuka), hanya PERUBAHAN yang
 *      dibuat oleh staf digunakan ke atas stok semasa. Contoh: dibuka 10, 2 terjual, staf tidak ubah -> kekal 8.
 * KENAPA TIDAK padam dan cipta semula: jualan semasa borang terbuka akan hilang, dan tanda amaran stok rendah
 *   (lowStockNotifiedAt) hilang, lalu amaran yang sama dihantar berulang kali.
 */
async function saveVariants(tx: Prisma.TransactionClient, productId: number, variants: VariantInput[]) {
  await tx.$queryRaw`SELECT id FROM product_variants WHERE productId = ${productId} ORDER BY color, size FOR UPDATE`;
  const current = await tx.productVariant.findMany({ where: { productId } });
  const keyOf = (variant: { color: string; size: string }) => `${variant.color}|${variant.size}`;
  const left = new Map(current.map((variant) => [keyOf(variant), variant]));
  const added: VariantInput[] = [];
  for (const variant of variants) {
    const existing = left.get(keyOf(variant));
    if (!existing) {
      added.push(variant);
      continue;
    }
    left.delete(keyOf(variant));
    const stock = variant.seenStock === undefined ? variant.stock : Math.max(0, existing.stock + variant.stock - variant.seenStock);
    if (stock !== existing.stock) await tx.productVariant.update({ where: { id: existing.id }, data: { stock } });
  }
  // Delete first: a colour respelled in another case would clash with the old row.
  if (left.size) await tx.productVariant.deleteMany({ where: { id: { in: [...left.values()].map((variant) => variant.id) } } });
  if (added.length) await tx.productVariant.createMany({ data: added.map(({ color, size, stock }) => ({ productId, color, size, stock })) });
}

// router: route produk, dipasang di /api/products. Melihat produk adalah awam; menambah/mengubah perlu staf.
const router = Router();

/** `image` + `images` from a request: the gallery in order, the first is the main picture. */
// Susun senarai gambar galeri (gambar utama dahulu).
/**
 * FUNGSI: gallery
 * APA: Susun senarai gambar produk daripada borang Office. Gambar pertama ialah gambar utama (kad kedai, troli, pesanan).
 * Jika tiada gambar produk, gambar warna pertama digunakan sebagai gambar utama.
 */
function gallery(body: { image?: string; images?: string[]; colors?: { images: string[] }[] }) {
  const images = body.images ?? (body.image ? [body.image] : []);
  // No product photos: the first colour's photo is the main picture (shop card, cart, orders).
  const colorPhoto = body.colors?.flatMap((color) => color.images).find((url) => !isVideoUrl(url));
  return { image: images[0] ?? colorPhoto ?? null, images };
}

/** A unique-constraint error on the product code. */
// codeTaken: true jika ralat berpunca daripada kod produk yang sudah digunakan oleh produk lain (kod mesti unik).
const codeTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && JSON.stringify(error.meta ?? {}).includes("code");

/** Every picture of a product (older products only have `image`), with its colours' own photos. */
// galleryOf: semua gambar produk (galeri + gambar setiap warna), untuk memadam fail lama apabila gambar ditukar.
function galleryOf(product: { image: string | null; images?: unknown; colors?: unknown } | null) {
  if (!product) return [];
  const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  const list = strings(product.images);
  const colorImages = Array.isArray(product.colors) ? product.colors.flatMap((color) => strings((color as { images?: unknown })?.images)) : [];
  return [...(list.length ? list : product.image ? [product.image] : []), ...colorImages];
}

/** Colours for the database: a list, or DbNull when there are none. */
// colorsData: simpan senarai warna; jika tiada warna, simpan NULL dalam pangkalan data.
function colorsData(colors: { name: string; hex: string; images: string[] }[] | undefined) {
  return colors?.length ? colors : Prisma.DbNull;
}

// ### Use the pagination and limit
// GET /: senarai produk dengan carian, tapisan kategori, harga dan halaman.
/**
 * ROUTE: GET /api/products  (AWAM - SENARAI KEDAI)
 * INPUT (query): search (cari nama), category, minPrice / maxPrice, inStock (ada stok sahaja), sort, page, limit.
 * OUTPUT: produk yang AKTIF sahaja, satu halaman, bersama julat harga untuk penapis harga.
 */
router.get("/", async (req, res) => {
  try {
    const search =
      typeof req.query.search === "string"
        ? req.query.search.trim()
        : "";

    const page =
      typeof req.query.page === "string"
        ? Number(req.query.page)
        : 1;

    const limit =
      typeof req.query.limit === "string"
        ? Number(req.query.limit)
        : 10;

    // Validate page
    if (!Number.isInteger(page) || page < 1) {
      return res.status(400).json({
        success: false,
        message: "Page must be a positive integer",
      });
    }

    // Validate limit
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({
        success: false,
        message: "Limit must be between 1 and 100",
      });
    }

    // Shop filters (all optional): category, price range, in stock only, sort order.
    const category =
      typeof req.query.category === "string" && (PRODUCT_CATEGORIES as readonly string[]).includes(req.query.category)
        ? (req.query.category as (typeof PRODUCT_CATEGORIES)[number])
        : undefined;
    const priceParam = (name: string) => {
      const raw = req.query[name];
      if (typeof raw !== "string" || raw.trim() === "") return undefined;
      const value = Number(raw);
      return Number.isFinite(value) && value >= 0 ? value : null;
    };
    const minPrice = priceParam("minPrice");
    const maxPrice = priceParam("maxPrice");
    if (minPrice === null || maxPrice === null) {
      return res.status(400).json({ success: false, message: "Price filters must be positive numbers" });
    }
    const inStock = req.query.inStock === "1" || req.query.inStock === "true";
    const SORTS: Record<string, Prisma.ProductOrderByWithRelationInput[]> = {
      newest: [{ id: "desc" }],
      "price-asc": [{ price: "asc" }, { id: "desc" }],
      "price-desc": [{ price: "desc" }, { id: "desc" }],
      "name-asc": [{ name: "asc" }],
    };
    const sort = typeof req.query.sort === "string" && SORTS[req.query.sort] ? req.query.sort : "newest";

    const skip = (page - 1) * limit;

    // Everything except the category, so the category tabs can show their counts.
    // The office list asks for hidden products too (?includeHidden=1); the shop never shows them.
    const includeHidden = req.query.includeHidden === "1";
    const baseWhere: Prisma.ProductWhereInput = {
      ...(includeHidden ? {} : { isActive: true }),
      ...(search ? { OR: [{ name: { contains: search } }, { code: { contains: search } }, { description: { contains: search } }] } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? { price: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } }
        : {}),
      ...(inStock ? { variants: { some: { stock: { gt: 0 } } } } : {}),
    };
    const where: Prisma.ProductWhereInput = { ...baseWhere, ...(category ? { category } : {}) };

    const [products, total, byCategory, priceRange] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: SORTS[sort] ?? [{ id: "desc" }],
        include: {
          variants: true,
        },
      }),

      prisma.product.count({
        where,
      }),

      prisma.product.groupBy({ by: ["category"], where: baseWhere, _count: { _all: true } }),

      prisma.product.aggregate({ where: includeHidden ? {} : { isActive: true }, _min: { price: true }, _max: { price: true } }),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      data: products,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        search,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      filters: { category: category ?? null, minPrice: minPrice ?? null, maxPrice: maxPrice ?? null, inStock, sort },
      facets: {
        categories: Object.fromEntries(
          PRODUCT_CATEGORIES.map((key) => [key, byCategory.find((row) => row.category === key)?._count._all ?? 0])
        ),
        // Cheapest and dearest product in the whole shop (for the price filter).
        priceRange: {
          min: priceRange._min.price !== null ? Number(priceRange._min.price) : 0,
          max: priceRange._max.price !== null ? Number(priceRange._max.price) : 0,
        },
      },
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch products",
    });
  }
});

// POST /: Office tambah produk baru beserta stok setiap saiz/warna.
/**
 * ROUTE: POST /api/products  (OFFICE - TAMBAH PRODUK)
 * SIAPA: Admin atau Sales Admin. Data disemak oleh createProductSchema (Zod).
 * Produk dan semua variannya (stok bagi setiap gabungan warna + saiz) disimpan bersama.
 */
router.post(
  "/",
  authenticateAdmin,
  authorizeAdmin("ADMIN","SALES_ADMIN"),
  validate(createProductSchema),
  async (req, res) => {
    try {
      if (await rejectUnknownSizes(req.body.variants, res)) return;
      const product = await prisma.product.create({
        data: {
        name: req.body.name,
        code: req.body.code ?? null,
        category: req.body.category,
        description: req.body.description,
        price: req.body.price,
        ...gallery(req.body),
        isActive: req.body.isActive ?? true,
        sizeChart: productSizeChart(req.body.category, req.body.sizeChart) ?? Prisma.DbNull,
        colors: colorsData(req.body.colors),

        variants: {
          create: (req.body.variants as VariantInput[]).map(({ color, size, stock }) => ({ color, size, stock })),
        },
      },

      include: {
        variants: true,
      },
      });

      res.status(201).json({
        success: true,
        data: product,
      });
    } catch (error) {
      if (codeTaken(error)) return res.status(409).json({ success: false, message: "This product code is already used by another product." });
      console.error(error);

      res.status(500).json({
        success: false,
        message: "Failed to create product",
      });
    }
  }
);

// get ID
// GET /:id: butiran satu produk (gambar, warna, saiz, stok, carta saiz).
// ROUTE: GET /api/products/:id (AWAM) - butiran satu produk: gambar, warna, saiz, stok setiap varian, carta saiz dan ringkasan ulasan.
router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  try {
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        variants: true,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.json({
      success: true,
      data: { ...product, reviewSummary: await productReviewSummary(id) },
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch product",
    });
  }
});

// update product
// PUT /:id: Office kemas kini produk dan stoknya.
/**
 * ROUTE: PUT /api/products/:id  (OFFICE - UBAH PRODUK)
 * Harga, nama, gambar, warna dan stok dikemas kini. Pesanan lama TIDAK terjejas kerana setiap baris pesanan
 * menyimpan harga dan nama semasa ia dibeli.
 */
router.put(
  "/:id",
  authenticateAdmin,
  authorizeAdmin("ADMIN","SALES_ADMIN"),
  validate(updateProductSchema),
  async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    try {
      if (await rejectUnknownSizes(req.body.variants, res)) return;
      const existingProduct = await prisma.product.findUnique({
        where: { id },
      });

      if (!existingProduct) {
        return res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      const product = await prisma.$transaction(async (tx) => {
      // Stock first: orders also lock the sizes before anything else on the product.
      await saveVariants(tx, id, req.body.variants);
      await tx.product.update({
        where: { id },
        data: {
          name: req.body.name,
          // Left out of the request = keep the current code.
          ...(req.body.code === undefined ? {} : { code: req.body.code }),
          category: req.body.category,
          description: req.body.description,
          price: req.body.price,
          // Pictures left out of the request = keep the current ones.
          ...(req.body.images === undefined && req.body.image === undefined ? {} : gallery(req.body)),
          ...(typeof req.body.isActive === "boolean" ? { isActive: req.body.isActive } : {}),
          // Left out of the request = keep the current chart.
          ...(req.body.sizeChart === undefined ? {} : { sizeChart: productSizeChart(req.body.category, req.body.sizeChart) ?? Prisma.DbNull }),
          // Left out of the request = keep the current colours (the variants must still match them).
          ...(req.body.colors === undefined ? {} : { colors: colorsData(req.body.colors) }),
        },
      });

      return tx.product.findUnique({
        where: { id },
        include: {
          variants: true,
        },
      });
    });

      // Pictures taken out of the gallery: remove their files.
      const kept = new Set(galleryOf(product));
      for (const old of galleryOf(existingProduct)) if (!kept.has(old)) await deleteProductImage(old);

      res.json({
        success: true,
        data: product,
      });
    } catch (error) {
      if (codeTaken(error)) return res.status(409).json({ success: false, message: "This product code is already used by another product." });
      console.error(error);

      res.status(500).json({
        success: false,
        message: "Failed to update product",
      });
    }
  }
);

// PATCH /api/products/:id/visibility { isActive } — show in / hide from the shop.
// PATCH /:id/visibility: papar atau sembunyikan produk dari kedai.
// ROUTE: PATCH /api/products/:id/visibility { isActive } - papar atau sembunyikan produk dari kedai tanpa memadamnya.
router.patch("/:id/visibility", authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid product ID" });
  if (typeof req.body?.isActive !== "boolean") return res.status(400).json({ success: false, message: "Choose show or hide" });
  try {
    const product = await prisma.product.update({ where: { id }, data: { isActive: req.body.isActive }, include: { variants: true } });
    return res.json({ success: true, data: product, message: product.isActive ? "Product is shown in the shop" : "Product is hidden from the shop" });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return res.status(404).json({ success: false, message: "Product not found" });
    console.error("Failed to change product visibility:", error);
    return res.status(500).json({ success: false, message: "Unable to update the product" });
  }
});

// delete product
// DELETE /:id: padam produk. Jika produk sudah ada pesanan, ia disembunyikan sahaja
// supaya sejarah pesanan kekal.
/**
 * ROUTE: DELETE /api/products/:id  (OFFICE - PADAM PRODUK)
 * Jika produk SUDAH ADA PESANAN, ia hanya disembunyikan (isActive: false; jawapan memberi hidden: true),
 * supaya sejarah pesanan dan laporan jualan kekal betul.
 * Jika belum pernah dipesan, ia dipadam bersama fail gambarnya.
 */
router.delete(
  "/:id",
  authenticateAdmin,
  authorizeAdmin("ADMIN","SALES_ADMIN"),
  async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  try {
    const existingProduct = await prisma.product.findUnique({
      where: { id },
    });

    if (!existingProduct) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // Order items keep a reference to the product, so an ordered product is
    // hidden from the shop instead of removed (order history stays intact).
    const orderedCount = await prisma.orderItem.count({
      where: { productId: id },
    });

    if (orderedCount > 0) {
      if (existingProduct.isActive) {
        await prisma.product.update({ where: { id }, data: { isActive: false } });
      }
      return res.json({
        success: true,
        hidden: true,
        message:
          "This product has existing orders, so it was hidden from the shop instead of deleted. Its order history is kept.",
      });
    }

    await prisma.product.delete({
      where: { id },
    });

    for (const image of galleryOf(existingProduct)) await deleteProductImage(image);

    res.json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    // An order placed between the check above and the delete.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "This product has existing orders and cannot be deleted. Set its stock to 0 instead.",
      });
    }

    console.error(error);

    res.status(500).json({
      success: false,
      message: "Failed to delete product",
    });
  }
});

// POST /upload-image: muat naik gambar produk.
// ROUTE: POST /api/products/upload-image - muat naik satu gambar produk; fail disimpan di uploads/products dan URLnya dipulangkan.
router.post(
  "/upload-image",
  authenticateAdmin,
  authorizeAdmin("ADMIN","SALES_ADMIN"),
  uploadProductImage.single("image"),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Image is required",
      });
    }

    const imageUrl = `/uploads/products/${req.file.filename}`;

    res.status(201).json({
      success: true,
      data: {
        imageUrl,
      },
    });
  }
);

// Office: upload one gallery photo or video (saved on the product when it is saved).
// POST /upload-media: muat naik gambar/video galeri produk.
// ROUTE: POST /api/products/upload-media - muat naik gambar atau video galeri; jenis fail sebenar disemak (lihat utils/media-files.ts).
router.post("/upload-media", authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"), async (req, res) => {
  const media = await readMediaUpload(req, res, "products");
  if (!media) return;
  res.status(201).json({ success: true, data: media });
});

export default router;
