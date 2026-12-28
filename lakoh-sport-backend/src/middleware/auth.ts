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
// AuthRequest: permintaan Express biasa + customerId. Selepas authenticate() lulus, route boleh baca req.customerId untuk tahu siapa pelanggan itu.
export type AuthRequest = Request & {
  customerId?: number;
};

// CustomerTokenPayload: isi token pelanggan selepas dibuka (mesti ada customerId).
type CustomerTokenPayload = JwtPayload & {
  customerId: number;
};

// Semak token pelanggan. Jika tiada atau tidak sah, balas 401.
// Jika sah, simpan customerId dalam req supaya route tahu siapa pelanggan itu.
/**
 * FUNGSI: authenticate (middleware pelanggan)
 * APA: Penjaga pintu untuk route yang perlukan log masuk pelanggan (contoh pesanan, wishlist, profil).
 * BILA DIJALANKAN: sebelum kod route, contohnya router.get("/", authenticate, async (req, res) => ...).
 * LANGKAH:
 *   1. Header mesti "Authorization: Bearer <token>". Tiada -> 401 "Authentication required".
 *   2. jwt.verify() semak tandatangan dan tarikh tamat token dengan JWT_SECRET.
 *      Token palsu, diubah atau tamat -> 401.
 *   3. Isi token mesti ada customerId nombor (token admin ditolak di sini).
 *   4. Simpan req.customerId dan panggil next() untuk teruskan ke route.
 * KENAPA 401: kod piawai HTTP untuk "anda belum log masuk". Pelayar akan bawa pengguna ke halaman log masuk.
 */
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
