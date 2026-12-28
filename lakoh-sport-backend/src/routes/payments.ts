// ROUTE BAYARAN MANUAL (/api/payments): contohnya pindahan bank yang direkod oleh Office.

import { Router } from "express";
import { afterOrderPaid } from "../services/order-notifications";
import prisma from "../config/prisma";
import {
  authenticate,
  AuthRequest,
} from "../middleware/auth";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";

const router = Router();

// Customer: create or retrieve a manual payment record for an order.
// POST /orders/:orderId: rekod bayaran untuk satu pesanan.
router.post(
  "/orders/:orderId",
  authenticate,
  async (req: AuthRequest, res) => {
    try {

      if (typeof req.customerId !== "number") {
  return res.status(401).json({
    success: false,
    message: "Authentication required",
  });
}

      const orderId = Number(req.params.orderId);
      const customerId = req.customerId;

      

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      const order = await prisma.order.findFirst({
        where: {
  id: orderId,
  customerId,
},
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (order.status === "CANCELLED" || order.paymentStatus === "REFUNDED") {
        return res.status(400).json({
          success: false,
          message: "Cannot pay for a cancelled or refunded order",
        });
      }

      if (order.paymentStatus === "PAID") {
        return res.status(400).json({
          success: false,
          message: "This order has already been paid",
        });
      }

      // Only reuse a manual record (an open Stripe payment is not a bank transfer).
      const existingPayment = await prisma.payment.findFirst({
        where: {
          orderId: order.id,
          provider: "MANUAL_BANK_TRANSFER",
          status: "UNPAID",
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      if (existingPayment) {
        return res.status(200).json({
          success: true,
          message: "Existing payment record retrieved",
          data: {
            paymentId: existingPayment.id,
            amount: existingPayment.amount.toString(),
            method: existingPayment.provider,
            status: existingPayment.status,
          },
        });
      }

      const payment = await prisma.$transaction(async (tx) => {
        const createdPayment = await tx.payment.create({
          data: {
            orderId: order.id,
            amount: order.total,
            provider: "MANUAL_BANK_TRANSFER",
            status: "UNPAID",
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: "UNPAID" },
        });

        return createdPayment;
      });

      return res.status(201).json({
        success: true,
        message: "Manual payment record created",
        data: {
          paymentId: payment.id,
          amount: payment.amount.toString(),
          method: payment.provider,
          status: payment.status,
          instructions:
            "Please make a bank transfer and contact the store for payment verification.",
        },
      });
    } catch (error) {
      console.error("Create manual payment error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to create payment record",
      });
    }
  }
);

// Admin: list payment records (customer contact details only, never the password hash).
// GET: senarai semua bayaran (Office). Sales Admin boleh lihat; mengesahkan bayaran untuk Admin sahaja.
router.get("/", authenticateAdmin, authorizeAdmin("ADMIN", "SALES_ADMIN"), async (_req, res) => {
  try {
    const payments = await prisma.payment.findMany({
      include: {
        order: {
          include: {
            customer: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      data: payments,
    });
  } catch (error) {
    console.error("Get payments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve payments",
    });
  }
});

// Admin: confirm that money has actually been received.
// PATCH /:paymentId/confirm: Office sahkan bayaran telah diterima.
router.patch(
  "/:paymentId/confirm",
  authenticateAdmin,
  authorizeAdmin("ADMIN"),
  async (req, res) => {
    try {
      const paymentId = Number(req.params.paymentId);

      if (!Number.isInteger(paymentId) || paymentId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment ID",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({
          where: { id: paymentId },
        });

        if (!payment) {
          return { error: "NOT_FOUND" as const };
        }

        if (payment.provider !== "MANUAL_BANK_TRANSFER") {
          return { error: "GATEWAY_PAYMENT" as const };
        }

        // Retired record: the customer changed the order after it was created.
        if (payment.status === "FAILED") {
          return { error: "OUTDATED" as const };
        }

        if (payment.status === "PAID") {
          return { error: "ALREADY_PAID" as const };
        }

        const order = await tx.order.findUnique({
          where: { id: payment.orderId },
        });

        if (!order || order.status === "CANCELLED") {
          return { error: "ORDER_UNAVAILABLE" as const };
        }

        if (order.paymentStatus === "PAID") {
          return { error: "ORDER_ALREADY_PAID" as const };
        }

        const updatedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "PAID",
            paidAt: new Date(),
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: "PAID" },
        });

        return {
          payment: updatedPayment,
        };
      });

      if ("error" in result) {
        const responses = {
          GATEWAY_PAYMENT: {
            status: 400,
            message: "Gateway payments must be verified by the payment provider",
          },
          NOT_FOUND: {
            status: 404,
            message: "Payment not found",
          },
          OUTDATED: {
            status: 409,
            message: "This payment record is outdated because the customer changed the order. Use the latest payment record.",
          },
          ALREADY_PAID: {
            status: 409,
            message: "Payment has already been confirmed",
          },
          ORDER_UNAVAILABLE: {
            status: 400,
            message: "Order not found or has been cancelled",
          },
          ORDER_ALREADY_PAID: {
            status: 409,
            message: "Order has already been paid",
          },
        } as const;

        const response = responses[result.error];

        return res.status(response.status).json({
          success: false,
          message: response.message,
        });
      }

      void afterOrderPaid(result.payment.orderId);

      return res.status(200).json({
        success: true,
        message: "Payment confirmed successfully",
        data: result.payment,
      });
    } catch (error) {
      console.error("Confirm payment error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to confirm payment",
      });
    }
  }
);

export default router;
