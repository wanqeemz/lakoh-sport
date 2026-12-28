// ROUTE PESANAN PELANGGAN (/api/orders): buat pesanan, senarai, butiran, batal,
// edit reka bentuk jersi custom dan muat turun invois.

import { Router } from "express";

import prisma from "../config/prisma";
import {
  authenticate,
  AuthRequest,
} from "../middleware/auth";
import { authenticateAdmin, type AdminAuthRequest } from "../middleware/admin-auth";
import { validate } from "../middleware/validate";
import { Prisma } from "../generated/prisma/client";

import {
  createOrderSchema,
  updateOrderStatusSchema,
  updateOrderShippingSchema,
  editCustomJerseySchema,
} from "../schemas/order.schema";

import { authorizeAdmin } from "../middleware/authorizeAdmin";
import { generateOrderNumber } from "../utils/order-number";
import { reserveStock, changeOrderStatus } from "../utils/order-stock";
import {
  customJerseyUnitPrice,
  CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER,
} from "../utils/custom-jersey";
import { expireCheckoutSessions } from "../utils/stripe";
import {
  customJerseyItemFields,
  loadCustomerUploads,
  type CustomJerseyDesignInput,
} from "../services/custom-jersey-order";
import { categoryGrams, getShippingSettings, parcelGrams, shippingQuote } from "../utils/shipping";
import { resolveFabric, withSurcharge } from "../utils/fabrics";
import { sendShippedEmail } from "../services/order-notifications";
import { invoicePdf } from "../services/invoice";
import { productColorNames } from "../utils/product-colors";
import { productionItemsWhere, type TeamArtwork, type TeamArtworkPlacement } from "../utils/team-artwork";
import { PromoError, lockPromo, reapplyPromo, redeemPromo } from "../utils/promo";
import {
  notifyCustomerCancelled,
  notifyDesignEdited,
  notifyOrderPlaced,
  notifyShipped,
  notifyStatusChanged,
  PRODUCTION_LOCKED,
} from "../services/order-notifications";

// router: kumpulan route untuk /api/orders. Didaftarkan dalam server.ts dengan app.use("/api/orders", ordersRouter).
const router = Router();


/**
 * Tiga jenis barang yang boleh ada dalam satu pesanan:
 *   1. ProductRequestItem  : produk kedai biasa (jersi siap, seluar, stokin), dengan saiz dan warna.
 *   2. CustomJerseyRequestItem: jersi yang direka dalam designer 3D (reka bentuk + senarai pemain).
 *   3. TeamOrderRequestItem : pesanan pasukan bagi jersi kedai, dengan nama/nombor/saiz setiap pemain dan logo pasukan.
 */
type ProductRequestItem = {
  type?: "PRODUCT";
  productId: number;
  quantity: number;
  size: string;
  color?: string;
  playerName?: string;
  playerNumber?: string;
};

type CustomJerseyRequestItem = CustomJerseyDesignInput & { type: "CUSTOM_JERSEY" };

type TeamOrderRequestItem = {
  type: "TEAM_ORDER";
  productId: number;
  color?: string;
  players: { name: string; number: string; size: string }[];
  logoUploadId?: number;
  artwork?: { placement: TeamArtworkPlacement; uploadId: number; note?: string }[];
  notes?: string;
};

// OrderRequestItem: satu barang dalam pesanan, salah satu daripada tiga jenis di atas.
type OrderRequestItem = ProductRequestItem | CustomJerseyRequestItem | TeamOrderRequestItem;

// Create an order
// POST /: BUAT PESANAN BARU.
// Semua langkah dalam satu transaksi: jika satu langkah gagal (contoh: stok habis),
// semuanya dibatalkan dan tiada data separuh jadi.
/**
 * ROUTE: POST /api/orders  (BUAT PESANAN BARU)
 * SIAPA: pelanggan yang log masuk (authenticate), data disemak dahulu oleh Zod (createOrderSchema).
 * INPUT (req.body): items (barang dalam troli), shipping (nama, telefon, alamat, poskod, bandar, negeri), promoCode (pilihan).
 * OUTPUT: 201 bersama pesanan yang baru dicipta (status PENDING, belum dibayar).
 * PRINSIP UTAMA: harga TIDAK diambil dari pelayar. Semua harga dikira semula dari pangkalan data di sini.
 * SEMUA dalam satu transaksi (prisma.$transaction): jika satu langkah gagal, tiada apa yang disimpan.
 *   LANGKAH 1: semak produk wujud dan masih dijual; semak warna sah.
 *   LANGKAH 2: kira harga setiap barang (produk biasa, pesanan pasukan, jersi custom ikut harga pukal + caj fabrik).
 *   LANGKAH 3: tolak stok (reserveStock) - gagal jika stok tidak cukup.
 *   LANGKAH 4: semak dan kunci kod promo (redeemPromo).
 *   LANGKAH 5: kira kos penghantaran ikut zon dan berat (shippingQuote).
 *   LANGKAH 6: simpan pesanan + sejarah status, kemudian jana nombor pesanan LS-tarikh-id.
 * SELEPAS: hantar notifikasi "pesanan dibuat" tanpa menunggu (void notifyOrderPlaced).
 * RALAT: setiap jenis ralat ditukar kepada mesej yang jelas (lihat blok catch di bawah).
 */
