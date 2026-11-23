import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";

export const adminSettingsRouter = Router();
adminSettingsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));
const select = { id: true, name: true, email: true, role: true, createdAt: true } as const;
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().max(191).pipe(z.email()).transform(value => value.toLowerCase()),
  currentPassword: z.string().max(1000).optional(),
}).strict();
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(1000),
  newPassword: z.string().min(8, "Use at least 8 characters").refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password must not exceed 72 UTF-8 bytes"),
}).strict();

export function connectionStatus() {
  const configured = (key: string) => Boolean(process.env[key]?.trim());
  const raw = process.env.BILLPLZ_BACKEND_URL || process.env.BACKEND_PUBLIC_URL || "";
  let callbackReady = false;
  try { const url = new URL(raw); callbackReady = url.protocol === "https:" && !/localhost|127\.0\.0\.1|your-public-backend-url|\.example$/.test(url.hostname); } catch { /* Not configured */ }
  return {
    billplz: { apiKeyConfigured: configured("BILLPLZ_API_KEY"), collectionConfigured: configured("BILLPLZ_COLLECTION_ID"), signatureConfigured: configured("BILLPLZ_X_SIGNATURE_KEY"), callbackReady },
    email: { hostConfigured: configured("SMTP_HOST"), userConfigured: configured("SMTP_USER"), passwordConfigured: configured("SMTP_PASSWORD") },
  };
}
adminSettingsRouter.get("/", async (req: AdminAuthRequest, res) => {
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId! }, select });
    if (!admin) return res.status(404).json({ success: false, message: "Admin account not found" });
    return res.json({ success: true, data: { profile: admin, connections: connectionStatus() } });
  } catch { return res.status(500).json({ success: false, message: "Unable to load settings" }); }
});
adminSettingsRouter.patch("/profile", async (req: AdminAuthRequest, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || "Invalid profile" });
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId! } });
    if (!admin) return res.status(404).json({ success: false, message: "Admin account not found" });
    const { name, email, currentPassword } = parsed.data;
    if (email !== admin.email && (!currentPassword || !await bcrypt.compare(currentPassword, admin.passwordHash))) return res.status(400).json({ success: false, message: "Enter your correct current password to change your email" });
    const updated = await prisma.admin.update({ where: { id: admin.id }, data: { name, email }, select });
    return res.json({ success: true, data: updated, message: "Profile updated successfully" });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return res.status(409).json({ success: false, message: "This email is already registered" });
    return res.status(500).json({ success: false, message: "Unable to update profile" });
  }
});
adminSettingsRouter.post("/password", async (req: AdminAuthRequest, res) => {
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || "Invalid password" });
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId! } });
    if (!admin) return res.status(404).json({ success: false, message: "Admin account not found" });
    if (!await bcrypt.compare(parsed.data.currentPassword, admin.passwordHash)) return res.status(400).json({ success: false, message: "Current password is incorrect" });
    if (await bcrypt.compare(parsed.data.newPassword, admin.passwordHash)) return res.status(400).json({ success: false, message: "Choose a password different from your current password" });
    const hash = await bcrypt.hash(parsed.data.newPassword, 12);
    const result = await prisma.admin.updateMany({ where: { id: admin.id, passwordHash: admin.passwordHash }, data: { passwordHash: hash } });
    if (!result.count) return res.status(409).json({ success: false, message: "Account changed during this request. Please try again." });
    return res.json({ success: true, message: "Password changed successfully" });
  } catch { return res.status(500).json({ success: false, message: "Unable to change password" }); }
});
