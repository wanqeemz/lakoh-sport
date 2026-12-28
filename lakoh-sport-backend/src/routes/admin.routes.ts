// ROUTE ADMIN UTAMA (/api/admin): daftar & log masuk admin, dan PENGURUSAN PESANAN di Office
// (senarai, butiran, tukar status, pengeluaran jersi, invois).
import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";

import prisma from "../config/prisma";
import { validate } from "../middleware/validate";
import {
  registerAdminSchema,
  loginAdminSchema,
} from "../schemas/admin.schema";
import { generateAdminToken } from "../utils/jwt";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { changeOrderStatus } from "../utils/order-stock";
import { expireCheckoutSessions } from "../utils/stripe";
import { accountLimit, adminLoginLimit } from "../middleware/rate-limit";
import { sendEmail } from "../services/email.service";
import { escapeHtml } from "../utils/html";
import { newPasswordSchema } from "../utils/password-policy";
import { fromTheme, themeBodySchema, toTheme, type Theme } from "../utils/theme";
import { notifyReadyToShip, notifyShipped, notifyStageChanged, notifyStatusChanged, PRODUCTION_LOCKED, sendShippedEmail, STAGE_ORDER } from "../services/order-notifications";
import { invoicePdf } from "../services/invoice";
import { ORDER_STEPS, STEP_FIELDS, STEP_LABEL, orderStep, stepIndex, stepProblem, type OrderStep } from "../utils/order-progress";
import { z } from "zod";

import {
  Prisma,
  OrderStatus,
  ProductionStage,
} from "../generated/prisma/client";

import {
  authenticateAdmin,
  AdminAuthRequest,
} from "../middleware/admin-auth";
import { productionItemsWhere } from "../utils/team-artwork";

// router: route Office umum, dipasang di /api/admin (log masuk staf, profil, pesanan, pengeluaran, invois).
const router = Router();

// POST /register: daftar akaun admin baru.
/**
 * ROUTE: POST /api/admin/register (ADMIN) - cara lama mendaftar akaun staf melalui API.
 * Kini Office menggunakan Settings > Staff (admin-settings.routes.ts), yang juga meminta kata laluan Admin.
 */
router.post(
  "/register",
  authenticateAdmin,
  authorizeAdmin("ADMIN"),
  validate(registerAdminSchema),
  async (req, res) => {
    try {

      const { name, email, password, role = "SALES_ADMIN" } = req.body;

      if (role !== "ADMIN" && role !== "SALES_ADMIN") {
        return res.status(400).json({
          success: false,
          message: "Invalid admin role",
        });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const admin = await prisma.admin.create({
        data: {
          name,
          email,
          passwordHash,
          role,
        },
      });

      return res.status(201).json({
        success: true,
        message: "Admin registered successfully",
        data: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
        },
      });
    } catch (error) {
      console.error(error);

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return res.status(409).json({
          success: false,
          message: "Email is already registered",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Failed to register admin",
      });
    }
  }
);

// GET /me: maklumat admin yang sedang log masuk.
/**
 * ROUTE: GET /api/admin/me - profil staf yang sedang log masuk (id, nama, email, peranan).
 * Dipanggil oleh AdminGuard di Office setiap kali halaman dibuka, untuk sahkan sesi dan peranan.
 */
router.get(
  "/me",
  authenticateAdmin,
  async (req: AdminAuthRequest, res) => {
    try {
        if (typeof req.adminId !== "number") {
  return res.status(401).json({
    success: false,
    message: "Admin authentication required",
  });
}
      const admin = await prisma.admin.findUnique({
        where: {
          id: req.adminId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });

      if (!admin) {
        return res.status(404).json({
          success: false,
          message: "Admin not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: admin,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch admin profile",
      });
    }
  }
);

// GET / PUT /api/admin/me/theme — this admin's own light / dark theme for the office.
// ROUTE: GET dan PUT /api/admin/me/theme - tema light/dark milik akaun staf ini.
router.get("/me/theme", authenticateAdmin, async (req: AdminAuthRequest, res) => {
  if (typeof req.adminId !== "number") return res.status(401).json({ success: false, message: "Admin authentication required" });
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId }, select: { themePreference: true } });
    if (!admin) return res.status(404).json({ success: false, message: "Admin not found" });
    return res.json({ success: true, data: { theme: toTheme(admin.themePreference) } });
  } catch (error) {
    console.error("Failed to fetch admin theme:", error);
    return res.status(500).json({ success: false, message: "Unable to load your theme" });
  }
});

