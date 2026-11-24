import { Router, type Response } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { rateLimit } from "../middleware/rate-limit";
import { Prisma, ReviewStatus } from "../generated/prisma/client";
import { notifyAdmins, notifyCustomer } from "../services/notifications";

/**
 * Customer reviews: a star rating (1-5) and a comment, one per customer.
 *   GET    /api/reviews                 (public: reviews chosen for the Home page + overall rating)
 *   GET    /api/reviews/me              (customer: their review, or null)
 *   PUT    /api/reviews/me              (customer: write or edit; goes back to PENDING)
 *   DELETE /api/reviews/me              (customer)
 *   GET    /api/admin/reviews           (office: list, filter by status)
 *   PATCH  /api/admin/reviews/:id       (office: approve / reject / show on Home)
 *   DELETE /api/admin/reviews/:id       (office)
 */

const HOME_LIMIT = 6;

// Public view of a reviewer: first name only, plus their picture.
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Customer";

type ReviewRow = Prisma.ReviewGetPayload<{ include: { customer: { select: { id: true; name: true; avatarUrl: true } } } }>;

async function verifiedCustomerIds(customerIds: number[]) {
  if (!customerIds.length) return new Set<number>();
  const paid = await prisma.order.findMany({
    where: { customerId: { in: customerIds }, paymentStatus: "PAID" },
    select: { customerId: true },
    distinct: ["customerId"],
  });
  return new Set(paid.map((order) => order.customerId));
}

const publicJson = (review: ReviewRow, verified: Set<number>) => ({
  id: review.id,
  rating: review.rating,
  comment: review.comment,
  name: firstName(review.customer.name),
  avatarUrl: review.customer.avatarUrl,
  verified: verified.has(review.customerId),
  createdAt: review.createdAt,
});

export const reviewsRouter = Router();

reviewsRouter.get("/", async (_req, res) => {
  try {
    const [featured, summary] = await Promise.all([
      prisma.review.findMany({
        where: { status: "APPROVED", featured: true },
        include: { customer: { select: { id: true, name: true, avatarUrl: true } } },
        orderBy: { updatedAt: "desc" },
        take: HOME_LIMIT,
      }),
      prisma.review.aggregate({ where: { status: "APPROVED" }, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    const verified = await verifiedCustomerIds(featured.map((review) => review.customerId));
    res.json({
      success: true,
      data: {
        reviews: featured.map((review) => publicJson(review, verified)),
        average: summary._avg.rating === null ? null : Math.round(summary._avg.rating * 10) / 10,
        count: summary._count._all,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load reviews" });
  }
});

const ownJson = (review: { id: number; rating: number; comment: string; status: ReviewStatus; featured: boolean; createdAt: Date; updatedAt: Date } | null) =>
  review && {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    status: review.status,
    featured: review.featured,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };

reviewsRouter.get("/me", authenticate, async (req: AuthRequest, res) => {
  try {
    const review = await prisma.review.findUnique({ where: { customerId: req.customerId! } });
    res.json({ success: true, data: ownJson(review) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load your review" });
  }
});

const reviewSchema = z
  .object({
    rating: z.number().int().min(1, "Choose 1 to 5 stars").max(5, "Choose 1 to 5 stars"),
    comment: z
      .string()
      .trim()
      .min(10, "Write at least 10 characters")
      .max(1000, "Keep it under 1000 characters"),
  })
  .strict();

// A review can be rewritten, but not in a tight loop.
const reviewLimit = rateLimit({ name: "review", windowMs: 15 * 60 * 1000, max: 10, message: "Too many review updates. Please try again later." });

reviewsRouter.put("/me", authenticate, reviewLimit, async (req: AuthRequest, res) => {
  const body = reviewSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const customerId = req.customerId!;
    // Any change needs approval again and is taken off the Home page until then.
    const review = await prisma.review.upsert({
      where: { customerId },
      create: { customerId, ...body.data },
      update: { ...body.data, status: "PENDING", featured: false },
    });
    void notifyAdmins(
      {
        type: "NEW_REVIEW",
        title: `New review · ${review.rating}★`,
        body: `"${review.comment.slice(0, 140)}" (waiting for approval)`,
        link: "/office/reviews",
      },
      ["ADMIN", "SALES_ADMIN"]
    );
    res.json({ success: true, message: "Thanks! Your review will appear once our team has checked it.", data: ownJson(review) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to save your review" });
  }
});

reviewsRouter.delete("/me", authenticate, async (req: AuthRequest, res) => {
  try {
    await prisma.review.deleteMany({ where: { customerId: req.customerId! } });
    res.json({ success: true, message: "Your review has been removed." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to remove your review" });
  }
});

// --- Office -----------------------------------------------------------------

export const adminReviewsRouter = Router();
adminReviewsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

const listQuery = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
});
const PAGE_SIZE = 20;

adminReviewsRouter.get("/", async (req, res) => {
  const query = listQuery.safeParse(req.query);
  if (!query.success) return res.status(400).json({ success: false, message: "Invalid filter" });
  const { status, page } = query.data;
  try {
    const where = status ? { status } : {};
    const [rows, total, counts] = await Promise.all([
      prisma.review.findMany({
        where,
        include: { customer: { select: { id: true, name: true, email: true, avatarUrl: true } } },
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.review.count({ where }),
      prisma.review.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
    const verified = await verifiedCustomerIds(rows.map((row) => row.customerId));
    res.json({
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        status: row.status,
        featured: row.featured,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        verified: verified.has(row.customerId),
        customer: row.customer,
      })),
      counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
      pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load reviews" });
  }
});

const updateSchema = z
  .object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
    featured: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.status !== undefined || value.featured !== undefined, "Nothing to update");

function notFound(res: Response, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    res.status(404).json({ success: false, message: "Review not found" });
    return true;
  }
  return false;
}

adminReviewsRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid review" });
  const body = updateSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const current = await prisma.review.findUnique({ where: { id }, select: { status: true, featured: true } });
    if (!current) return res.status(404).json({ success: false, message: "Review not found" });
    const status = body.data.status ?? current.status;
    const featured = status === "APPROVED" ? (body.data.featured ?? current.featured) : false;
    if (body.data.featured && status !== "APPROVED") {
      return res.status(409).json({ success: false, message: "Approve the review before showing it on the Home page" });
    }
    if (featured && !current.featured) {
      const shown = await prisma.review.count({ where: { status: "APPROVED", featured: true } });
      if (shown >= HOME_LIMIT) {
        return res.status(409).json({ success: false, message: `The Home page shows up to ${HOME_LIMIT} reviews. Remove one first.` });
      }
    }
    const review = await prisma.review.update({ where: { id }, data: { status, featured } });
    if (status !== current.status && status !== "PENDING") {
      void notifyCustomer(review.customerId, {
        type: `REVIEW_${status}`,
        title: status === "APPROVED" ? "Your review is live" : "Your review wasn't published",
        body:
          status === "APPROVED"
            ? "Thanks for your feedback! Your review is now shown on Lakoh Sport."
            : "Our team couldn't publish your review. You can edit it and send it again.",
        link: "/profile/review",
      });
    }
    res.json({ success: true, data: { id: review.id, status: review.status, featured: review.featured } });
  } catch (error) {
    if (notFound(res, error)) return;
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to update review" });
  }
});

adminReviewsRouter.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid review" });
  try {
    await prisma.review.delete({ where: { id } });
    res.json({ success: true, message: "Review deleted" });
  } catch (error) {
    if (notFound(res, error)) return;
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to delete review" });
  }
});
