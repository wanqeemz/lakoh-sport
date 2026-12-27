// ROUTE ADMIN - TETAPAN (/api/admin/settings): profil admin, kata laluan dan maklumat syarikat.
import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { newPasswordSchema } from "../utils/password-policy";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { paymentMethods } from "../utils/stripe";
import { getCompanySettings } from "../services/invoice";

export const adminSettingsRouter = Router();
// Every Office account can see and change its own profile and password; the rest is for Admins only.
adminSettingsRouter.use(authenticateAdmin);
const adminOnly = authorizeAdmin("ADMIN");
const select = { id: true, name: true, email: true, role: true, createdAt: true } as const;
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().max(191).pipe(z.email()).transform(value => value.toLowerCase()),
  currentPassword: z.string().max(1000).optional(),
}).strict();
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(1000),
  newPassword: newPasswordSchema,
}).strict();

// Status sambungan perkhidmatan luar (email, Stripe, push) untuk dipaparkan di Office.
export function connectionStatus() {
  const configured = (key: string) => Boolean(process.env[key]?.trim());
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  return {
    stripe: {
      secretKeyConfigured: /^(sk|rk)_(test|live)_\w+$/.test(key),
      testMode: /^(sk|rk)_test_/.test(key),
      webhookConfigured: /^whsec_\w+$/.test(process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? ""),
      methods: paymentMethods(),
    },
    email: { hostConfigured: configured("SMTP_HOST"), userConfigured: configured("SMTP_USER"), passwordConfigured: configured("SMTP_PASSWORD") },
  };
}
// GET: tetapan semasa admin.
adminSettingsRouter.get("/", async (req: AdminAuthRequest, res) => {
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId! }, select });
    if (!admin) return res.status(404).json({ success: false, message: "Admin account not found" });
    // Service connections are only for Admins (a Sales Admin sees just their own account).
    return res.json({ success: true, data: { profile: admin, connections: admin.role === "ADMIN" ? connectionStatus() : null } });
  } catch { return res.status(500).json({ success: false, message: "Unable to load settings" }); }
});
// PATCH: kemas kini profil admin (nama, email).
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
// POST: tukar kata laluan admin (perlu kata laluan semasa).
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

// --- Staff accounts: who can sign in to the Office ---------------------------
const staffSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().max(191).pipe(z.email("Enter a valid email address")).transform(value => value.toLowerCase()),
  password: newPasswordSchema,
  currentPassword: z.string().min(1, "Enter your current password").max(1000),
}).strict();
// GET: semua akaun Office (admin dan sales admin).
adminSettingsRouter.get("/staff", adminOnly, async (_req, res) => {
  try {
    const staff = await prisma.admin.findMany({ select, orderBy: [{ role: "asc" }, { createdAt: "asc" }] });
    return res.json({ success: true, data: staff });
  } catch { return res.status(500).json({ success: false, message: "Unable to load staff accounts" }); }
});
// POST: tambah akaun Sales Admin (admin perlu sahkan dengan kata laluan sendiri).
adminSettingsRouter.post("/staff", adminOnly, async (req: AdminAuthRequest, res) => {
  const parsed = staffSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || "Invalid staff account" });
  try {
    const me = await prisma.admin.findUnique({ where: { id: req.adminId! } });
    if (!me) return res.status(404).json({ success: false, message: "Admin account not found" });
    if (!await bcrypt.compare(parsed.data.currentPassword, me.passwordHash)) return res.status(400).json({ success: false, message: "Your current password is incorrect" });
    const { name, email, password } = parsed.data;
    // Only Sales Admins are added here; a full Admin can do everything, including adding staff.
    const staff = await prisma.admin.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 12), role: "SALES_ADMIN" }, select });
    return res.status(201).json({ success: true, data: staff, message: `${staff.name} can now sign in to the Office as a Sales Admin` });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return res.status(409).json({ success: false, message: "This email already has an Office account" });
    return res.status(500).json({ success: false, message: "Unable to add the staff account" });
  }
});

// DELETE: buang akaun Sales Admin. Akaun Admin (termasuk diri sendiri) tidak boleh dibuang di sini.
adminSettingsRouter.delete("/staff/:id", adminOnly, async (req: AdminAuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "Invalid staff account" });
  if (id === req.adminId) return res.status(400).json({ success: false, message: "You can't remove your own account" });
  try {
    const staff = await prisma.admin.findUnique({ where: { id }, select });
    if (!staff) return res.status(404).json({ success: false, message: "Staff account not found" });
    if (staff.role !== "SALES_ADMIN") return res.status(400).json({ success: false, message: "Only Sales Admin accounts can be removed here" });
    // Their sign-in stops at once (every request checks the account). Chat replies they sent stay, without their name.
    await prisma.admin.delete({ where: { id } });
    return res.json({ success: true, message: `${staff.name} can no longer sign in to the Office` });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return res.status(409).json({ success: false, message: "This account made jersey templates, so it can't be removed" });
    return res.status(500).json({ success: false, message: "Unable to remove the staff account" });
  }
});

// --- Company details printed on invoices ------------------------------------
const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`).transform((value) => value || null).nullable().optional();
const companySchema = z
  .object({
    name: z.string().trim().min(2, "Enter the company name").max(120),
    registrationNumber: optionalText(60),
    address: optionalText(500),
    phone: optionalText(40),
    email: z.string().trim().max(191).transform((value) => value || null).pipe(z.email("Enter a valid email").nullable()).nullable().optional(),
    website: optionalText(191),
    invoiceNote: optionalText(1000),
  })
  .strict();

// GET: maklumat syarikat (untuk invois dan laman web).
adminSettingsRouter.get("/company", adminOnly, async (_req, res) => {
  try {
    return res.json({ success: true, data: await getCompanySettings() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load the company details" });
  }
});

// PUT: simpan maklumat syarikat.
adminSettingsRouter.put("/company", adminOnly, async (req, res) => {
  const parsed = companySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || "Invalid company details" });
  try {
    const input = parsed.data;
    const data = {
      name: input.name,
      registrationNumber: input.registrationNumber ?? null,
      address: input.address ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      website: input.website ?? null,
      invoiceNote: input.invoiceNote ?? null,
    };
    await prisma.companySettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    return res.json({ success: true, message: "Company details saved. New invoices will use them.", data: await getCompanySettings() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to save the company details" });
  }
});
