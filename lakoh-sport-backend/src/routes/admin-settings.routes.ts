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

// adminSettingsRouter: route Office > Settings, dipasang di /api/admin/settings.
export const adminSettingsRouter = Router();
// Every Office account can see and change its own profile and password; the rest is for Admins only.
adminSettingsRouter.use(authenticateAdmin);
// adminOnly: penjaga peranan ADMIN, dipasang pada setiap route di bawah KECUALI profil dan kata laluan sendiri (untuk semua staf).
const adminOnly = authorizeAdmin("ADMIN");
// select: medan akaun staf yang selamat dihantar (tiada hash kata laluan).
const select = { id: true, name: true, email: true, role: true, createdAt: true } as const;
// profileSchema: nama (2 hingga 100 aksara), email (huruf kecil), dan kata laluan semasa (wajib hanya jika email ditukar).
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().max(191).pipe(z.email()).transform(value => value.toLowerCase()),
  currentPassword: z.string().max(1000).optional(),
}).strict();
// passwordSchema: kata laluan semasa + kata laluan baru yang mengikut peraturan kekuatan.
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(1000),
  newPassword: newPasswordSchema,
}).strict();

// Status sambungan perkhidmatan luar (email, Stripe, push) untuk dipaparkan di Office.
/**
 * FUNGSI: connectionStatus
 * APA: Status sambungan perkhidmatan luar untuk tab Connections: kunci Stripe ada atau tidak, mod ujian atau sebenar,
 *   rahsia webhook, kaedah bayaran, dan tetapan email (SMTP).
 * HANYA true/false dipulangkan, tidak pernah nilai kunci itu sendiri.
 */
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
// ROUTE: GET /api/admin/settings - profil staf yang log masuk. connections hanya untuk Admin (Sales Admin mendapat null).
adminSettingsRouter.get("/", async (req: AdminAuthRequest, res) => {
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId! }, select });
    if (!admin) return res.status(404).json({ success: false, message: "Admin account not found" });
    // Service connections are only for Admins (a Sales Admin sees just their own account).
    return res.json({ success: true, data: { profile: admin, connections: admin.role === "ADMIN" ? connectionStatus() : null } });
  } catch { return res.status(500).json({ success: false, message: "Unable to load settings" }); }
});
// PATCH: kemas kini profil admin (nama, email).
// ROUTE: PATCH /api/admin/settings/profile - tukar nama/email sendiri. Tukar email perlu kata laluan semasa, kerana email digunakan untuk log masuk.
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
/**
 * ROUTE: POST /api/admin/settings/password - tukar kata laluan sendiri (Admin dan Sales Admin).
 * Kata laluan semasa mesti betul, yang baru mesti berbeza. updateMany dengan hash lama mengelak dua perubahan serentak.
 */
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
// staffSchema: data akaun Sales Admin baru: nama, email, kata laluan untuknya, dan kata laluan Admin sendiri sebagai pengesahan.
const staffSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().max(191).pipe(z.email("Enter a valid email address")).transform(value => value.toLowerCase()),
  password: newPasswordSchema,
  currentPassword: z.string().min(1, "Enter your current password").max(1000),
}).strict();
// GET: semua akaun Office (admin dan sales admin).
// ROUTE: GET /api/admin/settings/staff (ADMIN) - senarai semua akaun Office, Admin dahulu.
adminSettingsRouter.get("/staff", adminOnly, async (_req, res) => {
  try {
    const staff = await prisma.admin.findMany({ select, orderBy: [{ role: "asc" }, { createdAt: "asc" }] });
    return res.json({ success: true, data: staff });
  } catch { return res.status(500).json({ success: false, message: "Unable to load staff accounts" }); }
});
// POST: tambah akaun Sales Admin (admin perlu sahkan dengan kata laluan sendiri).
/**
 * ROUTE: POST /api/admin/settings/staff (ADMIN) - tambah akaun Sales Admin.
 * Admin mesti masukkan kata laluannya sendiri. Akaun baru SENTIASA berperanan SALES_ADMIN (tidak boleh mencipta Admin dari sini).
 * Email yang sudah digunakan -> 409.
 */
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
/**
 * ROUTE: DELETE /api/admin/settings/staff/:id (ADMIN) - buang akaun Sales Admin.
 * Tidak boleh buang akaun sendiri atau mana-mana Admin. Selepas dibuang, token akaun itu terus ditolak oleh authenticateAdmin.
 */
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
// optionalText: medan teks pilihan; kosong disimpan sebagai null.
const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`).transform((value) => value || null).nullable().optional();
// companySchema: maklumat syarikat yang dicetak pada invois (nama, no. SSM, alamat, telefon, email, laman web, nota).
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
// ROUTE: GET /api/admin/settings/company (ADMIN) - maklumat syarikat semasa.
adminSettingsRouter.get("/company", adminOnly, async (_req, res) => {
  try {
    return res.json({ success: true, data: await getCompanySettings() });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load the company details" });
  }
});

// PUT: simpan maklumat syarikat.
// ROUTE: PUT /api/admin/settings/company (ADMIN) - simpan maklumat syarikat. Invois yang sudah dikeluarkan mengekalkan maklumat lama.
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
