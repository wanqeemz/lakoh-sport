// Middleware pengesahan data (validation) menggunakan Zod.
import { Request, Response, NextFunction } from "express";
import { ZodError, ZodSchema } from "zod";

// Semak req.body mengikut schema Zod. Jika data salah, balas 400
// bersama senarai ralat; jika betul, teruskan ke route.
/**
 * FUNGSI: validate
 * APA: Semak bentuk data yang dihantar (req.body) mengikut "schema" Zod sebelum route dijalankan.
 *   Schema ialah peraturan, contoh "email mesti format email", "nama 2 hingga 100 aksara".
 * CONTOH GUNA: router.post("/register", validate(registerAdminSchema), async (req, res) => ...).
 * KEPUTUSAN:
 *   - Data salah -> 400 "Validation failed" bersama senarai ralat (medan mana dan kenapa).
 *   - Data betul -> req.body digantikan dengan versi yang sudah dibersihkan oleh Zod, kemudian next().
 * KENAPA PENTING: data dari pelayar tidak boleh dipercayai. Semakan di server menghalang data kotor
 *   atau berbahaya masuk ke pangkalan data.
 */
export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: error.issues,
        });
      }

      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  };
}