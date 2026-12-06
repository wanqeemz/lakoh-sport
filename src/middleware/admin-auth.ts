// Middleware pengesahan ADMIN (Office).
// Menyemak token JWT admin dalam header Authorization sebelum route admin dibenarkan.

import { type Request, type Response, type NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import prisma from "../config/prisma";
import { AdminRole } from "../generated/prisma/client";

// Kunci rahsia untuk menandatangani dan menyemak token (dari .env).
const JWT_SECRET: string = process.env.JWT_SECRET ?? "";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not configured");
}

// Jenis request yang membawa id dan peranan admin selepas disahkan.
export type AdminAuthRequest = Request & {
  adminId?: number;
  adminRole?: AdminRole;
};

type AdminTokenPayload = JwtPayload & {
  adminId: number;
  role: "admin";
};

/**
 * Presence for the store chat box: every office request marks the admin as
 * seen (at most once every 30 s, without touching updatedAt). The office
 * sidebar checks messages every 20 s while it is open and visible.
 */
// Rekod bila admin kali terakhir ditanda 'online' (untuk chat kedai).
const lastWrite = new Map<number, number>();
function markSeen(adminId: number) {
  const now = Date.now();
  if (now - (lastWrite.get(adminId) ?? 0) < 30_000) return;
  lastWrite.set(adminId, now);
  prisma.$executeRaw`UPDATE \`admins\` SET \`lastSeenAt\` = UTC_TIMESTAMP(3) WHERE \`id\` = ${adminId}`.catch((error: unknown) =>
    console.error("Unable to record admin presence:", error)
  );
}

// Semak token admin: wujud, sah, belum tamat tempoh, dan akaun admin masih aktif.
// Jika lulus, simpan adminId dan adminRole dalam req lalu teruskan ke route.
export async function authenticateAdmin(
  req: AdminAuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Admin authentication required",
    });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Admin authentication required",
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    if (
      typeof decoded === "string" ||
      typeof decoded.adminId !== "number" ||
      decoded.role !== "admin"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid admin token",
      });
    }

    const admin = await prisma.admin.findUnique({
      where: { id: decoded.adminId },
      select: {
        id: true,
        role: true,
      },
    });

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin account not found",
      });
    }

    req.adminId = admin.id;
    req.adminRole = admin.role;
    markSeen(admin.id);

    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired admin token",
      });
    }

    console.error("Admin authentication failed:", error);

    return res.status(500).json({
      success: false,
      message: "Authentication service unavailable",
    });
  }
}
