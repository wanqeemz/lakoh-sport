// Middleware pengesahan PELANGGAN.
// Menyemak token JWT pelanggan (Authorization: Bearer <token>) untuk route yang perlu log masuk.

import { type Request, type Response, type NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";

// Kunci rahsia JWT dari .env.
const JWT_SECRET: string = process.env.JWT_SECRET ?? "";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not configured");
}

// Jenis request yang membawa customerId selepas token disahkan.
export type AuthRequest = Request & {
  customerId?: number;
};

type CustomerTokenPayload = JwtPayload & {
  customerId: number;
};

// Semak token pelanggan. Jika tiada atau tidak sah, balas 401.
// Jika sah, simpan customerId dalam req supaya route tahu siapa pelanggan itu.
export function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    if (
      typeof decoded === "string" ||
      typeof decoded.customerId !== "number"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid token",
      });
    }

    const customerPayload = decoded as CustomerTokenPayload;
    req.customerId = customerPayload.customerId;

    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
}
