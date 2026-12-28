// ROUTE REKA BENTUK JERSI TERSIMPAN (/api/jersey-designs): simpan, buka, kongsi
// dan galeri reka bentuk pelanggan.
import { randomBytes } from "crypto";
import { Router, type Response } from "express";
import { z } from "zod";
import prisma from "../config/prisma";
import { Prisma, type DesignGalleryStatus } from "../generated/prisma/client";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { notifyAdmins, notifyCustomer } from "../services/notifications";
import { validate } from "../middleware/validate";
import { renameDesignSchema, savedDesignSchema } from "../schemas/order.schema";
import {
  customJerseyItemFields,
  loadCustomerUploads,
  type CustomJerseyDesignInput,
} from "../services/custom-jersey-order";

/**
 * Saved designs (profile › My Designs): a customer keeps jerseys from the
 * designer to open again later, without adding them to the cart.
 *
 *   GET    /api/jersey-designs        list (cards: name, preview, style, jerseys)
 *   GET    /api/jersey-designs/:id    one design with its players (to open in the designer)
 *   POST   /api/jersey-designs        save a new design
 *   PUT    /api/jersey-designs/:id    overwrite a design
 *   PATCH  /api/jersey-designs/:id    rename
 *   DELETE /api/jersey-designs/:id
 *   POST   /api/jersey-designs/:id/share-link   make a link teammates can open (view only)
 *   DELETE /api/jersey-designs/:id/share-link   stop the link working
 *   GET    /api/jersey-designs/shared/:token    public: the shared design (no player names)
 */
// router: reka bentuk jersi yang disimpan pelanggan (My Designs), dipasang di /api/jersey-designs.
const router = Router();

export const MAX_SAVED_DESIGNS = 50;

type SavedDesignBody = CustomJerseyDesignInput & { name: string };

// FUNGSI: customerOf - ambil id pelanggan daripada token; jika tiada, balas 401.
function customerOf(req: AuthRequest, res: Response): number | null {
  if (typeof req.customerId !== "number") {
    res.status(401).json({ success: false, message: "Authentication required" });
    return null;
  }
  return req.customerId;
}

// FUNGSI: idOf - id reka bentuk dari URL; jika tidak sah, balas 400.
function idOf(req: AuthRequest, res: Response): number | null {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Invalid design ID" });
    return null;
  }
  return id;
}

/** Design, players and preview as stored: image layers carry their file details. */
// Sediakan data reka bentuk untuk disimpan (semak gambar milik pelanggan).
/**
 * FUNGSI: storedFields
 * APA: Sediakan data reka bentuk untuk disimpan: nama, reka bentuk (JSON berlapis), senarai pemain dan gambar pratonton.
 * KESELAMATAN: setiap gambar dalam reka bentuk mesti dimuat naik oleh pelanggan ini sendiri (loadCustomerUploads).
 * Format yang sama digunakan untuk baris pesanan jersi custom, jadi reka bentuk tersimpan boleh terus dipesan.
 */
async function storedFields(customerId: number, body: SavedDesignBody) {
  const input: CustomJerseyDesignInput = {
    design: body.design,
    previewUploadId: body.previewUploadId,
    players: body.players,
  };
  const uploads = await loadCustomerUploads(prisma, customerId, [input]);
  const fields = customJerseyItemFields(input, uploads);
  return {
    name: body.name,
    design: fields.customDesign as Prisma.InputJsonObject,
    players: fields.players as Prisma.InputJsonArray,
    previewImageUrl: fields.previewImageUrl,
  };
}

