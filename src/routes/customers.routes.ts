import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";

import { validate } from "../middleware/validate";

import { 
    registerCustomerSchema,
    loginCustomerSchema
} from "../schemas/customer.schema";

import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { generateToken } from "../utils/jwt";
import {
  authenticate,
  AuthRequest,
} from "../middleware/auth";

const router = Router();

router.get(
  "/me",
  authenticate,
  async (req: AuthRequest, res) => {
     if (typeof req.customerId !== "number") {
  return res.status(401).json({
    success: false,
    message: "Authentication required",
  });
}

    try {
      const customer = await prisma.customer.findUnique({
        where: {
          id: req.customerId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          createdAt: true,
        },
      });

     
      if (!customer) {
        return res.status(404).json({
          success: false,
          message: "Customer not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: customer,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch customer profile",
      });
    }
  }
);

router.post(
  "/login",
  validate(loginCustomerSchema),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const customer = await prisma.customer.findUnique({
        where: {
          email,
        },
      });

      if (!customer) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const passwordMatch = await bcrypt.compare(
        password,
        customer.passwordHash
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const token = generateToken({
        customerId: customer.id,
      });

      return res.status(200).json({
        success: true,
        message: "Login successful",
        data: {
            customer: {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            },
            token,
        },
      });

    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to login",
      });
    }
  }
);

router.post(
  "/register",
  validate(registerCustomerSchema),
  async (req, res) => {

    try {

        const { name, email, password, phone } = req.body;

        const passwordHash = await bcrypt.hash(password, 12);

        const customer = await prisma.customer.create({
        data: {
            name,
            email,
            passwordHash,
            phone,
        },
        });

        return res.status(201).json({
        success: true,
        message: "Customer registered successfully",
        data: {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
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
        message: "Failed to register customer",
      });
    }
  }
);

const customerNameSchema = z.object({ name: z.string().trim().min(2, "Name must contain at least 2 characters").max(100) }).strict();
const customerPasswordSchema = z.object({
  currentPassword: z.string().min(1).max(1000),
  newPassword: z.string().min(8, "Use at least 8 characters").refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password must not exceed 72 UTF-8 bytes"),
}).strict();

router.patch("/me", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const body = customerNameSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const customer = await prisma.customer.update({ where: { id: req.customerId }, data: body.data, select: { id: true, name: true, email: true, phone: true, createdAt: true } });
    return res.json({ success: true, data: customer });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return res.status(404).json({ success: false, message: "Customer not found" });
    return res.status(500).json({ success: false, message: "Unable to update your profile" });
  }
});
router.post("/me/password", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") return res.status(401).json({ success: false, message: "Authentication required" });
  const body = customerPasswordSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId } });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    if (!await bcrypt.compare(body.data.currentPassword, customer.passwordHash)) return res.status(400).json({ success: false, message: "Current password is incorrect" });
    if (await bcrypt.compare(body.data.newPassword, customer.passwordHash)) return res.status(400).json({ success: false, message: "Choose a different new password" });
    const hash = await bcrypt.hash(body.data.newPassword, 12);
    const changed = await prisma.customer.updateMany({ where: { id: customer.id, passwordHash: customer.passwordHash }, data: { passwordHash: hash } });
    if (!changed.count) return res.status(409).json({ success: false, message: "Your account changed during this request. Please try again." });
    return res.json({ success: true, message: "Password updated successfully" });
  } catch { return res.status(500).json({ success: false, message: "Unable to change your password" }); }
});

export default router;