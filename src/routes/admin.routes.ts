import { Router } from "express";
import bcrypt from "bcrypt";

import prisma from "../config/prisma";
import { validate } from "../middleware/validate";
import {
  registerAdminSchema,
  loginAdminSchema,
} from "../schemas/admin.schema";
import { generateAdminToken } from "../utils/jwt";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { changeOrderStatus } from "../utils/order-stock";
import { cancelBillplzBills } from "../utils/billplz";
import { adminLoginLimit } from "../middleware/rate-limit";
import { fromTheme, themeBodySchema, toTheme, type Theme } from "../utils/theme";
import { notifyStageChanged, notifyStatusChanged, PRODUCTION_LOCKED, STAGE_ORDER } from "../services/order-notifications";

import {
  Prisma,
  OrderStatus,
  ProductionStage,
} from "../generated/prisma/client";

import {
  authenticateAdmin,
  AdminAuthRequest,
} from "../middleware/admin-auth";

const router = Router();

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

router.get(
  "/orders",
  authenticateAdmin,
  authorizeAdmin("ADMIN"),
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

router.get(
  "/orders/:id",
  authenticateAdmin,
  authorizeAdmin("ADMIN"),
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


router.patch(
  "/orders/:id/status",
  authenticateAdmin,
  authorizeAdmin("ADMIN"),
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
      cancelBillplzBills(result.cancelledBills);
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
router.patch(
  "/orders/:id/production",
  authenticateAdmin,
  authorizeAdmin("ADMIN"),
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
          include: { items: { where: { previewImageUrl: { not: null } }, select: { id: true }, take: 1 } },
        });
        if (!order) return { error: [404, "Order not found"] as const };
        if (!order.items.length) return { error: [400, "Only custom jersey orders have production stages."] as const };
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
        if (stage === "READY" && order.shippingStatus === "NOT_SHIPPED") data.shippingStatus = "READY_TO_SHIP";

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


export default router;