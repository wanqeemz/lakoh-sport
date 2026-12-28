// Cipta TOKEN JWT untuk pelanggan dan admin selepas log masuk berjaya.

import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

/**
 * JWT_SECRET: kunci rahsia untuk menandatangani token. Ia dibaca dari fail .env di server
 * dan tidak pernah dihantar ke pelayar. Sesiapa yang tiada kunci ini tidak boleh
 * mencipta token palsu yang diterima oleh server.
 */
const JWT_SECRET: string = process.env.JWT_SECRET ?? "";

// Jika kunci rahsia tiada, server enggan bermula. Lebih selamat daripada berjalan tanpa perlindungan.
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not configured");
}

// Token pelanggan (mengandungi customerId).
/**
 * FUNGSI: generateToken
 * APA: Cipta token log masuk (JWT) untuk PELANGGAN selepas kata laluan atau kod email disahkan.
 * INPUT: payload = { customerId } iaitu id pelanggan dalam pangkalan data.
 * OUTPUT: teks token yang panjang, contoh "eyJhbGciOi...". Pelayar menyimpannya dalam
 *   localStorage ("customerToken") dan menghantarnya dalam header Authorization.
 * CARA: jwt.sign() membungkus customerId dan menandatanganinya dengan JWT_SECRET.
 *   Token tamat selepas 7 hari ("7d"); selepas itu pelanggan perlu log masuk semula.
 * NOTA: token bukan rahsia yang disulitkan; isinya boleh dibaca, tetapi tidak boleh DIUBAH
 *   tanpa merosakkan tandatangan. Itu sebabnya server boleh mempercayai customerId di dalamnya.
 */
export function generateToken(payload: { customerId: number }): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: "7d",
  });
}

// Token admin (mengandungi adminId).
/**
 * FUNGSI: generateAdminToken
 * APA: Cipta token log masuk untuk STAF Office (Admin atau Sales Admin).
 * INPUT: payload = { adminId }.
 * OUTPUT: token JWT yang mengandungi adminId dan role: "admin", tamat selepas 7 hari.
 * KENAPA ADA role: "admin": supaya token pelanggan tidak boleh digunakan di Office.
 *   Middleware admin-auth.ts menolak token yang tiada tanda ini.
 * NOTA: peranan sebenar (ADMIN / SALES_ADMIN) TIDAK disimpan dalam token; ia dibaca
 *   dari pangkalan data pada setiap permintaan, jadi perubahan peranan berkuat kuasa serta-merta.
 */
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
