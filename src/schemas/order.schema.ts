// Schema Zod untuk PESANAN: item produk, jersi custom, pesanan pasukan, alamat dan status.
// Semua data dari frontend disemak di sini sebelum diproses.
import { z } from "zod";
import {
  COLLAR_STYLES,
  CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER,
  JERSEY_PIECES,
  DESIGN_VERSION,
  SLEEVE_STYLES,
  STYLE_PIECES,
  LETTERING_FONTS,
  MAX_DESIGN_LAYERS,
  JERSEY_SIZES,
} from "../utils/custom-jersey";


import { colorNameSchema, sizeCodeSchema } from "./product.schema";
import { TEAM_ARTWORK_OTHER_MAX, TEAM_ARTWORK_PLACEMENTS } from "../utils/team-artwork";

const jerseySizeSchema = z.enum(JERSEY_SIZES);

const quantitySchema = z
  .number()
  .int()
  .positive()
  .max(100, "Quantity must not exceed 100");

// Existing product order format
// Item produk biasa: produk, saiz, warna, kuantiti.
const productOrderItemSchema = z.object({
  type: z.literal("PRODUCT").optional(),

  productId: z.number().int().positive(),

  quantity: quantitySchema,

  // Shop products also come in "FREE" (one size), e.g. socks.
  size: sizeCodeSchema,

  // Products with colours: the colour chosen (its name).
  color: colorNameSchema.optional(),

  playerName: z.string().max(100).optional(),

  playerNumber: z.string().max(10).optional(),

  // Prevent mixing product and jersey template IDs.
  jerseyTemplateId: z.never().optional(),
}).strict();

// Customer-designed jersey (design format v2): the customer arranges images and
// lettering on a flat template of the jersey's pattern pieces. Positions and
// sizes are in template units (1 unit ≈ 2 cm on a size M jersey).
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid colour");
const coordinate = z.number().finite().min(-100).max(300);
const extent = z.number().finite().positive().max(300);
const rotation = z.number().finite().min(-360).max(360);
const pieceSchema = z.enum(JERSEY_PIECES);

// Lapisan gambar (logo) pada jersi custom: kedudukan, saiz, putaran.
const imageLayerSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.literal("image"),
  piece: pieceSchema,
  uploadId: z.number().int().positive(),
  x: coordinate,
  y: coordinate,
  w: extent,
  h: extent,
  rotation,
  // Same id = one design shared by matching parts (front & back, left & right).
  linkId: z.string().min(1).max(64).optional(),
}).strict();

// Lapisan tulisan (nama/nombor) pada jersi custom.
const letteringLayerSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["name", "number"]),
  piece: z.enum(["FRONT", "BACK"]),
  x: coordinate,
  y: coordinate,
  size: z.number().finite().min(0.5).max(60),
  rotation,
}).strict();

const letteringStyleSchema = z.object({
  font: z.enum(LETTERING_FONTS),
  color: hexColor,
  outline: hexColor.nullable(),
}).strict();