router.put("/me/theme", authenticateAdmin, validate(themeBodySchema), async (req: AdminAuthRequest, res) => {
  if (typeof req.adminId !== "number") return res.status(401).json({ success: false, message: "Admin authentication required" });
  const { theme } = req.body as { theme: Theme };
  try {
    await prisma.admin.update({ where: { id: req.adminId }, data: { themePreference: fromTheme(theme) } });
    return res.json({ success: true, data: { theme } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return res.status(404).json({ success: false, message: "Admin not found" });
    console.error("Failed to save admin theme:", error);
    return res.status(500).json({ success: false, message: "Unable to save your theme" });
  }
});

// --- Lupa kata laluan staf Office (peraturan sama seperti pelanggan) ---
// RESET_MINUTES: pautan reset sah selama 30 minit.
const RESET_MINUTES = 30;
// hashToken: pangkalan data hanya menyimpan SHA-256 token, bukan token dalam pautan.
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address").max(191) }).strict();
const resetSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid"),
  password: newPasswordSchema,
}).strict();

/**
 * ROUTE: POST /api/admin/forgot-password (AWAM) - email pautan reset kepada staf (Admin atau Sales Admin).
 * Jawapan sentiasa sama dan tidak menunggu email dihantar, supaya tidak mendedahkan email mana yang milik staf.
 */
router.post("/forgot-password", accountLimit, async (req, res) => {
  const body = forgotSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  const reply = { success: true, message: "If an Office account uses that email, we've sent a link to reset the password. Check your inbox." };
  try {
    const admin = await prisma.admin.findUnique({ where: { email: body.data.email }, select: { id: true, name: true, email: true } });
    if (!admin) return res.json(reply);

    const token = crypto.randomBytes(32).toString("hex");
    // One live link at a time: requesting a new one retires the old ones.
    await prisma.$transaction([
      prisma.adminPasswordReset.deleteMany({ where: { adminId: admin.id } }),
      prisma.adminPasswordReset.create({
        data: { adminId: admin.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) },
      }),
    ]);

    const frontend = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
    const link = `${frontend}/admin/reset-password?token=${token}`;
    const expiry = `The link works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email.`;
    void sendEmail({
      to: admin.email,
      subject: "Reset your Lakoh Sport Office password",
      text: [`Hi ${admin.name},`, "", "We received a request to reset your Lakoh Sport Office password. Open this link to choose a new one:", link, "", expiry].join("\n"),
      html: `
        <p>Hi ${escapeHtml(admin.name)},</p>
        <p>We received a request to reset your Lakoh Sport Office password.</p>
        <p><a href="${link}">Choose a new password</a></p>
        <p>${expiry}</p>
      `,
    })
      .then((sent) => {
        if (!sent) console.error(`Password reset email failed for admin ${admin.id}`);
      })
      .catch((error) => console.error(`Password reset email failed for admin ${admin.id}:`, error));
    return res.json(reply);
  } catch (error) {
    console.error("Admin forgot password failed:", error);
    return res.status(500).json({ success: false, message: "Unable to send the reset link. Please try again." });
  }
});

/**
 * ROUTE: POST /api/admin/reset-password (AWAM, perlu token dari email) - tetapkan kata laluan baru staf.
 * Pautan "dituntut" dahulu (usedAt) supaya tidak boleh dipakai dua kali.
 */
