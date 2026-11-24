import { createHmac, timingSafeEqual } from "node:crypto";

export class BillplzConfigurationError extends Error {}

export function billplzConfig() {
  const required = (name: string) => {
    const value = process.env[name]?.trim();
    if (!value) throw new BillplzConfigurationError(`Payment setup is incomplete: ${name} is missing.`);
    return value;
  };
  const publicUrl = (primary: string, alias: string, backend: boolean) => {
    const raw = process.env[primary]?.trim() || process.env[alias]?.trim();
    let url: URL;
    try { url = new URL(raw || ""); } catch {
      throw new BillplzConfigurationError(`Payment setup is incomplete: set ${alias} to your ${backend ? "public HTTPS backend" : "frontend"} URL.`);
    }
    const isLocalDev =
  process.env.NODE_ENV === "development" &&
  ["localhost", "127.0.0.1"].includes(url.hostname) &&
  url.protocol === "http:";

const invalidBackendUrl =
  backend &&
  !isLocalDev &&
  (
    url.protocol !== "https:" ||
    /localhost|127\.0\.0\.1|your-public-backend-url|\.example$/i.test(
      url.hostname
    )
  );

if (
  !["http:", "https:"].includes(url.protocol) ||
  url.username ||
  url.password ||
  url.search ||
  url.hash ||
  invalidBackendUrl
) {
  throw new BillplzConfigurationError(
    `Payment setup is incomplete: invalid ${alias}`
  );
}
    return url.href.replace(/\/$/, "");
  };
  // This integration deliberately targets sandbox only.
  return {
    apiKey: required("BILLPLZ_API_KEY"),
    signatureKey: required("BILLPLZ_X_SIGNATURE_KEY"),
    collectionId: required("BILLPLZ_COLLECTION_ID"),
    backendUrl: publicUrl("BILLPLZ_BACKEND_URL", "BACKEND_PUBLIC_URL", true),
    frontendUrl: publicUrl("BILLPLZ_FRONTEND_URL", "FRONTEND_URL", false),
    origin: "https://www.billplz-sandbox.com",
  };
}

export function verifyBillplzSignature(values: Record<string, unknown>, key: string, prefix = "") {
  const signature = values.x_signature;
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const entries = Object.entries(values).filter(([name]) => name !== "x_signature");
  if (entries.some(([, value]) => value !== null && !["string", "boolean", "number"].includes(typeof value))) return false;
  const source = entries.map(([name, value]) => `${prefix}${name}${value ?? ""}`)
    .sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0)
    .join("|");
  const expected = createHmac("sha256", key).update(source).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

/** Delete a due bill at Billplz so it can no longer be paid (cancelled order, edited amount, expired hold). */
export async function cancelBillplzBill(billId: string) {
  try {
    const config = billplzConfig();
    const response = await fetch(`${config.origin}/api/v3/bills/${encodeURIComponent(billId)}`, {
      method: "DELETE",
      headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:`).toString("base64")}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) console.warn(`Billplz bill ${billId} not deleted (HTTP ${response.status})`);
  } catch (error) {
    console.warn(`Billplz bill ${billId} not deleted:`, error instanceof Error ? error.message : error);
  }
}

/** Fire-and-forget: delete each bill after the database change has been committed. */
export function cancelBillplzBills(billIds: string[]) {
  for (const billId of billIds) void cancelBillplzBill(billId);
}

export function amountInSen(amount: { toString(): string }) {
  const value = amount.toString();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Invalid payment amount");
  const [whole = "0", fraction = ""] = value.split(".");
  const sen = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(sen) || sen <= 0) throw new Error("Invalid payment amount");
  return sen;
}