router.post(
  "/",
  authenticate,
  validate(createOrderSchema),
  async (req: AuthRequest, res) => {
    try {
      if (typeof req.customerId !== "number") {
        return res.status(401).json({
          success: false,
          message: "Customer authentication required",
        });
      }

      // customerId diambil dari TOKEN (diisi oleh authenticate), bukan dari data borang, jadi pelanggan tidak boleh membuat pesanan atas nama orang lain.
      const customerId = req.customerId;

      // Request has already been validated by Zod.
      const items = req.body.items as OrderRequestItem[];

      const shipping = req.body.shipping as {
        name: string;
        phone: string;
        notes?: string;
        address: string;
        postcode: string;
        city: string;
        state: string;
      };
      // promoCode: kod promo jika diisi, atau null. Ruang kosong sahaja dianggap tiada kod.
      const promoCode = typeof req.body.promoCode === "string" && req.body.promoCode.trim() ? (req.body.promoCode as string) : null;

      // Mula transaksi. timeout 15000 (di hujung) memberi masa 15 saat untuk semua langkah.
      const order = await prisma.$transaction(async (tx) => {
        // Must be the first statement: it makes other orders with this code wait, so its limits are counted correctly.
        // Kunci kod promo DAHULU (sebelum apa-apa bacaan), supaya had penggunaan dikira dengan data terkini.
        if (promoCode) await lockPromo(tx, promoCode);

        // Asingkan barang mengikut jenis, kerana setiap jenis dikira dengan cara berbeza.
        const productItems = items.filter(
          (item): item is ProductRequestItem => item.type !== "CUSTOM_JERSEY" && item.type !== "TEAM_ORDER"
        );
        const teamItems = items.filter((item): item is TeamOrderRequestItem => item.type === "TEAM_ORDER");
        const customItems = items.filter(
          (item): item is CustomJerseyRequestItem => item.type === "CUSTOM_JERSEY"
        );

        // LANGKAH 1: Semak produk wujud dan masih dijual.
        // Retrieve normal products.
        const productIds = [...new Set([...productItems, ...teamItems].map((item) => item.productId))];

        const products = await tx.product.findMany({
          where: {
            id: { in: productIds },
          },
        });

        // Ada id produk yang tidak wujud (contoh produk dipadam selepas dimasukkan ke troli) -> pesanan ditolak.
        if (products.length !== productIds.length) {
          throw new Error("INVALID_PRODUCTS");
        }
        // A product taken off the shop can't be bought, even from an old cart.
        const hidden = products.filter((product) => !product.isActive);
        if (hidden.length) {
          throw Object.assign(new Error("HIDDEN_PRODUCTS"), { names: hidden.map((product) => product.name) });
        }

        const productMap = new Map(
          products.map((product) => [product.id, product])
        );

        // Products with colours need one of their colours; others none. Stored with the list's spelling.
        /**
         * colorOf: pastikan warna yang dipilih wujud untuk produk itu.
         *   - Produk tanpa warna: tidak boleh ada warna.
         *   - Produk dengan warna: mesti pilih salah satu (tidak kira huruf besar/kecil), dan ejaan rasmi produk yang disimpan.
         */
        const colorOf = (item: { productId: number; color?: string }) => {
          const names = productColorNames(productMap.get(item.productId)?.colors);
          const wanted = (item.color ?? "").toLowerCase();
          if (!names.length) {
            if (wanted) throw new Error("INVALID_COLOR");
            return null;
          }
          const name = names.find((color) => color.toLowerCase() === wanted);
          if (!name) throw new Error(wanted ? "INVALID_COLOR" : "COLOR_REQUIRED");
          return name;
        };

        // Team orders are for jerseys, and a team logo must be the customer's own upload.
        // Pesanan pasukan hanya untuk produk kategori JERSEY.
        if (teamItems.some((item) => productMap.get(item.productId)?.category !== "JERSEY")) {
          throw new Error("INVALID_TEAM_PRODUCT");
        }
        // Team artwork (logo, sponsors, sleeves …): each file must be this customer's own upload.
        // artworkOf: kumpul semua gambar pasukan (logo + penaja + lengan). Setiap fail mesti dimuat naik oleh PELANGGAN INI SENDIRI (diperiksa di bawah).
        const artworkOf = (item: TeamOrderRequestItem) => [
          ...(item.logoUploadId ? [{ placement: "LOGO" as const, uploadId: item.logoUploadId, note: undefined }] : []),
          ...(item.artwork ?? []),
        ];
        const logoIds = [...new Set(teamItems.flatMap((item) => artworkOf(item).map((art) => art.uploadId)))];
        const logos = new Map(
          (
            await tx.customJerseyUpload.findMany({
              where: { id: { in: logoIds }, customerId, kind: "ARTWORK" },
              select: { id: true, fileUrl: true, originalName: true },
            })
          ).map((upload) => [upload.id, upload])
        );
        if (logos.size !== logoIds.length) throw new Error("INVALID_UPLOADS");

        // Every image on a custom jersey must be one this customer uploaded.
        // Gambar pada jersi custom juga mesti milik pelanggan ini; pelanggan tidak boleh guna fail orang lain.
        const uploadMap = await loadCustomerUploads(tx, customerId, customItems);

        // Bulk price: based on the total number of custom jerseys in this order.
        // Harga jersi custom ialah harga PUKAL: lebih banyak jersi dalam satu pesanan, lebih murah setiap satu.
        const totalCustomQuantity = customItems.reduce(
          (sum, item) => sum + item.players.length,
          0
        );

        if (totalCustomQuantity > CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER) {
          throw new Error("TOO_MANY_PLAYERS");
        }

        // customUnitPrice: harga seunit ikut tier kuantiti (contoh 1-9 helai, 10-19 helai ...).
        const customUnitPrice = customJerseyUnitPrice(totalCustomQuantity);
        // Each design's fabric (its surcharge is added to the bulk price).
        // Semak fabrik setiap reka bentuk masih ditawarkan, dan ambil caj tambahannya.
        const fabrics = await Promise.all(customItems.map((item) => resolveFabric(tx, item.design.fabric)));

        // LANGKAH 2: Kira harga setiap item (produk biasa, pesanan pasukan, jersi custom).
        // total: jumlah harga barang. Decimal digunakan untuk wang supaya pengiraan tepat ke sen.
        let total = new Prisma.Decimal(0);

        // Produk biasa: harga = harga produk dalam pangkalan data x kuantiti.
        const productOrderItems = productItems.map((item) => {
          const product = productMap.get(item.productId);

          if (!product) {
            throw new Error("INVALID_PRODUCTS");
          }

          total = total.plus(
            product.price.mul(item.quantity)
          );

          return {
            productId: product.id,
            jerseyTemplateId: null,
            quantity: item.quantity,
            size: item.size,
            color: colorOf(item),
            jerseyColor: null,
            playerName: item.playerName ?? null,
            playerNumber: item.playerNumber ?? null,
            itemName: product.name,
            textureUrl: null,
            price: product.price,
          };
        });

        // One order line per size (stock is kept per size), each with its players.
        /**
         * Pesanan pasukan: dipecah menjadi satu baris bagi setiap SAIZ (contoh 5 x M, 3 x L), kerana stok disimpan ikut saiz.
         * Setiap baris menyimpan senarai pemainnya, logo dan nota pasukan.
         */
        const teamOrderItems = teamItems.flatMap((item) => {
          const product = productMap.get(item.productId)!;
          const artwork: TeamArtwork[] = artworkOf(item).map((art) => {
            const upload = logos.get(art.uploadId)!;
            return { placement: art.placement, url: upload.fileUrl, name: upload.originalName, note: art.note?.trim() || null };
          });
          const logo = artwork.find((art) => art.placement === "LOGO") ?? null;
          const color = colorOf(item);
          const bySize = new Map<string, TeamOrderRequestItem["players"]>();
          for (const player of item.players) bySize.set(player.size, [...(bySize.get(player.size) ?? []), player]);
          return [...bySize].map(([size, players]) => {
            total = total.plus(product.price.mul(players.length));
            return {
              productId: product.id,
              jerseyTemplateId: null,
              quantity: players.length,
              size,
              color,
              jerseyColor: null,
              playerName: null,
              playerNumber: null,
              itemName: product.name,
              textureUrl: null,
              price: product.price,
              teamLogoUrl: logo?.url ?? null,
              teamLogoName: logo?.name ?? null,
              teamArtwork: artwork.length ? artwork : Prisma.DbNull,
              itemNotes: item.notes?.trim() || null,
              players: { create: players.map((player) => ({ name: player.name.trim(), number: player.number, size: player.size })) },
            };
          });
        });

        // Jersi custom: harga seunit = harga pukal + caj fabrik; reka bentuk, gambar pratonton dan pemain disimpan bersama baris pesanan.
        const customOrderItems = customItems.map((item, index) => {
          const fabric = fabrics[index];
          const { players, ...fields } = customJerseyItemFields(
            { ...item, design: { ...item.design, ...(fabric ? { fabric: fabric.code } : {}) } },
            uploadMap
          );
          const unitPrice = withSurcharge(customUnitPrice, fabric?.surcharge);

          total = total.plus(unitPrice.mul(fields.quantity));

          return {
            ...fields,
            productId: null,
            jerseyTemplateId: null,
            playerName: null,
            playerNumber: null,
            itemName: "Custom Jersey",
            textureUrl: null,
            fabricName: fabric?.name ?? null,
            fabricSurcharge: fabric?.surcharge ?? null,
            price: unitPrice,
            players: { create: players },
          };
        });

        // LANGKAH 3: Tolak stok.
        // Take stock for ready-made products; rolls back with the transaction.
        // Tolak stok untuk produk biasa dan pesanan pasukan (jersi custom tiada stok, dibuat ikut tempahan).
        await reserveStock(tx, [...productOrderItems, ...teamOrderItems]);

        // LANGKAH 4: Gunakan kod promo (jika ada).
        // Promo code: money off the items (not delivery). The code was locked at the start of the transaction.
        // Diskaun hanya ke atas harga BARANG, bukan penghantaran. Kod promo sudah dikunci di permulaan transaksi.
        const redeemed = promoCode ? await redeemPromo(tx, { code: promoCode, customerId, subtotal: total }) : null;
        const discount = redeemed?.discount ?? new Prisma.Decimal(0);

        // LANGKAH 5: Kira kos penghantaran.
        // Delivery charge by zone and parcel weight (added to the total).
        // Berat bungkusan dikira daripada berat setiap kategori barang x kuantiti, kemudian kos ikut zon negeri.
        const shippingSettings = await getShippingSettings(tx);
        const itemGrams =
          productItems.reduce((sum, item) => sum + categoryGrams(shippingSettings, productMap.get(item.productId)!.category) * item.quantity, 0) +
          teamItems.reduce((sum, item) => sum + categoryGrams(shippingSettings, "JERSEY") * item.players.length, 0) +
          totalCustomQuantity * shippingSettings.customJerseyGrams;
        const quote = shippingQuote(shippingSettings, {
          state: shipping.state,
          grams: parcelGrams(shippingSettings, itemGrams),
          subtotal: total,
        });

        // LANGKAH 6: Simpan pesanan, sejarah status dan nombor pesanan.
        /**
         * Simpan pesanan: jumlah akhir = harga barang - diskaun + kos penghantaran.
         * orderNumber sementara "" kerana id pesanan belum diketahui; ia diisi selepas pesanan dicipta.
         * Alamat disalin ke dalam pesanan supaya kekal walaupun pelanggan menukar alamat profil kemudian.
         */
        const createdOrder = await tx.order.create({
          data: {
            orderNumber: "",
            customerId,
            total: total.minus(discount).plus(quote.fee),
            shippingFee: quote.fee,
            promoCodeId: redeemed?.promo.id ?? null,
            promoCode: redeemed?.promo.code ?? null,
            discount,
            shippingZone: quote.zone,
            shippingWeight: quote.grams,

            // Shipping address
            shippingName: shipping.name,
            shippingPhone: shipping.phone,
            orderNotes: shipping.notes || null,
            shippingAddress: shipping.address,
            shippingPostcode: shipping.postcode,
            shippingCity: shipping.city,
            shippingState: shipping.state,

            items: {
              create: [...productOrderItems, ...teamOrderItems, ...customOrderItems],
            },
          },
        });

        // Rekod status pertama (PENDING) dalam sejarah, untuk garis masa pada halaman pesanan.
        await tx.orderStatusHistory.create({
          data: {
            orderId: createdOrder.id,
            status: createdOrder.status,
          },
        });

        // Sekarang id sudah ada, jana nombor pesanan LS-YYYYMMDD-000123 dan simpan.
        const orderNumber = generateOrderNumber(
          createdOrder.id
        );

        return tx.order.update({
          where: {
            id: createdOrder.id,
          },
          data: {
            orderNumber,
          },
          include: {
            items: {
              include: {
                product: true,
                jerseyTemplate: true,
                players: { orderBy: { id: "asc" } },
              },
            },
            statusHistory: {
              orderBy: {
                createdAt: "asc",
              },
            },
          },
        });
      }, { timeout: 15000 });

      // void: hantar notifikasi tanpa menunggu, supaya pelanggan tidak perlu tunggu email dihantar.
      void notifyOrderPlaced(order.id);

      return res.status(201).json({
        success: true,
        message: "Order created successfully",
        data: order,
      });
    } catch (error) {
      /**
       * BLOK RALAT: setiap ralat yang dibaling dalam transaksi ditukar kepada jawapan HTTP yang jelas:
       *   PromoError -> 400 dengan sebab promo; HIDDEN_PRODUCTS -> 409 produk tidak lagi dijual;
       *   INVALID_PRODUCTS / COLOR / UPLOADS / FABRIC / TOO_MANY_PLAYERS -> 400; OUT_OF_STOCK -> 409 stok tidak cukup.
       * Ralat lain dicatat dalam log dan pelanggan menerima 500 tanpa butiran dalaman.
       */
      if (error instanceof PromoError) {
        return res.status(400).json({ success: false, message: error.message, code: "PROMO_INVALID" });
      }
      if (error instanceof Error) {
        if (error.message === "HIDDEN_PRODUCTS") {
          const names = (error as Error & { names?: string[] }).names ?? [];
          return res.status(409).json({
            success: false,
            message: `${names.join(", ") || "A product in your cart"} is no longer available. Remove it from your cart to continue.`,
          });
        }

        if (error.message === "INVALID_PRODUCTS") {
          return res.status(400).json({
            success: false,
            message: "One or more products do not exist",
          });
        }

        if (error.message === "COLOR_REQUIRED") {
          return res.status(400).json({ success: false, message: "Choose a color for each item that comes in several colors" });
        }

        if (error.message === "INVALID_COLOR") {
          return res.status(400).json({ success: false, message: "A color in your cart is no longer available. Please remove the item and choose again." });
        }

        if (error.message === "INVALID_TEAM_PRODUCT") {
          return res.status(400).json({ success: false, message: "Team orders are available for jerseys only" });
        }

        if (error.message === "INVALID_UPLOADS") {
          return res.status(400).json({
            success: false,
            message:
              "One or more design images could not be found. Please upload them again.",
          });
        }

        if (error.message === "TOO_MANY_PLAYERS") {
          return res.status(400).json({
            success: false,
            message: `A single order can have at most ${CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER} custom jerseys`,
          });
        }

        if (error.message === "INVALID_FABRIC") {
          return res.status(400).json({
            success: false,
            message: "A fabric in your cart is no longer available. Please edit the jersey and choose another fabric.",
          });
        }

        if (error.message === "OUT_OF_STOCK") {
          return res.status(409).json({
            success: false,
            message:
              "One or more items do not have enough stock in the selected size or color",
          });
        }
      }

      console.error("Create order failed:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to create order",
      });
    }
  }
);

