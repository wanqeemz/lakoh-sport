// Cipta TOKEN JWT untuk pelanggan dan admin selepas log masuk berjaya.

import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

const JWT_SECRET: string = process.env.JWT_SECRET ?? "";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not configured");
}

// Token pelanggan (mengandungi customerId).
export function generateToken(payload: { customerId: number }): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: "7d",
  });
}

// Token admin (mengandungi adminId).
export function generateAdminToken(payload: { adminId: number }): string {
  return jwt.sign(
    {
      ...payload,
      role: "admin",
    },
    JWT_SECRET,
    {
      expiresIn: "7d",
    },
  );
}
