import { Router, type Response } from "express";
import prisma from "../config/prisma";
import { Prisma } from "../generated/prisma/client";
import { authenticate, type AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { renameDesignSchema, savedDesignSchema } from "../schemas/order.schema";
import {
  customJerseyItemFields,
  loadCustomerUploads,
  type CustomJerseyDesignInput,
} from "../services/custom-jersey-order";

/**
 * Saved designs (profile › My Designs): a customer keeps jerseys from the
 * designer to open again later, without adding them to the cart.
 *
 *   GET    /api/jersey-designs        list (cards: name, preview, style, jerseys)
 *   GET    /api/jersey-designs/:id    one design with its players (to open in the designer)
 *   POST   /api/jersey-designs        save a new design
 *   PUT    /api/jersey-designs/:id    overwrite a design
 *   PATCH  /api/jersey-designs/:id    rename
 *   DELETE /api/jersey-designs/:id
 */
const router = Router();

export const MAX_SAVED_DESIGNS = 50;

type SavedDesignBody = CustomJerseyDesignInput & { name: string };

function customerOf(req: AuthRequest, res: Response): number | null {
  if (typeof req.customerId !== "number") {
    res.status(401).json({ success: false, message: "Authentication required" });
    return null;
  }
  return req.customerId;
}

function idOf(req: AuthRequest, res: Response): number | null {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Invalid design ID" });
    return null;
  }
  return id;
}

/** Design, players and preview as stored: image layers carry their file details. */
async function storedFields(customerId: number, body: SavedDesignBody) {
  const input: CustomJerseyDesignInput = {
    design: body.design,
    previewUploadId: body.previewUploadId,
    players: body.players,
  };
  const uploads = await loadCustomerUploads(prisma, customerId, [input]);
  const fields = customJerseyItemFields(input, uploads);
  return {
    name: body.name,
    design: fields.customDesign as Prisma.InputJsonObject,
    players: fields.players as Prisma.InputJsonArray,
    previewImageUrl: fields.previewImageUrl,
  };
}

function summary(design: { id: number; name: string; previewImageUrl: string; design: unknown; players: unknown; createdAt: Date; updatedAt: Date }) {
  const body = (design.design ?? {}) as { style?: unknown; fabric?: unknown; printNames?: unknown };
  return {
    id: design.id,
    name: design.name,
    previewImageUrl: design.previewImageUrl,
    style: body.style ?? null,
    fabric: typeof body.fabric === "string" ? body.fabric : null,
    printNames: body.printNames !== false,
    playerCount: Array.isArray(design.players) ? design.players.length : 0,
    createdAt: design.createdAt,
    updatedAt: design.updatedAt,
  };
}

function failed(res: Response, error: unknown, message: string) {
  if (error instanceof Error && error.message === "INVALID_UPLOADS") {
    return res.status(400).json({
      success: false,
      message: "Some images in this design are no longer available. Please upload them again.",
    });
  }
  console.error(`${message}:`, error);
  return res.status(500).json({ success: false, message });
}

router.get("/", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  if (customerId === null) return;

  try {
    const designs = await prisma.jerseyDesign.findMany({
      where: { customerId },
      orderBy: { updatedAt: "desc" },
    });
    return res.json({ success: true, data: designs.map(summary), limit: MAX_SAVED_DESIGNS });
  } catch (error) {
    return failed(res, error, "Failed to fetch your saved designs");
  }
});

router.get("/:id", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const design = await prisma.jerseyDesign.findFirst({ where: { id, customerId } });
    if (!design) return res.status(404).json({ success: false, message: "Design not found" });

    return res.json({
      success: true,
      data: { ...summary(design), design: design.design, players: design.players },
    });
  } catch (error) {
    return failed(res, error, "Failed to fetch the design");
  }
});

router.post("/", authenticate, validate(savedDesignSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  if (customerId === null) return;

  try {
    const count = await prisma.jerseyDesign.count({ where: { customerId } });
    if (count >= MAX_SAVED_DESIGNS) {
      return res.status(400).json({
        success: false,
        message: `You can keep up to ${MAX_SAVED_DESIGNS} saved designs. Delete one in My Designs to save a new one.`,
      });
    }

    const fields = await storedFields(customerId, req.body as SavedDesignBody);
    const design = await prisma.jerseyDesign.create({ data: { customerId, ...fields } });

    return res.status(201).json({ success: true, message: "Design saved", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to save the design");
  }
});

router.put("/:id", authenticate, validate(savedDesignSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const existing = await prisma.jerseyDesign.findFirst({ where: { id, customerId }, select: { id: true } });
    if (!existing) return res.status(404).json({ success: false, message: "Design not found" });

    const fields = await storedFields(customerId, req.body as SavedDesignBody);
    const design = await prisma.jerseyDesign.update({ where: { id }, data: fields });

    return res.json({ success: true, message: "Design updated", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to update the design");
  }
});

router.patch("/:id", authenticate, validate(renameDesignSchema), async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const result = await prisma.jerseyDesign.updateMany({
      where: { id, customerId },
      data: { name: (req.body as { name: string }).name },
    });
    if (result.count === 0) return res.status(404).json({ success: false, message: "Design not found" });

    const design = await prisma.jerseyDesign.findUniqueOrThrow({ where: { id } });
    return res.json({ success: true, message: "Design renamed", data: summary(design) });
  } catch (error) {
    return failed(res, error, "Failed to rename the design");
  }
});

router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  const customerId = customerOf(req, res);
  const id = idOf(req, res);
  if (customerId === null || id === null) return;

  try {
    const result = await prisma.jerseyDesign.deleteMany({ where: { id, customerId } });
    if (result.count === 0) return res.status(404).json({ success: false, message: "Design not found" });

    return res.json({ success: true, message: "Design deleted" });
  } catch (error) {
    return failed(res, error, "Failed to delete the design");
  }
});

export default router;