router.post("/reset-password", accountLimit, async (req, res) => {
  const body = resetSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const done = await prisma.$transaction(async (tx) => {
      const reset = await tx.adminPasswordReset.findUnique({ where: { tokenHash: hashToken(body.data.token) } });
      if (!reset || reset.usedAt || reset.expiresAt <= new Date()) return false;
      const claimed = await tx.adminPasswordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
      if (!claimed.count) return false;
      await tx.admin.update({ where: { id: reset.adminId }, data: { passwordHash } });
      return true;
    });
    if (!done) return res.status(400).json({ success: false, message: "This reset link has expired or was already used. Please request a new one." });
    return res.json({ success: true, message: "Your password has been reset. You can sign in now." });
  } catch (error) {
    console.error("Admin reset password failed:", error);
    return res.status(500).json({ success: false, message: "Unable to reset your password. Please try again." });
  }
});

// POST /login: log masuk admin dan terima token JWT.
/**
 * ROUTE: POST /api/admin/login  (LOG MASUK OFFICE)
 * PERLINDUNGAN: adminLoginLimit (10 cubaan / 15 minit).
 * LANGKAH: cari staf ikut email -> bcrypt.compare kata laluan -> mesej sama untuk email/kata laluan salah
 *   -> jana token admin (generateAdminToken, 7 hari) dan pulangkan bersama profil.
 */
router.post(
  "/login",
  adminLoginLimit,
  validate(loginAdminSchema),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const admin = await prisma.admin.findUnique({
        where: {
          email,
        },
      });

      if (!admin) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const passwordValid = await bcrypt.compare(
        password,
        admin.passwordHash
      );

      if (!passwordValid) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const token = generateAdminToken({
        adminId: admin.id,
      });

      return res.status(200).json({
        success: true,
        message: "Admin login successful",
        data: {
          admin: {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
            theme: toTheme(admin.themePreference),
          },
          token,
        },
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to login admin",
      });
    }
  }
);

// GET /orders: senarai semua pesanan untuk Office (tapis, cari, halaman).
/**
 * ROUTE: GET /api/admin/orders (ADMIN, SALES_ADMIN) - senarai semua pesanan untuk halaman Orders.
 * Boleh ditapis ikut status/bayaran, dicari ikut nombor pesanan atau pelanggan, dan dibahagikan kepada halaman.
 */
router.get(
  "/orders",
  authenticateAdmin,
  authorizeAdmin("ADMIN", "SALES_ADMIN"),
  async (req: AdminAuthRequest, res) => {
    try {

      const status = req.query.status;

        if (
            status &&
            !Object.values(OrderStatus).includes(status as OrderStatus)
            ) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status",
        });
        }

      const customerId = req.query.customerId;

        if (
        customerId &&
        (
            !Number.isInteger(Number(customerId)) ||
            Number(customerId) <= 0
        )
        ) {
        return res.status(400).json({
            success: false,
            message: "Invalid customer ID",
        });
        }

      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 10;

        if (
        !Number.isInteger(page) ||
        page < 1
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid page",
            });
        }

        if (
            !Number.isInteger(pageSize) ||
            pageSize < 1 ||
            pageSize > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid page size",
            });
        }

        const skip = (page - 1) * pageSize;

    //   const orders = await prisma.order.findMany({
    //     include: {
    //       customer: {
    //         select: {
    //           id: true,
    //           name: true,
    //           email: true,
    //           phone: true,
    //         },
    //       },
    //       items: {
    //         include: {
    //           product: true,
    //         },
    //       },
    //     },
    //     orderBy: {
    //       createdAt: "desc",
    //     },
    //   });

    // const orders = await prisma.order.findMany({
    // where: status
    //     ? {
    //         status: status as OrderStatus,
    //     }
    //     : undefined,

    // include: {
    //     customer: {
    //     select: {
    //         id: true,
    //         name: true,
    //         email: true,
    //         phone: true,
    //     },
    //     },
    //     items: {
    //     include: {
    //         product: true,
    //     },
    //     },
    // },

    // orderBy: {
    //     createdAt: "desc",
    // },
    // });

    // Same filter for the rows and the total, so pagination stays consistent.
    const where: Prisma.OrderWhereInput = {
      ...(status ? { status: status as OrderStatus } : {}),
      ...(customerId ? { customerId: Number(customerId) } : {}),
    };

    const orders = await prisma.order.findMany({
    where,

    include: {
        customer: {
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
        },
        },
        items: {
        include: {
            product: true,
        },
        },
    },

    orderBy: {
        createdAt: "desc",
    },

    skip,
    take: pageSize,

    });

    const total = await prisma.order.count({ where });

    return res.status(200).json({
        success: true,
        data: orders,
        pagination: {
            page,
            pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
        },
    });

    } catch (error) {
        
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch orders",
      });
    }
  }
);

