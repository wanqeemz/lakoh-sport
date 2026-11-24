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

import {
  Prisma,
  OrderStatus,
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


export default router;