// Get the authenticated customer's orders
// GET /: senarai pesanan milik pelanggan.
/**
 * ROUTE: GET /api/orders  (SENARAI PESANAN SAYA)
 * SIAPA: pelanggan yang log masuk. Hanya pesanan miliknya sendiri (where customerId).
 * INPUT (query): page (halaman, lalai 1) dan pageSize (bilangan setiap halaman, 1 hingga 100, lalai 10).
 * OUTPUT: senarai pesanan terbaru dahulu, bersama barang dan sejarah status, serta maklumat halaman (pagination).
 * KENAPA pagination: pelanggan lama mungkin ada banyak pesanan; kita hanya hantar satu halaman pada satu masa.
 */
router.get(
  "/",
  authenticate,
  async (req: AuthRequest, res) => {
    try {
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 10;

      if (typeof req.customerId !== "number") {
  return res.status(401).json({
    success: false,
    message: "Authentication required",
  });
}

      if (!Number.isInteger(page) || page < 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid page",
        });
      }

      if (
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid page size",
        });
      }

      // skip: berapa pesanan dilangkau. Halaman 2 dengan 10 setiap halaman = langkau 10 yang pertama.
      const skip = (page - 1) * pageSize;

      const orders = await prisma.order.findMany({
        where: {
          customerId: req.customerId,
        },
        include: {
          items: {
            include: {
              product: true,
            },
          },
          statusHistory: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: pageSize,
      });

      const total = await prisma.order.count({
        where: {
          customerId: req.customerId,
        },
      });

      return res.status(200).json({
        success: true,
        data: orders,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch orders",
      });
    }
  }
);