// Reka bentuk penuh jersi custom: warna setiap bahagian dan semua lapisan.
const designSchema = z.object({
  version: z.literal(DESIGN_VERSION),
  // Colour per piece; pieces the style doesn't have may be left out.
  colors: z.object({
    FRONT: hexColor,
    ...(Object.fromEntries(JERSEY_PIECES.filter((piece) => piece !== "FRONT").map((piece) => [piece, hexColor.optional()])) as Record<
      Exclude<(typeof JERSEY_PIECES)[number], "FRONT">,
      z.ZodOptional<typeof hexColor>
    >),
  }).strict(),
  layers: z
    .array(z.discriminatedUnion("kind", [imageLayerSchema, letteringLayerSchema]))
    .max(MAX_DESIGN_LAYERS, `A design can have at most ${MAX_DESIGN_LAYERS} items`)
    .refine((layers) => new Set(layers.map((layer) => layer.id)).size === layers.length, "Duplicate layer id")
    .refine(
      (layers) => layers.filter((layer) => layer.kind === "name").length <= 1,
      "Only one player name position is allowed"
    )
    .refine(
      (layers) =>
        ["FRONT", "BACK"].every(
          (piece) => layers.filter((layer) => layer.kind === "number" && layer.piece === piece).length <= 1
        ),
      "Only one number per side is allowed"
    )
    .refine(
      (layers) => layers.every((layer) => layer.kind !== "name" || layer.piece === "BACK"),
      "The player name goes on the back"
    ),
  // Player name and number each have their own style.
  lettering: z.object({
    name: letteringStyleSchema,
    number: letteringStyleSchema,
  }).strict(),
  style: z.object({
    collar: z.enum(COLLAR_STYLES),
    sleeves: z.enum(SLEEVE_STYLES),
  }).strict(),
  // false = plain jerseys, no player names or numbers printed.
  printNames: z.boolean().optional(),
  // Fabric code (see /api/jersey-fabrics); missing = the first fabric on offer.
  fabric: z.string().trim().min(1).max(40).optional(),
  // Customer's extra requirements for the team.
  notes: z.string().trim().max(1000, "Jersey notes must not exceed 1000 characters").optional(),
}).strict()
  .refine((design) => design.printNames !== false || design.layers.every((layer) => layer.kind === "image"), {
    message: "Names and numbers are switched off for this jersey",
    path: ["layers"],
  })
  .refine((design) => design.style.sleeves !== "SLEEVELESS" || design.style.collar === "ROUND", {
    message: "Only the round-neck jersey comes sleeveless",
    path: ["style"],
  })
  .refine((design) => design.layers.every((layer) => STYLE_PIECES[design.style.collar].includes(layer.piece)), {
    message: "Some items are on a part this jersey style doesn't have",
    path: ["layers"],
  });