// GET /orders/:id: butiran penuh satu pesanan.
// ROUTE: GET /api/admin/orders/:id (ADMIN, SALES_ADMIN) - butiran penuh satu pesanan: pelanggan, barang, pemain, reka bentuk, bayaran, sejarah status dan pengeluaran.
router.get(
  "/orders/:id",
  authenticateAdmin,
  authorizeAdmin("ADMIN", "SALES_ADMIN"),
  async (req: AdminAuthRequest, res) => {
    try {
      const orderId = Number(req.params.id);

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      const order = await prisma.order.findUnique({
        where: {
          id: orderId,
        },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
          items: {
            include: {
              product: true,
              players: { orderBy: { id: "asc" } },
              jerseyTemplate: true,
            },
          },
          statusHistory: { orderBy: { createdAt: "asc" } },
          stageHistory: { orderBy: { createdAt: "asc" } },
          invoice: { select: { number: true, issuedAt: true } },
        },
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch order",
      });
    }
  }
);


// PATCH /orders/:id/status: tukar status pesanan (contoh: Confirmed -> Processing).
// ROUTE: PATCH /api/admin/orders/:id/status (ADMIN, SALES_ADMIN; CANCELLED: ADMIN sahaja) - tukar status pesanan terus (menggunakan changeOrderStatus, dengan semakan peralihan).
router.patch(
  "/orders/:id/status",
  authenticateAdmin,
  authorizeAdmin("ADMIN", "SALES_ADMIN"),
  async (req: AdminAuthRequest, res) => {
    try {
      const orderId = Number(req.params.id);
      const { status } = req.body;

      // Validate order ID
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      // Validate order status
      if (
        typeof status !== "string" ||
        !Object.values(OrderStatus).includes(status as OrderStatus)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid order status",
        });
      }

      // Cancelling returns stock and closes payments: Admins only.
      if (status === "CANCELLED" && req.adminRole !== "ADMIN") {
        return res.status(403).json({ success: false, message: "Only an Admin can cancel an order." });
      }

      // Shared logic: checks the transition, writes status history,
      // and returns stock when the order is cancelled.
      const result = await prisma.$transaction((tx) =>
        changeOrderStatus(tx, orderId, status as OrderStatus)
      );

      if ("error" in result) {
        if (result.error === "NOT_FOUND") {
          return res.status(404).json({
            success: false,
            message: "Order not found",
          });
        }

        if (result.error === "ALREADY_SHIPPED") {
          return res.status(400).json({
            success: false,
            message: "This order has already been shipped, so it can't be cancelled. Handle it as a return instead.",
          });
        }

        return res.status(400).json({
          success: false,
          message: `Cannot change order status from ${result.currentStatus} to ${status}`,
        });
      }

      // Open payment links of a cancelled order can no longer be paid.
      expireCheckoutSessions(result.cancelledBills);
      void notifyStatusChanged(orderId, status as OrderStatus);

      return res.status(200).json({
        success: true,
        message: "Order status updated successfully",
        data: result.order,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update order status",
      });
    }
  }
);