// FUNGSI: summary - bentuk ringkas reka bentuk untuk kad My Designs (nama, pratonton, gaya, fabrik, bilangan pemain, status galeri).
function summary(design: {
  id: number;
  name: string;
  previewImageUrl: string;
  design: unknown;
  players: unknown;
  galleryStatus: DesignGalleryStatus;
  shareToken?: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  const body = (design.design ?? {}) as { style?: unknown; fabric?: unknown; printNames?: unknown };
  return {
    id: design.id,
    name: design.name,
    previewImageUrl: design.previewImageUrl,
    style: body.style ?? null,
    fabric: typeof body.fabric === "string" ? body.fabric : null,
    printNames: body.printNames !== false,
    playerCount: Array.isArray(design.players) ? design.players.length : 0,
    galleryStatus: design.galleryStatus,
    shareToken: design.shareToken ?? null,
    createdAt: design.createdAt,
    updatedAt: design.updatedAt,
  };
}

/** First name only: the gallery credits the designer without showing who they are. */
// FUNGSI: firstName - nama pertama pereka untuk galeri awam (privasi: nama penuh tidak dipaparkan).
function firstName(name: string) {
  const first = name.trim().split(/\s+/)[0]?.slice(0, 20) ?? "";
  return first.charAt(0).toLocaleUpperCase("en-MY") + first.slice(1);
}

// Home page gallery: approved designs, newest first. Public, so it comes before /:id.
// GALLERY_HOME_LIMIT: paling banyak 12 reka bentuk dipaparkan dalam galeri laman utama.
export const GALLERY_HOME_LIMIT = 12;

// GET /gallery: galeri awam reka bentuk yang diluluskan.
// ROUTE: GET /api/jersey-designs/gallery (AWAM) - reka bentuk yang DILULUSKAN Office, terbaru dahulu, untuk laman utama.
router.get("/gallery", async (_req, res) => {
  try {
    const designs = await prisma.jerseyDesign.findMany({
      where: { galleryStatus: "APPROVED" },
      orderBy: [{ galleryAt: "desc" }, { id: "desc" }],
      take: GALLERY_HOME_LIMIT,
      select: { id: true, name: true, previewImageUrl: true, design: true, customer: { select: { name: true } } },
    });
    return res.json({
      success: true,
      data: designs.map((design) => {
        const body = (design.design ?? {}) as { style?: unknown };
        return {
          id: design.id,
          name: design.name,
          previewImageUrl: design.previewImageUrl,
          style: body.style ?? null,
          designer: firstName(design.customer.name),
        };
      }),
    });
  } catch (error) {
    return failed(res, error, "Failed to fetch the design gallery");
  }
});

// A design shared by link (view only). Public, so it comes before /:id. Player names stay private.
// GET /shared/:token: buka reka bentuk melalui pautan kongsi.
/**
 * ROUTE: GET /api/jersey-designs/shared/:token (AWAM) - halaman lihat sahaja bagi pautan kongsi.
 * Token rawak yang panjang bermakna hanya orang yang ada pautan boleh melihatnya; tiada maklumat peribadi dipaparkan.
 */
router.get("/shared/:token", async (req, res) => {
  const token = String(req.params.token ?? "");
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(token)) return res.status(404).json({ success: false, message: "This link doesn't work any more" });
  try {
    const design = await prisma.jerseyDesign.findUnique({
      where: { shareToken: token },
      select: { name: true, previewImageUrl: true, design: true, players: true, updatedAt: true, customer: { select: { name: true } } },
    });
    if (!design) return res.status(404).json({ success: false, message: "This link doesn't work any more" });
    const body = (design.design ?? {}) as { style?: unknown; fabric?: unknown; printNames?: unknown; baseColor?: unknown; notes?: unknown };
    const players = Array.isArray(design.players) ? (design.players as { size?: unknown }[]) : [];
    const fabricCode = typeof body.fabric === "string" ? body.fabric : null;
    const fabric = fabricCode ? await prisma.jerseyFabric.findUnique({ where: { code: fabricCode }, select: { name: true } }) : null;
    const sizes: Record<string, number> = {};
    for (const player of players) {
      const size = typeof player.size === "string" ? player.size : "";
      if (size) sizes[size] = (sizes[size] ?? 0) + 1;
    }
    return res.json({
      success: true,
      data: {
        name: design.name,
        previewImageUrl: design.previewImageUrl,
        style: body.style ?? null,
        fabric: fabric?.name ?? fabricCode,
        printNames: body.printNames !== false,
        playerCount: players.length,
        sizes,
        designer: firstName(design.customer.name),
        updatedAt: design.updatedAt,
      },
    });
  } catch (error) {
    return failed(res, error, "Failed to fetch the shared design");
  }
});