// Get one order belonging to the authenticated customer
// Customer: download the invoice of their own paid order (PDF).
// GET /:id/invoice: muat turun invois PDF.
/**
 * ROUTE: GET /api/orders/:id/invoice  (MUAT TURUN INVOIS PDF)
 * SIAPA: pemilik pesanan sahaja (semakan customerId).
 * OUTPUT: fail PDF invois. Invois hanya wujud selepas pesanan DIBAYAR; jika belum, 404 dengan mesej yang jelas.
 * Content-Disposition: attachment memberitahu pelayar untuk memuat turun fail dengan nama contoh INV-2026-00002.pdf.
 */
router.get("/:id/invoice", authenticate, async (req: AuthRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) return res.status(400).json({ success: false, message: "Invalid order ID" });
  try {
    const owned = await prisma.order.findFirst({ where: { id: orderId, customerId: req.customerId! }, select: { id: true } });
    if (!owned) return res.status(404).json({ success: false, message: "Order not found" });
    const invoice = await invoicePdf(orderId);
    if (!invoice) return res.status(404).json({ success: false, message: "Your invoice will be ready once the order is paid." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${invoice.number}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(invoice.pdf);
  } catch (error) {
    console.error("Invoice failed:", error);
    return res.status(500).json({ success: false, message: "Unable to create the invoice. Please try again." });
  }
});

// GET /:id: butiran satu pesanan (status, item, bayaran, penghantaran).
/**
 * ROUTE: GET /api/orders/:id  (BUTIRAN SATU PESANAN)
 * SIAPA: pemilik pesanan. Carian guna id DAN customerId, jadi pelanggan lain mendapat 404 walaupun meneka id.
 * OUTPUT: pesanan bersama barang, pemain jersi, sejarah status, sejarah peringkat pengeluaran dan nombor invois.
 */
router.get(
  "/:id",
  authenticate,
  async (req: AuthRequest, res) => {
    try {

      if (typeof req.customerId !== "number") {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const orderId = Number(req.params.id);

      if (!Number.isSafeInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      const order = await prisma.order.findFirst({
        where: {
          id: orderId,
          customerId: req.customerId,
        },
        include: {
          items: {
            include: {
              product: true,
              players: { orderBy: { id: "asc" } },
            },
          },
          statusHistory: {
            orderBy: {
              createdAt: "asc",
            },
          },
          stageHistory: { orderBy: { createdAt: "asc" } },
          invoice: { select: { number: true, issuedAt: true } },
        },
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch order",
      });
    }
  }
);

// Admin updates an order status
// PATCH /:id/status: kemas kini status oleh pelanggan.
/**
 * ROUTE: PATCH /api/orders/:id/status  (TUKAR STATUS PESANAN)
 * SIAPA: ADMIN dan SALES_ADMIN; membatalkan pesanan (CANCELLED) untuk ADMIN sahaja. Komen lama di atas yang menyebut
 *   "oleh pelanggan" adalah silap; pelanggan menggunakan /:id/cancel di bawah.
 * INPUT: { status } baru, disemak oleh Zod.
 * CARA: changeOrderStatus() dalam transaksi (semak peralihan dibenarkan, simpan sejarah, pulangkan stok jika batal).
 * SELEPAS: tutup pautan bayaran lama jika dibatalkan, dan beritahu pelanggan tentang status baru.
 */
router.patch(
  "/:id/status",
  authenticateAdmin,
  authorizeAdmin("ADMIN", "SALES_ADMIN"),
  validate(updateOrderStatusSchema),
  async (req: AdminAuthRequest, res) => {
    try {
      const orderId = Number(req.params.id);

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      const { status } = req.body;

      // Cancelling returns stock and closes payments: Admins only.
      if (status === "CANCELLED" && req.adminRole !== "ADMIN") {
        return res.status(403).json({ success: false, message: "Only an Admin can cancel an order." });
      }

      const result = await prisma.$transaction((tx) =>
        changeOrderStatus(tx, orderId, status)
      );

      if ("error" in result) {
        if (result.error === "NOT_FOUND") {
          return res.status(404).json({
            success: false,
            message: "Order not found",
          });
        }

        if (result.error === "ALREADY_SHIPPED") {
          return res.status(400).json({
            success: false,
            message: "This order has already been shipped, so it can't be cancelled. Handle it as a return instead.",
          });
        }

        return res.status(400).json({
          success: false,
          message: `Cannot change order status from ${result.currentStatus} to ${status}`,
        });
      }

      expireCheckoutSessions(result.cancelledBills);
      void notifyStatusChanged(orderId, status);

      return res.status(200).json({
        success: true,
        message: "Order status updated successfully",
        data: result.order,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update order status",
      });
    }
  }
);

// Customer cancels their own order
// PATCH /:id/cancel: pelanggan batalkan pesanan (stok dipulangkan).
/**
 * ROUTE: PATCH /api/orders/:id/cancel  (PELANGGAN BATALKAN PESANAN SENDIRI)
 * PERATURAN: hanya pesanan yang BELUM DIBAYAR dan BELUM DIHANTAR. Pesanan yang sudah dibayar perlu melalui
 *   kedai (refund), supaya wang dipulangkan dengan betul.
 * CARA:
 *   1. Kunci baris pesanan (FOR UPDATE) supaya bayaran atau penghantaran yang berlaku serentak menunggu.
 *   2. Jika sudah dibayar atau dihantar -> LOCKED.
 *   3. changeOrderStatus(..., "CANCELLED", customerId): stok dipulangkan dan bayaran tertunggak ditutup.
 *   4. Tutup halaman bayaran Stripe yang masih terbuka, dan hantar notifikasi.
 */
router.patch(
  "/:id/cancel",
  authenticate,
  async (req: AuthRequest, res) => {
    try {
      if (typeof req.customerId !== "number") {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const orderId = Number(req.params.id);
      const customerId = req.customerId;

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        // Customers may only cancel orders that are not paid and not shipped yet;
        // paid or shipped orders need the store (refund / return).
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
        const current = await tx.order.findFirst({
          where: { id: orderId, customerId },
          select: { paymentStatus: true, shippingStatus: true },
        });
        if (current && (current.paymentStatus === "PAID" || current.shippingStatus !== "NOT_SHIPPED")) {
          return { error: "LOCKED" as const };
        }
        return changeOrderStatus(tx, orderId, "CANCELLED", customerId);
      });

      if ("error" in result) {
        if (result.error === "NOT_FOUND") {
          return res.status(404).json({
            success: false,
            message: "Order not found",
          });
        }

        if (result.error === "LOCKED" || result.error === "ALREADY_SHIPPED") {
          return res.status(400).json({
            success: false,
            message: "This order has already been paid or shipped. Please contact Lakoh Sport to cancel it.",
          });
        }

        return res.status(400).json({
          success: false,
          message: `Cannot cancel order with status ${result.currentStatus}`,
        });
      }

      // The order's open payment links can no longer be paid.
      expireCheckoutSessions(result.cancelledBills);
      void notifyCustomerCancelled(orderId);

      return res.status(200).json({
        success: true,
        message: "Order cancelled successfully",
        data: result.order,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to cancel order",
      });
    }
  }
);


/**
 * Customer edits a custom jersey design after ordering.
 * PATCH /api/orders/:id/items/:itemId/custom-design
 *
 * - Only while the order is PENDING or CONFIRMED (not once PROCESSING).
 * - Unpaid: anything can change, including the number of players; prices are
 *   recalculated and any unpaid bill is cancelled so a new one is created.
 * - Paid: design, names, numbers and sizes can change, but not the number of
 *   jerseys, so the amount already paid stays correct.
 */
// PATCH: pelanggan ubah reka bentuk jersi custom selepas membuat pesanan
// (hanya sebelum jersi masuk pengeluaran).
/**
 * ROUTE: PATCH /api/orders/:id/items/:itemId/custom-design  (UBAH REKA BENTUK JERSI SELEPAS MEMESAN)
 * BILA DIBENARKAN: pesanan PENDING atau CONFIRMED, tidak direfund, dan jersi belum masuk pengeluaran.
 * DUA KEADAAN:
 *   - BELUM DIBAYAR: semua boleh diubah termasuk bilangan pemain dan fabrik. Harga pukal, kos penghantaran
 *     dan diskaun dikira semula; bil lama dibatalkan kerana jumlahnya sudah berbeza.
 *   - SUDAH DIBAYAR: reka bentuk, nama, nombor dan saiz boleh diubah, tetapi BUKAN bilangan jersi atau fabrik,
 *     supaya jumlah yang sudah dibayar kekal betul.
 * SELEPAS UBAH: versi reka bentuk bertambah (designVersion), dan jika Office sudah mula menyemak,
 *   peringkat dikembalikan ke "Design submitted" supaya versi baru disemak semula.
 */
router.patch(
  "/:id/items/:itemId/custom-design",
  authenticate,
  validate(editCustomJerseySchema),
  async (req: AuthRequest, res) => {
    const orderId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const customerId = req.customerId;

    if (!Number.isSafeInteger(orderId) || orderId <= 0 || !Number.isSafeInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid order or item ID" });
    }
    if (typeof customerId !== "number") {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const design = req.body as CustomJerseyDesignInput;

    try {
      const result = await prisma.$transaction(async (tx) => {
        // Lock the order so payment callbacks and other edits wait for us.
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;

        const order = await tx.order.findFirst({
          where: { id: orderId, customerId },
          include: { items: true },
        });
        if (!order) throw new Error("NOT_FOUND");

        const item = order.items.find((orderItem) => orderItem.id === itemId && orderItem.previewImageUrl !== null);
        if (!item) throw new Error("NOT_FOUND");

        // editable: syarat pesanan masih boleh diubah (lihat penerangan route di atas).
        const editable =
          (order.status === "PENDING" || order.status === "CONFIRMED") &&
          order.paymentStatus !== "REFUNDED" &&
          !(order.productionStage && PRODUCTION_LOCKED.includes(order.productionStage));
        if (!editable) throw new Error("LOCKED");

        const paid = order.paymentStatus === "PAID";
        // Selepas bayar, bilangan jersi mesti sama. Jika tidak, jumlah bayaran tidak lagi tepat.
        if (paid && design.players.length !== item.quantity) throw new Error("QUANTITY_LOCKED");

        // Fabric: after payment it stays as ordered (it sets the price paid).
        const storedDesign = item.customDesign as { fabric?: unknown } | null;
        const storedFabric = typeof storedDesign?.fabric === "string" ? storedDesign.fabric : undefined;
        const { fabric: wantedFabric, ...designRest } = design.design;
        let fabricCode: string | undefined;
        let fabricFields: { fabricName: string | null; fabricSurcharge: Prisma.Decimal | null } | null = null;
        if (paid) {
          if (storedFabric && wantedFabric && wantedFabric !== storedFabric) throw new Error("FABRIC_LOCKED");
          fabricCode = storedFabric;
        } else {
          try {
            const fabric = await resolveFabric(tx, wantedFabric ?? storedFabric);
            fabricCode = fabric?.code;
            fabricFields = { fabricName: fabric?.name ?? null, fabricSurcharge: fabric?.surcharge ?? null };
          } catch (error) {
            // A fabric withdrawn after ordering can still be kept on this order.
            if (!(error instanceof Error && error.message === "INVALID_FABRIC" && wantedFabric === storedFabric)) throw error;
            fabricCode = storedFabric;
          }
        }
        const finalDesign = { ...design, design: { ...designRest, ...(fabricCode ? { fabric: fabricCode } : {}) } };

        const uploads = await loadCustomerUploads(tx, customerId, [finalDesign]);
        const { players, ...fields } = customJerseyItemFields(finalDesign, uploads);

        await tx.orderItemPlayer.deleteMany({ where: { orderItemId: item.id } });
        await tx.orderItem.update({
          where: { id: item.id },
          data: {
            ...fields,
            ...(fabricFields ?? {}),
            players: { create: players },
            designVersion: { increment: 1 },
            designUpdatedAt: new Date(),
          },
        });

        // A design already in review (or sent back for changes) goes back to
        // "Design submitted" so the office checks the new version.
        if (order.productionStage && order.productionStage !== "DESIGN_SUBMITTED") {
          await tx.order.update({ where: { id: orderId }, data: { productionStage: "DESIGN_SUBMITTED", productionNote: null } });
          await tx.orderStageHistory.create({ data: { orderId, stage: "DESIGN_SUBMITTED", note: "Customer updated the design" } });
        }

        let cancelledBills: string[] = [];

        // Hanya untuk pesanan BELUM DIBAYAR: kira semula harga semua jersi custom, berat, kos penghantaran dan diskaun.
        if (!paid) {
          // Bulk price depends on all custom jerseys in the order.
          const items = await tx.orderItem.findMany({ where: { orderId }, include: { product: { select: { category: true } } } });
          const isCustom = (orderItem: (typeof items)[number]) => orderItem.previewImageUrl !== null;
          const customQuantity = items.filter(isCustom).reduce((sum, orderItem) => sum + orderItem.quantity, 0);

          if (customQuantity > CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER) throw new Error("TOO_MANY_PLAYERS");

          // Each custom jersey: bulk price + its own fabric surcharge.
          const tierPrice = customJerseyUnitPrice(customQuantity);
          const priceOf = (orderItem: (typeof items)[number]) =>
            isCustom(orderItem) ? withSurcharge(tierPrice, orderItem.fabricSurcharge) : orderItem.price;
          for (const orderItem of items.filter(isCustom)) {
            const price = priceOf(orderItem);
            if (!price.equals(orderItem.price)) await tx.orderItem.update({ where: { id: orderItem.id }, data: { price } });
          }

          const itemsTotal = items.reduce(
            (sum, orderItem) => sum.plus(priceOf(orderItem).mul(orderItem.quantity)),
            new Prisma.Decimal(0)
          );

          // The parcel weight changes with the number of jerseys: work the delivery
          // charge out again. Orders from before delivery charges (no zone) stay free.
          let shippingFee = order.shippingFee;
          let shippingWeight = order.shippingWeight;
          if (order.shippingZone && order.shippingState) {
            const shippingSettings = await getShippingSettings(tx);
            const itemGrams = items.reduce(
              (sum, orderItem) =>
                sum +
                (isCustom(orderItem)
                  ? shippingSettings.customJerseyGrams
                  : orderItem.product
                    ? categoryGrams(shippingSettings, orderItem.product.category)
                    : shippingSettings.jerseyGrams) *
                  orderItem.quantity,
              0
            );
            const quote = shippingQuote(shippingSettings, {
              state: order.shippingState,
              grams: parcelGrams(shippingSettings, itemGrams),
              subtotal: itemsTotal,
            });
            shippingFee = quote.fee;
            shippingWeight = quote.grams;
          }
          // A promo on the order is worked out again on the new items total.
          const discount = await reapplyPromo(tx, order, itemsTotal);
          const total = itemsTotal.minus(discount).plus(shippingFee);

          // Jika jumlah berubah, simpan jumlah baru dan batalkan bil lama, supaya bayaran dengan jumlah lama tidak boleh menandakan pesanan sebagai dibayar.
          if (!total.equals(order.total)) {
            await tx.order.update({ where: { id: orderId }, data: { total, shippingFee, shippingWeight, discount } });

            // Old bills carry the old amount: retire them so paying one can no
            // longer mark the order as paid. A new bill is made at checkout.
            const stale = await tx.payment.findMany({
              where: { orderId, status: "UNPAID" },
              select: { stripeSessionId: true },
            });
            await tx.payment.updateMany({ where: { orderId, status: "UNPAID" }, data: { status: "FAILED" } });
            cancelledBills = stale.flatMap((payment) => (payment.stripeSessionId ? [payment.stripeSessionId] : []));
          }
        }

        const updated = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: {
            items: { include: { product: true, players: { orderBy: { id: "asc" } } } },
            statusHistory: { orderBy: { createdAt: "asc" } },
            stageHistory: { orderBy: { createdAt: "asc" } },
          },
        });

        return { order: updated, cancelledBills, designVersion: item.designVersion + 1 };
      }, { timeout: 15000 });

      // Best effort: also close the old payment pages at Stripe so they cannot be paid.
      expireCheckoutSessions(result.cancelledBills);
      void notifyDesignEdited(orderId, result.designVersion);

      return res.json({ success: true, message: "Jersey design updated", data: result.order });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const known: Record<string, [number, string]> = {
        NOT_FOUND: [404, "Custom jersey not found in this order"],
        LOCKED: [409, "This order can no longer be edited. Please contact the store."],
        QUANTITY_LOCKED: [409, "This order is already paid, so the number of jerseys cannot change. You can still change the design, names, numbers and sizes."],
        INVALID_UPLOADS: [400, "One or more design images could not be found. Please upload them again."],
        TOO_MANY_PLAYERS: [400, `A single order can have at most ${CUSTOM_JERSEY_MAX_PLAYERS_PER_ORDER} custom jerseys`],
        FABRIC_LOCKED: [409, "This order is already paid, so the fabric cannot change. Please contact the store if you need a different fabric."],
        INVALID_FABRIC: [400, "That fabric is no longer available. Please choose another fabric."],
      };
      const response = known[message];
      if (response) return res.status(response[0]).json({ success: false, message: response[1] });

      console.error("Edit custom jersey failed:", error);
      return res.status(500).json({ success: false, message: "Unable to update the jersey design" });
    }
  }
);


/**
 * Admin updates order shipping information.
 * PATCH /api/orders/:id/shipping
 */
// PATCH /:id/shipping: kemas kini alamat penghantaran.
/**
 * ROUTE: PATCH /api/orders/:id/shipping  (KEMAS KINI PENGHANTARAN OLEH ADMIN)
 * NOTA: komen lama di atas menyebut "alamat", tetapi sebenarnya route ini mengemas kini STATUS PENGHANTARAN,
 *   nama kurier dan nombor tracking.
 * SIAPA: ADMIN dan SALES_ADMIN.
 * PERATURAN (dalam transaksi, dengan pesanan dikunci):
 *   - Pesanan yang dibatalkan tidak boleh dihantar.
 *   - Hanya pesanan yang SUDAH DIBAYAR boleh dihantar.
 *   - Pesanan mesti di status PROCESSING dahulu (bukan PENDING/CONFIRMED).
 *   - DELIVERED tidak boleh ditetapkan oleh Office; pelanggan mengesahkannya sendiri dengan "Order received"
 *     (atau automatik selepas 7 hari oleh scheduler).
 * SELEPAS: bila status menjadi SHIPPED, pelanggan menerima notifikasi dan email bersama nombor tracking.
 */
router.patch(
  "/:id/shipping",
  authenticateAdmin,
  authorizeAdmin("ADMIN", "SALES_ADMIN"),
  validate(updateOrderShippingSchema),
  async (req, res) => {
    try {
      const orderId = Number(req.params.id);

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID",
        });
      }

      const { shippingStatus, courierName, trackingNumber } = req.body;
      // Delivery is confirmed by the customer ("Order received"), not the office.
      if (shippingStatus === "DELIVERED") {
        return res.status(400).json({ success: false, message: "The customer confirms delivery with \"Order received\" on their order page." });
      }

      const now = new Date();
      let shouldNotifyShipped = false;

      const outcome = await prisma.$transaction(async (tx) => {
        // Lock the order: a customer cancelling at the same moment must wait,
        // so an order can never end up both cancelled and shipped.
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
        const existingOrder = await tx.order.findUnique({ where: { id: orderId } });
        if (!existingOrder) return { error: "NOT_FOUND" as const };

        const leaving = shippingStatus !== "NOT_SHIPPED";
        if (existingOrder.status === "CANCELLED" && leaving) return { error: "CANCELLED" as const };
        // Only paid orders are sent out.
        if (leaving && existingOrder.paymentStatus !== "PAID") return { error: "UNPAID" as const };
        // A completed order stays delivered.
        if (existingOrder.status === "COMPLETED" && shippingStatus !== "DELIVERED") return { error: "COMPLETED" as const };
        // Shipping starts once the order is being processed (not while Pending / Confirmed).
        if (leaving && (existingOrder.status === "PENDING" || existingOrder.status === "CONFIRMED")) return { error: "NOT_PROCESSING" as const };

        shouldNotifyShipped = existingOrder.shippingStatus !== "SHIPPED" && shippingStatus === "SHIPPED";

        // A delivered order is finished: mark it COMPLETED too (and record it in
        // the status history), so it can't be left "PENDING" or cancelled after delivery.
        const completeOnDelivery = shippingStatus === "DELIVERED" && existingOrder.status !== "COMPLETED";

        if (completeOnDelivery) {
          await tx.orderStatusHistory.create({ data: { orderId, status: "COMPLETED" } });
        }
        const order = await tx.order.update({
        where: { id: orderId },
        data: {
          ...(completeOnDelivery ? { status: "COMPLETED" as const } : {}),
          shippingStatus,
          courierName:
            shippingStatus === "NOT_SHIPPED" ? null : courierName ?? null,
          trackingNumber:
            shippingStatus === "NOT_SHIPPED" ? null : trackingNumber ?? null,
          readyToShipAt: shippingStatus === "NOT_SHIPPED" ? null : existingOrder.readyToShipAt ?? now,
          shippedAt:
            shippingStatus === "SHIPPED"
              ? existingOrder.shippedAt ?? now
              : shippingStatus === "DELIVERED"
                ? existingOrder.shippedAt ?? now
                : null,
          deliveredAt:
            shippingStatus === "DELIVERED"
              ? existingOrder.deliveredAt ?? now
              : null,
        },
        include: {
          customer: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      });
        return { order, completed: completeOnDelivery };
      });

      if ("error" in outcome) {
        const errors = {
          NOT_FOUND: [404, "Order not found"],
          CANCELLED: [400, "Cannot ship a cancelled order"],
          UNPAID: [400, "This order hasn't been paid yet. Confirm the payment before shipping it."],
          COMPLETED: [400, "This order is already completed (delivered)."],
          NOT_PROCESSING: [400, "Move the order to Processing before shipping it."],
        } as const;
        const [statusCode, message] = errors[outcome.error];
        return res.status(statusCode).json({ success: false, message });
      }
      const updatedOrder = outcome.order;
      if (shouldNotifyShipped) void notifyShipped(orderId, updatedOrder.courierName, updatedOrder.trackingNumber);
      if (outcome.completed) void notifyStatusChanged(orderId, "COMPLETED");

      if (shouldNotifyShipped) await sendShippedEmail(orderId);

      const { customer: _customer, ...responseOrder } = updatedOrder;

      return res.status(200).json({
        success: true,
        message: "Shipping information updated successfully",
        data: responseOrder,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: "Failed to update shipping information",
      });
    }
  }
);


// Eksport router supaya server.ts boleh memasangnya di /api/orders.
export default router;
