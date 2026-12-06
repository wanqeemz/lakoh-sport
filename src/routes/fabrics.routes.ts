// ROUTE JENIS KAIN: senarai untuk pelanggan (/api/jersey-fabrics) dan pengurusan di Office.
import { Router } from "express";
import { z } from "zod";

import prisma from "../config/prisma";
import { authenticateAdmin } from "../middleware/admin-auth";
import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { Prisma } from "../generated/prisma/client";
import { activeFabrics, fabricJson } from "../utils/fabrics";

/**
 * Custom jersey fabrics.
 *   GET    /api/jersey-fabrics              (public: fabrics on offer)
 *   GET    /api/admin/jersey-fabrics        (admin: all, including hidden)
 *   POST   /api/admin/jersey-fabrics        (admin)
 *   PUT    /api/admin/jersey-fabrics/:id    (admin)
 *   DELETE /api/admin/jersey-fabrics/:id    (admin; orders keep their own copy)
 */

export const fabricsRouter = Router();

// GET: senarai kain yang ditawarkan kepada pelanggan.
fabricsRouter.get("/", async (_req, res) => {
  try {
    res.json({ success: true, data: (await activeFabrics(prisma)).map(fabricJson) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load fabrics" });
  }
});

const fabricSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2, "Code needs at least 2 characters")
      .max(40)
      .regex(/^[A-Z0-9_]+$/, "Code can use letters, numbers and _ only"),
    name: z.string().trim().min(2, "Name is required").max(100),
    description: z.string().trim().min(10, "Write a short description (at least 10 characters)").max(500),
    surcharge: z.number().min(0, "Cannot be negative").max(1000).multipleOf(0.01, "Use at most 2 decimal places"),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(1000),
  })
  .strict();

// --- Route Office: tambah, ubah dan padam kain ---
export const adminFabricsRouter = Router();
adminFabricsRouter.use(authenticateAdmin, authorizeAdmin("ADMIN"));

adminFabricsRouter.get("/", async (_req, res) => {
  try {
    const fabrics = await prisma.jerseyFabric.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    res.json({ success: true, data: fabrics.map(fabricJson) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to load fabrics" });
  }
});

function saveError(res: import("express").Response, error: unknown, fallback: string) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return res.status(409).json({ success: false, message: "Another fabric already uses this code" });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return res.status(404).json({ success: false, message: "Fabric not found" });
  }
  console.error(error);
  return res.status(500).json({ success: false, message: fallback });
}

// POST: tambah kain baru.
adminFabricsRouter.post("/", async (req, res) => {
  const body = fabricSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message ?? "Invalid fabric" });
  try {
    const fabric = await prisma.jerseyFabric.create({ data: body.data });
    res.status(201).json({ success: true, data: fabricJson(fabric) });
  } catch (error) {
    saveError(res, error, "Failed to add the fabric");
  }
});

const idOf = (value: string | string[] | undefined) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

// PUT: kemas kini kain.
adminFabricsRouter.put("/:id", async (req, res) => {
  const id = idOf(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid fabric ID" });
  const body = fabricSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ success: false, message: body.error.issues[0]?.message ?? "Invalid fabric" });
  try {
    // The code never changes: saved designs and carts refer to it.
    const { code: _code, ...changes } = body.data;
    void _code;
    const fabric = await prisma.jerseyFabric.update({ where: { id }, data: changes });
    res.json({ success: true, data: fabricJson(fabric) });
  } catch (error) {
    saveError(res, error, "Failed to save the fabric");
  }
});

// DELETE: padam kain.
adminFabricsRouter.delete("/:id", async (req, res) => {
  const id = idOf(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid fabric ID" });
  try {
    await prisma.jerseyFabric.delete({ where: { id } });
    res.json({ success: true, message: "Fabric deleted" });
  } catch (error) {
    saveError(res, error, "Failed to delete the fabric");
  }
});