// FUNGSI: failed - catat ralat dan balas mesej umum.
function failed(res: Response, error: unknown, message: string) {
  if (error instanceof Error && error.message === "INVALID_UPLOADS") {
    return res.status(400).json({
      success: false,
      message: "Some images in this design are no longer available. Please upload them again.",
    });
  }
  console.error(`${message}:`, error);
  return res.status(500).json({ success: false, message });
}

// GET: senarai reka bentuk milik pelanggan.
// ROUTE: GET /api/jersey-designs - semua reka bentuk tersimpan pelanggan ini, terbaru dahulu (seorang pelanggan boleh simpan sehingga 50, MAX_SAVED_DESIGNS).
router.get("/", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  if (customerId === null) return;

  try {
    const designs = await prisma.jerseyDesign.findMany({
      where: { customerId },
      orderBy: { updatedAt: "desc" },
    });
    return res.json({ success: true, data: designs.map(summary), limit: MAX_SAVED_DESIGNS });
  } catch (error) {
    return failed(res, error, "Failed to fetch your saved designs");
  }
});

// ROUTE: GET /api/jersey-designs/:id - satu reka bentuk penuh untuk dibuka semula dalam designer (hanya milik sendiri).
router.get("/:id", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const design = await prisma.jerseyDesign.findFirst({ where: { id, customerId } });
    if (!design) return res.status(404).json({ success: false, message: "Design not found" });

    return res.json({
      success: true,
      data: { ...summary(design), design: design.design, players: design.players },
    });
  } catch (error) {
    return failed(res, error, "Failed to fetch the design");
  }
});