/**
 * Move a paid custom jersey order through the design and production stages.
 * PATCH /api/admin/orders/:id/production  { stage, note? }
 *
 * - REVISION_REQUESTED needs a note telling the customer what to change.
 * - Production stages need an approved design first. Entering production
 *   moves the order to PROCESSING, which also stops design edits.
 * - READY marks an unshipped order "ready to ship".
 */
// PATCH /orders/:id/production: kemas kini peringkat pengeluaran jersi custom.
/**
 * ROUTE: PATCH /api/admin/orders/:id/production (ADMIN, SALES_ADMIN)  { stage, note? }
 * APA: Gerakkan jersi custom melalui peringkat reka bentuk dan pengeluaran:
 *   DESIGN_SUBMITTED -> DESIGN_UNDER_REVIEW -> (REVISION_REQUESTED atau DESIGN_APPROVED)
 *   -> SENT_TO_PRODUCTION -> IN_PRODUCTION -> PRODUCTION_COMPLETED -> READY.
 * PERATURAN:
 *   - REVISION_REQUESTED mesti ada nota (sekurang-kurangnya 5 aksara) supaya pelanggan tahu apa perlu diubah.
 *   - Peringkat pengeluaran hanya selepas reka bentuk DILULUSKAN.
 *   - Masuk pengeluaran menukar pesanan ke PROCESSING, dan pelanggan tidak boleh lagi mengubah reka bentuk.
 *   - Setiap perubahan direkod dalam OrderStageHistory (garis masa) dan pelanggan dimaklumkan.
 */
router.patch(
  "/orders/:id/production",
  authenticateAdmin,
  authorizeAdmin("ADMIN", "SALES_ADMIN"),
  async (req: AdminAuthRequest, res) => {
    const orderId = Number(req.params.id);
    const stage = req.body?.stage as ProductionStage;
    const rawNote = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    const note = rawNote ? rawNote.slice(0, 1000) : null;

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }
    if (!STAGE_ORDER.includes(stage)) {
      return res.status(400).json({ success: false, message: "Invalid production stage" });
    }
    if (stage === "REVISION_REQUESTED" && (!note || note.length < 5)) {
      return res.status(400).json({ success: false, message: "Tell the customer what to change in the design (at least 5 characters)." });
    }

    try {
      const outcome = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: { items: { where: productionItemsWhere, select: { id: true }, take: 1 } },
        });
        if (!order) return { error: [404, "Order not found"] as const };
        if (!order.items.length) return { error: [400, "Only custom jersey and team orders have production stages."] as const };
        if (order.paymentStatus !== "PAID") return { error: [400, "This order hasn't been paid yet."] as const };
        if (order.status === "CANCELLED" || order.status === "COMPLETED") {
          return { error: [400, `This order is ${order.status.toLowerCase()}.`] as const };
        }
        if (order.productionStage === stage) return { error: [400, "The order is already at this stage."] as const };
        const approved = order.productionStage === "DESIGN_APPROVED" || (order.productionStage !== null && PRODUCTION_LOCKED.includes(order.productionStage));
        if (PRODUCTION_LOCKED.includes(stage) && !approved) {
          return { error: [400, "Approve the design before sending it to production."] as const };
        }

        const data: Prisma.OrderUpdateInput = { productionStage: stage, productionNote: note };
        if (PRODUCTION_LOCKED.includes(stage) && (order.status === "PENDING" || order.status === "CONFIRMED")) {
          data.status = "PROCESSING";
          if (order.status === "PENDING") await tx.orderStatusHistory.create({ data: { orderId, status: "CONFIRMED" } });
          await tx.orderStatusHistory.create({ data: { orderId, status: "PROCESSING" } });
        }
        if (stage === "READY" && order.shippingStatus === "NOT_SHIPPED") {
          data.shippingStatus = "READY_TO_SHIP";
          data.readyToShipAt = new Date();
        }

        await tx.order.update({ where: { id: orderId }, data });
        const history = await tx.orderStageHistory.create({ data: { orderId, stage, note } });
        return { historyId: history.id };
      });

      if ("error" in outcome) {
        const [code, message] = outcome.error;
        return res.status(code).json({ success: false, message });
      }

      void notifyStageChanged(orderId, stage, note, outcome.historyId);

      const order = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { stageHistory: { orderBy: { createdAt: "asc" } }, statusHistory: { orderBy: { createdAt: "asc" } } },
      });
      return res.json({ success: true, message: "Production stage updated", data: order });
    } catch (error) {
      console.error("Update production stage failed:", error);
      return res.status(500).json({ success: false, message: "Failed to update the production stage" });
    }
  }
);


