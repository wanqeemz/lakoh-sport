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
// AdminAuthRequest: permintaan Express + adminId dan adminRole (ADMIN atau SALES_ADMIN), diisi oleh authenticateAdmin().
export type AdminAuthRequest = Request & {
  adminId?: number;
  adminRole?: AdminRole;
};

// AdminTokenPayload: isi token staf (adminId dan tanda role: "admin").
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
// lastWrite: ingatan sementara bila kali terakhir setiap admin ditanda 'online', supaya pangkalan data tidak ditulis pada setiap permintaan.
const lastWrite = new Map<number, number>();
/**
 * FUNGSI: markSeen
 * APA: Kemas kini masa terakhir admin aktif (lastSeenAt). Kotak chat kedai menggunakannya untuk
 *   menunjukkan "Lakoh Sport online" kepada pelanggan.
 * CARA: paling kerap sekali setiap 30 saat untuk setiap admin; jika gagal, hanya dicatat dalam log
 *   (tidak menghalang permintaan admin).
 */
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
/**
 * FUNGSI: authenticateAdmin (middleware staf Office)
 * APA: Penjaga pintu untuk SEMUA route Office.
 * LANGKAH:
 *   1. Mesti ada "Authorization: Bearer <token>". Tiada -> 401.
 *   2. jwt.verify() semak tandatangan dan tarikh tamat.
 *   3. Token mesti ada adminId dan role "admin". Token pelanggan ditolak.
 *   4. PENTING: akaun dicari semula dalam pangkalan data. Jika akaun sudah dibuang (contoh Sales Admin
 *      yang dibuang dari tab Staff), token lamanya terus ditolak walaupun belum tamat.
 *   5. Peranan dibaca dari pangkalan data (bukan dari token), simpan dalam req.adminRole,
 *      tandakan admin 'online', dan teruskan.
 * RALAT: token rosak/tamat -> 401; masalah pangkalan data -> 500.
 * NOTA: fungsi ini hanya sahkan SIAPA. Semakan BOLEH ATAU TIDAK (peranan) dibuat oleh authorizeAdmin.ts.
 */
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
