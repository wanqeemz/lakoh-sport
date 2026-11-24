
import { Router } from "express";
import { afterOrderPaid } from "../services/order-notifications";
import { Prisma } from "../generated/prisma/client";
import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";

export const dummyPaymentRouter = Router();

dummyPaymentRouter.post(
  "/orders/:id/payments/dummy",
  authenticate,
  async (req: AuthRequest, res) => {
    try {
      // Never allow dummy payments in production.
      if (process.env.NODE_ENV !== "development") {
        return res.status(404).json({
          success: false,
          message: "Payment endpoint not available",
        });
      }

      const orderId = Number(req.params.id);
      const customerId = req.customerId;

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      if (typeof customerId !== "number") {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const payment = await prisma.$transaction(
        async (tx) => {
          // Lock the order row to prevent concurrent payment attempts.
          const rows = await tx.$queryRaw<
            Array<{ id: number; customerId: number }>
          >`
            SELECT id, customerId
            FROM orders
            WHERE id = ${orderId}
            FOR UPDATE
          `;

          const lockedOrder = rows[0];

          if (!lockedOrder || lockedOrder.customerId !== customerId) {
            throw new Error("ORDER_NOT_FOUND");
          }

          const order = await tx.order.findUniqueOrThrow({
            where: { id: orderId },
          });

          if (order.paymentStatus === "PAID") {
            throw new Error("ALREADY_PAID");
          }

          if (order.status === "CANCELLED") {
            throw new Error("ORDER_CANCELLED");
          }

          const createdPayment = await tx.payment.create({
            data: {
              orderId: order.id,
              provider: "DUMMY_FPX",
              amount: order.total,
              status: "PAID",
              paidAt: new Date(),
            },
          });

          await tx.order.update({
            where: { id: order.id },
            data: {
              paymentStatus: "PAID",
            },
          });

          return createdPayment;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        }
      );

      void afterOrderPaid(payment.orderId);

      return res.status(200).json({
        success: true,
        message: "Dummy FPX payment successful",
        data: {
          paymentId: payment.id,
          orderId: payment.orderId,
          provider: payment.provider,
          amount: payment.amount,
          status: payment.status,
          paidAt: payment.paidAt,
        },
      });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "ORDER_NOT_FOUND") {
          return res.status(404).json({
            success: false,
            message: "Order not found",
          });
        }

        if (error.message === "ALREADY_PAID") {
          return res.status(409).json({
            success: false,
            message: "Order has already been paid",
          });
        }

        if (error.message === "ORDER_CANCELLED") {
          return res.status(400).json({
            success: false,
            message: "Cannot pay for a cancelled order",
          });
        }
      }

      console.error("Dummy payment failed:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to process dummy payment",
      });
    }
  }
);