const ORDER_DETAIL_INCLUDE = {
  customer: { select: { id: true, name: true, email: true, phone: true } },
  items: { include: { product: true, players: { orderBy: { id: "asc" as const } }, jerseyTemplate: true } },
  statusHistory: { orderBy: { createdAt: "asc" as const } },
  stageHistory: { orderBy: { createdAt: "asc" as const } },
  invoice: { select: { number: true, issuedAt: true } },
} satisfies Prisma.OrderInclude;

const progressSchema = z
  .object({
    step: z.enum(ORDER_STEPS),
    courierName: z.string().trim().max(100, "Courier name must not exceed 100 characters").optional(),
    trackingNumber: z.string().trim().max(100, "Tracking number must not exceed 100 characters").optional(),
  })
  .strict();

// STATUS_CHAIN: urutan status pesanan biasa: PENDING -> CONFIRMED -> PROCESSING -> COMPLETED.
const STATUS_CHAIN: OrderStatus[] = ["PENDING", "CONFIRMED", "PROCESSING", "COMPLETED"];

/**
 * Move an order along Pending → Confirmed → Processing → Ready to Ship →
 * Shipped → Delivered. Updates the order status and the shipping status
 * together, records the history, and tells the customer.
 * PATCH /api/admin/orders/:id/progress  { step, courierName?, trackingNumber? }
 * Sending the current step again only updates the courier / tracking number.
 */
// PATCH /orders/:id/progress: gerakkan pesanan ke langkah seterusnya (termasuk penghantaran).
/**
 * ROUTE: PATCH /api/admin/orders/:id/progress (ADMIN, SALES_ADMIN)  { step, courierName?, trackingNumber? }
 * APA: Butang "langkah seterusnya" di Office: Pending -> Confirmed -> Processing -> Ready to Ship -> Shipped -> Delivered.
 * Status pesanan dan status penghantaran dikemas kini BERSAMA, sejarah direkod, dan pelanggan dimaklumkan.
 * Shipped memerlukan nama kurier dan nombor tracking. Hantar langkah yang sama sekali lagi hanya mengemas kini tracking.
 * Jersi custom mesti selesai pengeluaran sebelum boleh dihantar.
 */
