// ROUTE ADMIN - PELANGGAN (/api/admin/customers): senarai, butiran dan gantung akaun pelanggan.
import { Router } from "express";
import { z } from "zod";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { SOLD_ORDER } from "../services/sales-report";

export const adminCustomersRouter = Router();
adminCustomersRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));
const profile = { id: true, name: true, email: true, phone: true, createdAt: true, updatedAt: true } as const;
const paging = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(10), search: z.string().trim().max(150).default("") });
const customerId = z.coerce.number().int().positive().safe();
const updateProfile = z.object({ name: z.string().trim().min(1, "Name is required").max(191), email: z.email("Enter a valid email address").max(191).transform(value => value.toLowerCase()), phone: z.union([z.string().trim().max(30).regex(/^[+\d\s().-]*$/, "Enter a valid phone number"), z.null()]).transform(value => value || null) }).strict();

// GET: senarai pelanggan dengan carian dan halaman.
adminCustomersRouter.get("/", async (req, res) => {
  const parsed = paging.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid pagination or search parameters" });
  const { page, pageSize, search } = parsed.data;
  const where: Prisma.CustomerWhereInput = search ? { OR: [{ name: { contains: search } }, { email: { contains: search } }, { phone: { contains: search } }] } : {};
  try {
    const [total, data] = await prisma.$transaction([
      prisma.customer.count({ where }),
      prisma.customer.findMany({ where, select: { ...profile, _count: { select: { orders: true } } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return res.json({ success: true, data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load customers" });
  }
});

// GET: butiran seorang pelanggan beserta pesanan dan tempahannya.
adminCustomersRouter.get("/:id", async (req, res) => {
  const id = customerId.safeParse(req.params.id);
  const query = paging.safeParse(req.query);
  if (!id.success || !query.success) return res.status(400).json({ success: false, message: "Invalid customer ID or pagination" });
  try {
    const customer = await prisma.customer.findUnique({ where: { id: id.data }, select: profile });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    const where = { customerId: id.data };
    const { page, pageSize } = query.data;
    const [total, orders, paid] = await prisma.$transaction([
      prisma.order.count({ where }),
      prisma.order.findMany({ where, select: { id: true, orderNumber: true, total: true, paymentStatus: true, status: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
      prisma.order.aggregate({ where: { ...where, ...SOLD_ORDER }, _sum: { total: true } }),
    ]);
    return res.json({ success: true, data: { ...customer, orders, paidTotal: paid._sum.total ?? "0", orderCount: total }, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load customer details" });
  }
});

// PATCH: kemas kini status akaun pelanggan (contoh: gantung / aktifkan).
adminCustomersRouter.patch("/:id", async (req, res) => {
  const id = customerId.safeParse(req.params.id);
  const body = updateProfile.safeParse(req.body);
  if (!id.success || !body.success) return res.status(400).json({ success: false, message: !body.success ? body.error.issues[0]?.message : "Invalid customer ID" });
  try {
    const customer = await prisma.customer.update({ where: { id: id.data }, data: body.data, select: profile });
    return res.json({ success: true, message: "Customer updated successfully", data: customer });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return res.status(409).json({ success: false, message: "This email address is already registered" });
      if (error.code === "P2025") return res.status(404).json({ success: false, message: "Customer not found" });
    }
    return res.status(500).json({ success: false, message: "Unable to update customer" });
  }
});
