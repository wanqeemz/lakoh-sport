// Simpan kanvas sebagai fail cetakan PNG, TIFF atau PDF dengan resolusi (DPI) yang betul.
import { crc32 } from "@/lib/zip";

/**
 * File encoders for production print files, all in the browser:
 * - PNG with its DPI stored (pHYs), so it opens at real size;
 * - TIFF (RGB, Deflate compression, DPI stored), the usual raster for RIP software;
 * - PDF with one page at the exact real size of the part.
 * TIFF and PDF are flattened on white (paper); PNG keeps the transparent surround.
 */

export const PRINT_FORMATS = ["png", "tiff", "pdf"] as const;
export type PrintFormat = (typeof PRINT_FORMATS)[number];
export const PRINT_FORMAT_LABELS: Record<PrintFormat, string> = {
  png: "PNG",
  tiff: "TIFF",
  pdf: "PDF",
};

// Pilih format dan hasilkan fail.
export async function encodePrintFile(canvas: HTMLCanvasElement, format: PrintFormat, dpi: number): Promise<Uint8Array> {
  if (format === "png") return pngWithDpi(canvas, dpi);
  const pixels = await deflateRgb(canvas);
  return format === "tiff" ? tiff(canvas.width, canvas.height, pixels, dpi) : pdf(canvas.width, canvas.height, pixels, dpi);
}

// ---------------------------------------------------------------------------
// PNG
// ---------------------------------------------------------------------------

async function pngWithDpi(canvas: HTMLCanvasElement, dpi: number) {
  const png = await new Promise<Uint8Array>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject) : reject(new Error("Unable to create the image"))),
      "image/png"
    )
  );
  // pHYs chunk (pixels per metre) straight after IHDR (8-byte signature + 25-byte IHDR).
  const perMetre = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, 33), 0);
  out.set(chunk, 33);
  out.set(png.subarray(33), 33 + chunk.length);
  return out;
}

// ---------------------------------------------------------------------------
// Raw RGB, zlib-compressed (used by both TIFF and PDF)
// ---------------------------------------------------------------------------

/** The canvas as 8-bit RGB rows on white, zlib/deflate-compressed, read in strips to save memory. */
async function deflateRgb(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not create the print file.");
  const stream = new CompressionStream("deflate");
  const output = new Response(stream.readable).arrayBuffer();
  const writer = stream.writable.getWriter();
  const { width, height } = canvas;
  const stripRows = Math.max(1, Math.floor(4_000_000 / width));
  for (let top = 0; top < height; top += stripRows) {
    const rows = Math.min(stripRows, height - top);
    const rgba = ctx.getImageData(0, top, width, rows).data;
    const rgb = new Uint8Array(width * rows * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      const alpha = rgba[i + 3];
      if (alpha === 255) {
        rgb[j] = rgba[i];
        rgb[j + 1] = rgba[i + 1];
        rgb[j + 2] = rgba[i + 2];
      } else {
        // Flatten on white (canvas data is not premultiplied).
        const keep = alpha / 255;
        const white = 255 * (1 - keep);
        rgb[j] = rgba[i] * keep + white;
        rgb[j + 1] = rgba[i + 1] * keep + white;
        rgb[j + 2] = rgba[i + 2] * keep + white;
      }
    }
    await writer.write(rgb);
  }
  await writer.close();
  return new Uint8Array(await output);
}

// ---------------------------------------------------------------------------
// TIFF (little-endian, one strip, RGB, Adobe Deflate)
// ---------------------------------------------------------------------------

function tiff(width: number, height: number, pixels: Uint8Array, dpi: number) {
  const SHORT = 3;
  const LONG = 4;
  const RATIONAL = 5;
  const entries = 13;
  const ifdSize = 2 + entries * 12 + 4;
  const bitsOffset = 8 + ifdSize;
  const xResOffset = bitsOffset + 6;
  const yResOffset = xResOffset + 8;
  const dataOffset = yResOffset + 8;

  const head = new DataView(new ArrayBuffer(dataOffset));
  head.setUint16(0, 0x4949, true); // "II"
  head.setUint16(2, 42, true);
  head.setUint32(4, 8, true);
  head.setUint16(8, entries, true);
  let at = 10;
  const tag = (id: number, type: number, count: number, value: number) => {
    head.setUint16(at, id, true);
    head.setUint16(at + 2, type, true);
    head.setUint32(at + 4, count, true);
    if (type === SHORT && count === 1) head.setUint16(at + 8, value, true);
    else head.setUint32(at + 8, value, true);
    at += 12;
  };
  tag(256, LONG, 1, width); // ImageWidth
  tag(257, LONG, 1, height); // ImageLength
  tag(258, SHORT, 3, bitsOffset); // BitsPerSample 8,8,8
  tag(259, SHORT, 1, 8); // Compression: Adobe Deflate
  tag(262, SHORT, 1, 2); // Photometric: RGB
  tag(273, LONG, 1, dataOffset); // StripOffsets
  tag(277, SHORT, 1, 3); // SamplesPerPixel
  tag(278, LONG, 1, height); // RowsPerStrip
  tag(279, LONG, 1, pixels.length); // StripByteCounts
  tag(282, RATIONAL, 1, xResOffset); // XResolution
  tag(283, RATIONAL, 1, yResOffset); // YResolution
  tag(284, SHORT, 1, 1); // PlanarConfiguration: chunky
  tag(296, SHORT, 1, 2); // ResolutionUnit: inch
  head.setUint32(at, 0, true); // no next IFD
  for (let i = 0; i < 3; i++) head.setUint16(bitsOffset + i * 2, 8, true);
  head.setUint32(xResOffset, dpi, true);
  head.setUint32(xResOffset + 4, 1, true);
  head.setUint32(yResOffset, dpi, true);
  head.setUint32(yResOffset + 4, 1, true);

  const out = new Uint8Array(dataOffset + pixels.length);
  out.set(new Uint8Array(head.buffer), 0);
  out.set(pixels, dataOffset);
  return out;
}

// ---------------------------------------------------------------------------
// PDF (one page at real size with the image filling it)
// ---------------------------------------------------------------------------

function pdf(width: number, height: number, pixels: Uint8Array, dpi: number) {
  const encoder = new TextEncoder();
  const pageW = ((width / dpi) * 72).toFixed(3);
  const pageH = ((height / dpi) * 72).toFixed(3);
  const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q\n`;

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (body: string) => {
    offsets.push(length);
    push(`${offsets.length} 0 obj\n${body}\nendobj\n`);
  };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets.push(length);
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${pixels.length} >>\nstream\n`);
  push(pixels);
  push("\nendstream\nendobj\n");
  object(`<< /Length ${content.length} >>\nstream\n${content}endstream`);

  const xref = length;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) push(`${String(offset).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
