// Servis JERSI CUSTOM semasa membuat pesanan: muat gambar pelanggan
// dan sediakan data item pesanan (reka bentuk, pratonton, pemain).
import { Prisma } from "../generated/prisma/client";
import { summarizeSizes, type JerseyPiece } from "../utils/custom-jersey";

/**
 * A customer-designed jersey as sent by the designer (already validated by Zod).
 * Design format v2: images and lettering arranged on the jersey's flat pattern
 * pieces, in template units (1 unit ≈ 2 cm on a size M jersey).
 */
export type DesignLayerInput =
  | {
      id: string;
      kind: "image";
      piece: JerseyPiece;
      uploadId: number;
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
    }
  | {
      id: string;
      kind: "name" | "number";
      piece: "FRONT" | "BACK";
      x: number;
      y: number;
      size: number;
      rotation: number;
    };

export type CustomJerseyDesignInput = {
  design: {
    version: 2;
    colors: Record<JerseyPiece, string>;
    layers: DesignLayerInput[];
    lettering: Prisma.InputJsonObject;
    printNames?: boolean;
    notes?: string;
    fabric?: string;
  };
  previewUploadId: number;
  players: { name: string; number: string; size: string }[];
};

type Upload = Prisma.CustomJerseyUploadGetPayload<object>;

// Muat semua gambar yang digunakan dalam reka bentuk dan pastikan ia milik pelanggan ini.
/**
 * Load every image the designs refer to. All of them must belong to this
 * customer, otherwise throws INVALID_UPLOADS.
 */
export async function loadCustomerUploads(
  tx: Prisma.TransactionClient,
  customerId: number,
  designs: CustomJerseyDesignInput[]
): Promise<Map<number, Upload>> {
  const uploadIds = [
    ...new Set(
      designs.flatMap((item) => [
        item.previewUploadId,
        ...item.design.layers.flatMap((layer) => (layer.kind === "image" ? [layer.uploadId] : [])),
      ])
    ),
  ];

  const uploads = uploadIds.length
    ? await tx.customJerseyUpload.findMany({ where: { id: { in: uploadIds }, customerId } })
    : [];

  if (uploads.length !== uploadIds.length) {
    throw new Error("INVALID_UPLOADS");
  }

  return new Map(uploads.map((upload) => [upload.id, upload]));
}

// Sediakan medan item pesanan untuk jersi custom (salinan reka bentuk, gambar pratonton,
// ringkasan saiz dan senarai pemain).
/**
 * Order-item fields for a custom jersey: design snapshot, preview, size summary
 * and players. Price is set by the caller (it depends on the whole order).
 */
export function customJerseyItemFields(item: CustomJerseyDesignInput, uploads: Map<number, Upload>) {
  const preview = uploads.get(item.previewUploadId);

  if (!preview || preview.kind !== "PREVIEW") {
    throw new Error("INVALID_UPLOADS");
  }

  // Snapshot each image's file details so the order keeps working even if the
  // customer uploads more images later.
  const layers = item.design.layers.map((layer) => {
    if (layer.kind !== "image") return layer;

    const upload = uploads.get(layer.uploadId);
    if (!upload || upload.kind !== "ARTWORK") {
      throw new Error("INVALID_UPLOADS");
    }

    return {
      ...layer,
      fileUrl: upload.fileUrl,
      originalName: upload.originalName,
      pixelWidth: upload.width,
      pixelHeight: upload.height,
    };
  });

  return {
    quantity: item.players.length,
    size: summarizeSizes(item.players.map((player) => player.size)),
    jerseyColor: item.design.colors.FRONT,
    previewImageUrl: preview.fileUrl,
    customDesign: {
      ...item.design,
      layers,
    },
    // Plain jerseys (no names or numbers) keep only each player's size.
    players: item.players.map((player) => ({
      name: item.design.printNames === false ? "" : player.name.trim().toUpperCase(),
      number: item.design.printNames === false ? "" : player.number,
      size: player.size,
    })),
  };
}
