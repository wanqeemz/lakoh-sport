// Middleware kebenaran mengikut PERANAN admin (contoh: admin, sales, ops).
// Digunakan selepas authenticateAdmin.

import { type Response, type NextFunction } from "express";
import { AdminRole } from "../generated/prisma/client";
import { type AdminAuthRequest } from "./admin-auth";

// Hanya benarkan admin yang perananya ada dalam senarai allowedRoles.
// 401 = belum log masuk, 403 = log masuk tetapi tiada kebenaran.
/**
 * FUNGSI: authorizeAdmin (semak peranan)
 * APA: Hanya benarkan staf dengan peranan tertentu, contoh authorizeAdmin("ADMIN") untuk Facilities,
 *   atau authorizeAdmin("ADMIN", "SALES_ADMIN") untuk Products dan Messages.
 * INPUT: allowedRoles = senarai peranan yang dibenarkan.
 * OUTPUT: middleware Express. Mesti dipasang SELEPAS authenticateAdmin (yang mengisi req.adminRole).
 * KEPUTUSAN:
 *   - Tiada adminId/adminRole -> 401 (belum log masuk).
 *   - Peranan tiada dalam senarai -> 403 "You do not have permission to access this resource".
 *   - Dibenarkan -> next().
 * KENAPA DI SERVER: menyembunyikan menu di Office sahaja tidak cukup, kerana sesiapa boleh menghantar
 *   permintaan terus ke API. Semakan di sini memastikan Sales Admin benar-benar tidak boleh buka data Admin.
 */
export function authorizeAdmin(...allowedRoles: AdminRole[]) {
  return (
    req: AdminAuthRequest,
    res: Response,
    next: NextFunction
  ) => {
    if (!req.adminId || !req.adminRole) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required",
      });
    }

    if (!allowedRoles.includes(req.adminRole)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource",
      });
    }

    return next();
  };
}