// Seorang pemain: nama, nombor dan saiz jersi.
const customJerseyPlayerSchema = z.object({
  name: z
    .string()
    .trim()
    .max(15, "Player name must not exceed 15 characters")
    .regex(
      /^[A-Za-z .'-]*$/,
      "Player name can contain letters, spaces, dots, apostrophes and hyphens only"
    ),

  number: z
    .string()
    .regex(
      /^\d{0,2}$/,
      "Player number must contain up to 2 digits"
    ),

  size: jerseySizeSchema,
}).strict();

// Team order of a ready-made shop jersey: one line per player with their size,
// and optionally a team logo (an uploaded image) and notes.
export const TEAM_ORDER_MAX_PLAYERS = 100;
// Item pesanan pasukan (jersi kedai) dengan senarai pemain dan logo.
const teamOrderItemSchema = z.object({
  type: z.literal("TEAM_ORDER"),
  productId: z.number().int().positive(),
  // Products with colours: one colour for the whole team.
  color: colorNameSchema.optional(),
  players: z
    .array(customJerseyPlayerSchema.extend({ size: sizeCodeSchema }))
    .min(1, "Add at least one player")
    .max(TEAM_ORDER_MAX_PLAYERS, `A team order can have at most ${TEAM_ORDER_MAX_PLAYERS} players`),
  // Older carts: just the team logo.
  logoUploadId: z.number().int().positive().optional(),
  // Artwork for places on the jersey (all optional): one per place, up to TEAM_ARTWORK_OTHER_MAX "OTHER".
  artwork: z
    .array(
      z.object({
        placement: z.enum(TEAM_ARTWORK_PLACEMENTS),
        uploadId: z.number().int().positive(),
        note: z.string().trim().max(200, "Artwork notes must not exceed 200 characters").optional(),
      }).strict()
    )
    .max(TEAM_ARTWORK_PLACEMENTS.length - 1 + TEAM_ARTWORK_OTHER_MAX)
    .refine(
      (list) => TEAM_ARTWORK_PLACEMENTS.every((placement) => list.filter((item) => item.placement === placement).length <= (placement === "OTHER" ? TEAM_ARTWORK_OTHER_MAX : 1)),
      "Add one file per place on the jersey"
    )
    .optional(),
  notes: z.string().trim().max(500, "Notes must not exceed 500 characters").optional(),
}).strict()
  .refine((item) => !(item.logoUploadId && item.artwork?.some((art) => art.placement === "LOGO")), "Add the team logo once");

// The design itself (shared by "create order" and "edit design after ordering").
const customJerseyDesignShape = {
  design: designSchema,

  previewUploadId: z.number().int().positive(),

  players: z
    .array(customJerseyPlayerSchema)
    .min(1, "Add at least one player")
    .max(CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER),
};

// Item jersi custom dalam pesanan.
const customJerseyOrderItemSchema = z.object({
  type: z.literal("CUSTOM_JERSEY"),
  ...customJerseyDesignShape,

  // Prevent mixing jersey and product IDs.
  productId: z.never().optional(),
}).strict();

// PATCH /api/orders/:id/items/:itemId/custom-design
export const editCustomJerseySchema = z.object(customJerseyDesignShape).strict();

// POST/PUT /api/jersey-designs: a design saved to the customer's profile.
export const SAVED_DESIGN_NAME_MAX = 60;
const savedDesignName = z
  .string()
  .trim()
  .min(1, "Give your design a name")
  .max(SAVED_DESIGN_NAME_MAX, `The name must not exceed ${SAVED_DESIGN_NAME_MAX} characters`);

export const savedDesignSchema = z.object({ name: savedDesignName, ...customJerseyDesignShape }).strict();

// PATCH /api/jersey-designs/:id (rename only).
export const renameDesignSchema = z.object({ name: savedDesignName }).strict();

// Alamat penghantaran.
const shippingAddressSchema = z.object({
  // Who receives the parcel (the courier calls this number).
  name: z.string().trim().min(2, "Recipient name is required").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 -]*$/, "Phone number can only contain digits, spaces, - and +")
    .refine((value) => {
      const digits = value.replace(/\D/g, "").length;
      return digits >= 9 && digits <= 13;
    }, "Enter a valid phone number"),
  address: z.string().trim().min(5).max(500),
  postcode: z.string().trim().min(4).max(10),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  notes: z.string().trim().max(500, "Notes must not exceed 500 characters").optional(),
});

// Data penuh untuk membuat pesanan baru.
export const createOrderSchema = z.object({
  items: z.array(
    z.union([
      productOrderItemSchema,
      customJerseyOrderItemSchema,
      teamOrderItemSchema,
    ])
  )
  .min(1, "Order must contain at least one item"),
  shipping: shippingAddressSchema,
  promoCode: z.string().trim().max(40).optional(),
});

// Data untuk Office menukar status pesanan.
export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "PENDING",
    "CONFIRMED",
    "PROCESSING",
    "COMPLETED",
    "CANCELLED",
  ]),
});


// Data untuk Office mengemas kini penghantaran (kurier, nombor tracking).
export const updateOrderShippingSchema = z
  .object({
    shippingStatus: z.enum([
      "NOT_SHIPPED",
      "READY_TO_SHIP",
      "SHIPPED",
      "DELIVERED",
    ]),

    courierName: z
      .string()
      .trim()
      .max(100, "Courier name must not exceed 100 characters")
      .optional(),

    trackingNumber: z
      .string()
      .trim()
      .max(100, "Tracking number must not exceed 100 characters")
      .optional(),
  })
  .refine(
    (data) =>
      data.shippingStatus !== "SHIPPED" ||
      Boolean(data.courierName?.trim() && data.trackingNumber?.trim()),
    {
      message: "Courier name and tracking number are required when shipping",
      path: ["trackingNumber"],
    }
  );