// POST: simpan reka bentuk baru.
// ROUTE: POST /api/jersey-designs - simpan reka bentuk BARU (butang Save to My Designs).
router.post("/", authenticate, validate(savedDesignSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  if (customerId === null) return;

  try {
    const count = await prisma.jerseyDesign.count({ where: { customerId } });
    if (count >= MAX_SAVED_DESIGNS) {
      return res.status(400).json({
        success: false,
        message: `You can keep up to ${MAX_SAVED_DESIGNS} saved designs. Delete one in My Designs to save a new one.`,
      });
    }

    const fields = await storedFields(customerId, req.body as SavedDesignBody);
    const design = await prisma.jerseyDesign.create({ data: { customerId, ...fields } });

    return res.status(201).json({ success: true, message: "Design saved", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to save the design");
  }
});

// PUT: kemas kini reka bentuk.
// ROUTE: PUT /api/jersey-designs/:id - tulis ganti reka bentuk sedia ada dengan versi terkini.
router.put("/:id", authenticate, validate(savedDesignSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const existing = await prisma.jerseyDesign.findFirst({ where: { id, customerId }, select: { id: true, galleryStatus: true } });
    if (!existing) return res.status(404).json({ success: false, message: "Design not found" });

    const fields = await storedFields(customerId, req.body as SavedDesignBody);
    // A shared design that changes looks different now: it is checked again before the Home page shows it.
    const recheck = existing.galleryStatus === "APPROVED" || existing.galleryStatus === "REJECTED";
    const design = await prisma.jerseyDesign.update({
      where: { id },
      data: { ...fields, ...(recheck ? { galleryStatus: "PENDING" as const, galleryAt: null } : {}) },
    });
    if (recheck) notifyGalleryRequest(design.name);

    return res.json({ success: true, message: "Design updated", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to update the design");
  }
});

// ROUTE: PATCH /api/jersey-designs/:id - tukar nama reka bentuk.
router.patch("/:id", authenticate, validate(renameDesignSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const result = await prisma.jerseyDesign.updateMany({
      where: { id, customerId },
      data: { name: (req.body as { name: string }).name },
    });
    if (result.count === 0) return res.status(404).json({ success: false, message: "Design not found" });

    const design = await prisma.jerseyDesign.findUniqueOrThrow({ where: { id } });
    return res.json({ success: true, message: "Design renamed", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to rename the design");
  }
});

// FUNGSI: notifyGalleryRequest - maklumkan Office bila pelanggan menawarkan reka bentuk untuk galeri laman utama.
function notifyGalleryRequest(name: string) {
  void notifyAdmins(
    {
      type: "DESIGN_GALLERY_REQUEST",
      title: "Design shared for the Home page",
      body: `“${name}” is waiting for approval.`,
      link: "/office/designs",
    },
    ["ADMIN", "SALES_ADMIN"]
  );
}

// Share a saved design to the Home page gallery (after approval), or stop sharing it.
// shareSchema: { share: true/false } - tawar atau tarik balik reka bentuk daripada galeri.
const shareSchema = z.object({ share: z.boolean() }).strict();

// PATCH /:id/share: minta reka bentuk dipaparkan dalam galeri.
/**
 * ROUTE: PATCH /api/jersey-designs/:id/share - tawarkan reka bentuk untuk galeri laman utama.
 * Status menjadi PENDING dan Office perlu meluluskannya (Customer Designs) sebelum ia dipaparkan secara awam.
 */
router.patch("/:id/share", authenticate, validate(shareSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const current = await prisma.jerseyDesign.findFirst({ where: { id, customerId }, select: { galleryStatus: true } });
    if (!current) return res.status(404).json({ success: false, message: "Design not found" });

    const { share } = req.body as { share: boolean };
    // Already approved stays approved; a rejected design can be sent again.
    const galleryStatus: DesignGalleryStatus = !share ? "PRIVATE" : current.galleryStatus === "APPROVED" ? "APPROVED" : "PENDING";
    const design = await prisma.jerseyDesign.update({
      where: { id },
      data: { galleryStatus, ...(galleryStatus === "APPROVED" ? {} : { galleryAt: null }) },
    });
    if (galleryStatus === "PENDING" && current.galleryStatus !== "PENDING") notifyGalleryRequest(design.name);

    return res.json({
      success: true,
      message: share ? "Design shared" : "Design is private again",
      data: summary(design),
    });
  } catch (error) {
    return failed(res, error, "Failed to update sharing");
  }
});

// POST /:id/share-link: cipta pautan kongsi untuk rakan sepasukan.
// ROUTE: POST /api/jersey-designs/:id/share-link - cipta pautan kongsi (token rawak 12 bait) untuk ditunjukkan kepada rakan sepasukan.
router.post("/:id/share-link", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const current = await prisma.jerseyDesign.findFirst({ where: { id, customerId }, select: { shareToken: true } });
    if (!current) return res.status(404).json({ success: false, message: "Design not found" });
    const design = current.shareToken
      ? await prisma.jerseyDesign.findUniqueOrThrow({ where: { id } })
      : await prisma.jerseyDesign.update({ where: { id }, data: { shareToken: randomBytes(12).toString("base64url") } });
    return res.json({ success: true, message: "Share link ready", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to make the share link");
  }
});

// ROUTE: DELETE /api/jersey-designs/:id/share-link - matikan pautan kongsi; pautan lama terus tidak berfungsi.
router.delete("/:id/share-link", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const result = await prisma.jerseyDesign.updateMany({ where: { id, customerId }, data: { shareToken: null } });
    if (result.count === 0) return res.status(404).json({ success: false, message: "Design not found" });
    const design = await prisma.jerseyDesign.findUniqueOrThrow({ where: { id } });
    return res.json({ success: true, message: "The share link no longer works", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to turn the share link off");
  }
});

// DELETE: padam reka bentuk.
// ROUTE: DELETE /api/jersey-designs/:id - padam reka bentuk tersimpan.
router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const result = await prisma.jerseyDesign.deleteMany({ where: { id, customerId } });
    if (result.count === 0) return res.status(404).json({ success: false, message: "Design not found" });

    return res.json({ success: true, message: "Design deleted" });
  } catch (error) {
    return failed(res, error, "Failed to delete the design");
  }
});

