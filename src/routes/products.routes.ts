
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

const router = Router();

/** `image` + `images` from a request: the gallery in order, the first is the main picture. */
function gallery(body: { image?: string; images?: string[] }) {
  const images = body.images ?? (body.image ? [body.image] : []);
  return { image: images[0] ?? null, images };
}

/** Every picture of a product (older products only have `image`). */
function galleryOf(product: { image: string | null; images?: unknown } | null) {
  if (!product) return [];
  const list = Array.isArray(product.images) ? product.images.filter((item): item is string => typeof item === "string") : [];
  return list.length ? list : product.image ? [product.image] : [];
}

// ### Use the pagination and limit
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
      ...(search ? { OR: [{ name: { contains: search } }, { description: { contains: search } }] } : {}),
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

router.post(
  "/",
  authenticateAdmin,
  authorizeAdmin("ADMIN","SALES_ADMIN"),
  validate(createProductSchema),
  async (req, res) => {
    try {
      const product = await prisma.product.create({
        data: {
        name: req.body.name,
        category: req.body.category,
        description: req.body.description,
        price: req.body.price,
        ...gallery(req.body),
        isActive: req.body.isActive ?? true,
        sizeChart: productSizeChart(req.body.category, req.body.sizeChart) ?? Prisma.DbNull,

        variants: {
          create: req.body.variants,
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
      console.error(error);

      res.status(500).json({
        success: false,
        message: "Failed to create product",
      });
    }
  }
);

// get ID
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
      data: product,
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
      const updatedProduct = await tx.product.update({
        where: { id },
        data: {
          name: req.body.name,
          category: req.body.category,
          description: req.body.description,
          price: req.body.price,
          // Pictures left out of the request = keep the current ones.
          ...(req.body.images === undefined && req.body.image === undefined ? {} : gallery(req.body)),
          ...(typeof req.body.isActive === "boolean" ? { isActive: req.body.isActive } : {}),
          // Left out of the request = keep the current chart.
          ...(req.body.sizeChart === undefined ? {} : { sizeChart: productSizeChart(req.body.category, req.body.sizeChart) ?? Prisma.DbNull }),
        },
      });

      await tx.productVariant.deleteMany({
        where: {
          productId: id,
        },
      });

      await tx.productVariant.createMany({
        data: req.body.variants.map(
          (variant: {
            size: string;
            stock: number;
          }) => ({
            productId: id,
            size: variant.size,
            stock: variant.stock,
          })
        ),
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
      console.error(error);

      res.status(500).json({
        success: false,
        message: "Failed to update product",
      });
    }
  }
);

// PATCH /api/products/:id/visibility { isActive } — show in / hide from the shop.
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

    // Order items keep a reference to the product, so ordered products
    // cannot be removed without breaking order history.
    const orderedCount = await prisma.orderItem.count({
      where: { productId: id },
    });

    if (orderedCount > 0) {
      return res.status(409).json({
        success: false,
        message:
          "This product has existing orders and cannot be deleted. Set its stock to 0 instead.",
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

export default router;
