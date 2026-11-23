
import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

const JWT_SECRET: string = process.env.JWT_SECRET ?? "";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not configured");
}

export function generateToken(payload: { customerId: number }): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: "7d",
  });
}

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