export default router;

// --- Office: approve shared designs for the Home page gallery ----------------
//   GET   /api/admin/jersey-designs?status=PENDING&page=1
//   PATCH /api/admin/jersey-designs/:id   { status: "APPROVED" | "REJECTED" }

// --- Route Office: semak dan lulus reka bentuk untuk galeri ---
export const adminJerseyDesignsRouter = Router();
// Route Office untuk galeri reka bentuk: Admin dan Sales Admin.
adminJerseyDesignsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"));

const ADMIN_PAGE_SIZE = 24;
// galleryStates: status galeri yang Office lihat: PENDING (menunggu), APPROVED (dipaparkan), REJECTED (ditolak).
const galleryStates = ["PENDING", "APPROVED", "REJECTED"] as const;
// adminListQuery: penapis senarai Office (status dan halaman).
const adminListQuery = z.object({
  status: z.enum(galleryStates).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

// ROUTE OFFICE: GET /api/admin/jersey-designs - reka bentuk yang ditawarkan untuk galeri, ikut status.
adminJerseyDesignsRouter.get("/", async (req, res) => {
  const query = adminListQuery.safeParse(req.query);
  if (!query.success) return res.status(400).json({ success: false, message: "Invalid filter" });
  const { status, page } = query.data;

  try {
    // Private designs are the customer's own: the office only sees shared ones.
    const where: Prisma.JerseyDesignWhereInput = { galleryStatus: status ?? { in: [...galleryStates] } };
    const [rows, total, counts] = await Promise.all([
      prisma.jerseyDesign.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * ADMIN_PAGE_SIZE,
        take: ADMIN_PAGE_SIZE,
        include: { customer: { select: { id: true, name: true, email: true } } },
      }),
      prisma.jerseyDesign.count({ where }),
      prisma.jerseyDesign.groupBy({
        by: ["galleryStatus"],
        where: { galleryStatus: { in: [...galleryStates] } },
        _count: { _all: true },
      }),
    ]);
    return res.json({
      success: true,
      data: rows.map((row) => ({ ...summary(row), galleryAt: row.galleryAt, customer: row.customer })),
      counts: Object.fromEntries(counts.map((row) => [row.galleryStatus, row._count._all])),
      pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) },
      homeLimit: GALLERY_HOME_LIMIT,
    });
  } catch (error) {
    return failed(res, error, "Failed to load shared designs");
  }
});

// reviewSchema: keputusan Office, APPROVED atau REJECTED.
const reviewSchema = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).strict();

// ROUTE OFFICE: PATCH /api/admin/jersey-designs/:id - luluskan (terus dipaparkan di laman utama) atau tolak reka bentuk; pelanggan dimaklumkan.
adminJerseyDesignsRouter.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid design ID" });
  const body = reviewSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message ?? "Invalid status" });

  try {
    const current = await prisma.jerseyDesign.findUnique({ where: { id }, select: { galleryStatus: true } });
    // A customer who stopped sharing has the final say.
    if (!current || current.galleryStatus === "PRIVATE") {
      return res.status(404).json({ success: false, message: "This design is no longer shared" });
    }
    const { status } = body.data;
    const design = await prisma.jerseyDesign.update({
      where: { id },
      data: { galleryStatus: status, galleryAt: status === "APPROVED" ? new Date() : null },
    });
    if (status !== current.galleryStatus) {
      void notifyCustomer(design.customerId, {
        type: `DESIGN_GALLERY_${status}`,
        title: status === "APPROVED" ? "Your design is on the Home page" : "Your design wasn't added to the gallery",
        body:
          status === "APPROVED"
            ? `“${design.name}” is now shown in the Lakoh Sport design gallery.`
            : `“${design.name}” wasn't added to the gallery. It stays saved in My Designs.`,
        link: "/profile/designs",
      });
    }
    return res.json({ success: true, data: { ...summary(design), galleryAt: design.galleryAt } });
  } catch (error) {
    return failed(res, error, "Failed to update the design");
  }
});