router.patch("/orders/:id/progress", authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"), async (req: AdminAuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) return res.status(400).json({ success: false, message: "Invalid order ID" });
  const body = progressSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message ?? "Invalid request" });
  const to: OrderStep = body.data.step;

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: { where: productionItemsWhere, select: { id: true }, take: 1 } },
      });
      if (!order) return { error: [404, "Order not found"] as const };
      const from = orderStep(order);
      if (!from) return { error: [400, "This order is cancelled."] as const };

      const courierName = (body.data.courierName ?? order.courierName ?? "").trim() || null;
      const trackingNumber = (body.data.trackingNumber ?? order.trackingNumber ?? "").trim() || null;
      const sameStep = from === to;
      if (sameStep && stepIndex(to) < stepIndex("PROCESSING")) return { error: [400, `The order is already ${STEP_LABEL[to]}.`] as const };
      if (to === "DELIVERED" && !sameStep) {
        return { error: [400, "The customer confirms delivery with \"Order received\" on their order page."] as const };
      }
      if (!sameStep) {
        const problem = stepProblem(from, to, order, { courierName, trackingNumber });
        if (problem) return { error: [400, problem] as const };
      } else if (to === "SHIPPED" && !(courierName && trackingNumber)) {
        return { error: [400, "Enter the courier and tracking number."] as const };
      }

      // Custom jerseys are packed once production is finished.
      const custom = order.items.length > 0;
      const shipping = stepIndex(to) >= stepIndex("READY_TO_SHIP");
      if (custom && shipping && order.productionStage !== "READY" && order.productionStage !== "PRODUCTION_COMPLETED") {
        return { error: [400, "Finish production first (Design & production), then mark it ready to ship."] as const };
      }

      const now = new Date();
      const target = STEP_FIELDS[to];
      // Record each order status passed on the way (e.g. Confirmed → Delivered also passes Processing).
      const fromStatus = STATUS_CHAIN.indexOf(order.status);
      const toStatus = STATUS_CHAIN.indexOf(target.status);
      for (let index = fromStatus + 1; index <= toStatus; index++) {
        await tx.orderStatusHistory.create({ data: { orderId, status: STATUS_CHAIN[index]! } });
      }
      const data: Prisma.OrderUpdateInput = {
        status: target.status,
        shippingStatus: target.shippingStatus,
        readyToShipAt: shipping ? order.readyToShipAt ?? now : null,
        shippedAt: stepIndex(to) >= stepIndex("SHIPPED") ? order.shippedAt ?? now : null,
        deliveredAt: to === "DELIVERED" ? order.deliveredAt ?? now : null,
        // Courier and tracking can be filled in from Processing onwards.
        courierName,
        trackingNumber,
      };
      if (custom && shipping && order.productionStage === "PRODUCTION_COMPLETED") {
        data.productionStage = "READY";
        await tx.orderStageHistory.create({ data: { orderId, stage: "READY" } });
      }
      await tx.order.update({ where: { id: orderId }, data });
      return {
        from,
        statusChanged: target.status !== order.status ? target.status : null,
        shippedNow: to === "SHIPPED" && (from !== "SHIPPED" || trackingNumber !== order.trackingNumber || courierName !== order.courierName),
        readyNow: to === "READY_TO_SHIP" && from !== "READY_TO_SHIP",
        courierName,
        trackingNumber,
      };
    });

    if ("error" in outcome) {
      const [code, message] = outcome.error;
      return res.status(code).json({ success: false, message });
    }

    // Tell the customer about the step they can see (one message per change).
    if (outcome.shippedNow) {
      void notifyShipped(orderId, outcome.courierName, outcome.trackingNumber);
      void sendShippedEmail(orderId);
    } else if (outcome.readyNow) {
      void notifyReadyToShip(orderId);
    } else if (outcome.statusChanged) {
      void notifyStatusChanged(orderId, outcome.statusChanged);
    }

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: ORDER_DETAIL_INCLUDE });
    return res.json({ success: true, message: `Order moved to ${STEP_LABEL[to]}`, data: order });
  } catch (error) {
    console.error("Update order progress failed:", error);
    return res.status(500).json({ success: false, message: "Failed to update the order" });
  }
});

// Office: the order's invoice as a PDF (issued automatically once paid).
// GET /orders/:id/invoice: muat turun invois PDF pesanan.
// ROUTE: GET /api/admin/orders/:id/invoice (ADMIN, SALES_ADMIN) - muat turun invois PDF (dikeluarkan automatik selepas bayaran).
router.get("/orders/:id/invoice", authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"), async (req: AdminAuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) return res.status(400).json({ success: false, message: "Invalid order ID" });
  try {
    const invoice = await invoicePdf(orderId);
    if (!invoice) return res.status(404).json({ success: false, message: "The invoice is issued once the order is paid." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${invoice.number}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(invoice.pdf);
  } catch (error) {
    console.error("Invoice failed:", error);
    return res.status(500).json({ success: false, message: "Unable to create the invoice" });
  }
});

export default router;