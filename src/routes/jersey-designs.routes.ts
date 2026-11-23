
import { Router } from "express";
import prisma from "../config/prisma";
import { authenticate, type AuthRequest } from "../middleware/auth";

const router = Router();

const allowedPatterns = ["plain", "vertical", "horizontal"] as const;

function isValidDesign(body: Record<string, unknown>) {
  return (
    typeof body.name === "string" &&
    body.name.trim().length > 0 &&
    body.name.trim().length <= 100 &&
    typeof body.jerseyColor === "string" &&
    /^#[0-9A-Fa-f]{6}$/.test(body.jerseyColor) &&
    typeof body.patternColor === "string" &&
    /^#[0-9A-Fa-f]{6}$/.test(body.patternColor) &&
    typeof body.jerseyPattern === "string" &&
    allowedPatterns.includes(
      body.jerseyPattern as (typeof allowedPatterns)[number]
    ) &&
    typeof body.playerName === "string" &&
    body.playerName.length <= 15 &&
    typeof body.playerNumber === "string" &&
    /^\d{1,2}$/.test(body.playerNumber)
  );
}

// Save a new design
router.post("/", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (!isValidDesign(req.body)) {
    return res.status(400).json({
      success: false,
      message: "Invalid jersey design data",
    });
  }

  try {
    const design = await prisma.jerseyDesign.create({
      data: {
        customerId: req.customerId,
        name: req.body.name.trim(),
        jerseyColor: req.body.jerseyColor,
        patternColor: req.body.patternColor,
        jerseyPattern: req.body.jerseyPattern,
        playerName: req.body.playerName,
        playerNumber: req.body.playerNumber,
      },
    });

    return res.status(201).json({
      success: true,
      data: design,
    });
  } catch (error) {
    console.error("Failed to save jersey design:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save jersey design",
    });
  }
});

// List the authenticated customer's designs
router.get("/", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const designs = await prisma.jerseyDesign.findMany({
      where: { customerId: req.customerId },
      orderBy: { updatedAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      data: designs,
    });
  } catch (error) {
    console.error("Failed to fetch jersey designs:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch jersey designs",
    });
  }
});

// Retrieve one design owned by the authenticated customer
router.get("/:id", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid design ID",
    });
  }

  try {
    const design = await prisma.jerseyDesign.findFirst({
      where: {
        id,
        customerId: req.customerId,
      },
    });

    if (!design) {
      return res.status(404).json({
        success: false,
        message: "Jersey design not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: design,
    });
  } catch (error) {
    console.error("Failed to fetch jersey design:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch jersey design",
    });
  }
});

// Update one design owned by the authenticated customer
router.put("/:id", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid design ID",
    });
  }

  if (!isValidDesign(req.body)) {
    return res.status(400).json({
      success: false,
      message: "Invalid jersey design data",
    });
  }

  try {
    const existing = await prisma.jerseyDesign.findFirst({
      where: { id, customerId: req.customerId },
      select: { id: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Jersey design not found",
      });
    }

    const design = await prisma.jerseyDesign.update({
      where: { id: existing.id },
      data: {
        name: req.body.name.trim(),
        jerseyColor: req.body.jerseyColor,
        patternColor: req.body.patternColor,
        jerseyPattern: req.body.jerseyPattern,
        playerName: req.body.playerName,
        playerNumber: req.body.playerNumber,
      },
    });

    return res.status(200).json({
      success: true,
      data: design,
    });
  } catch (error) {
    console.error("Failed to update jersey design:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update jersey design",
    });
  }
});

// Delete one design owned by the authenticated customer
router.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  if (typeof req.customerId !== "number") {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid design ID",
    });
  }

  try {
    const result = await prisma.jerseyDesign.deleteMany({
      where: {
        id,
        customerId: req.customerId,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Jersey design not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Jersey design deleted successfully",
    });
  } catch (error) {
    console.error("Failed to delete jersey design:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete jersey design",
    });
  }
});

export default router;
