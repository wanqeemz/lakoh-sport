// PEMBAYARAN STRIPE: cipta halaman bayaran (Stripe Checkout), semak status bayaran,
// tutup pautan lama dan sahkan webhook. Status 'dibayar' hanya diambil dari Stripe.
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stripe Checkout (hosted payment page) for shop / custom jersey orders and
 * pitch bookings. Calls the Stripe REST API directly.
 *
 *   STRIPE_SECRET_KEY        sk_test_… (test mode) or sk_live_…
 *   STRIPE_WEBHOOK_SECRET    whsec_… (optional locally: returning customers are
 *                            verified with the API; needed once live)
 *   STRIPE_PAYMENT_METHODS   default "card,grabpay": card plus a QR wallet.
 *                            Each one must be turned on in Dashboard ›
 *                            Settings › Payment methods (also alipay, fpx…).
 *   FRONTEND_URL             where customers come back after paying.
 *
 * The paid state is only ever taken from Stripe itself (webhook with a valid
 * signature, or a session fetched with the secret key), never from the browser.
 */

// StripeConfigurationError: ralat apabila tetapan Stripe di server tidak lengkap (contoh kunci rahsia tiada dalam .env).
export class StripeConfigurationError extends Error {}
/**
 * StripeRequestError: ralat apabila Stripe menolak permintaan kita.
 * Ia menyimpan status HTTP, parameter yang bermasalah dan kod ralat Stripe, supaya kod lain boleh bertindak ikut jenis ralat.
 */
export class StripeRequestError extends Error {
  constructor(message: string, public status: number, public param?: string, public code?: string) {
    super(message);
  }
}

// Alamat API Stripe yang sebenar. Semua panggilan Stripe pergi ke sini, dari SERVER sahaja (kunci rahsia tidak pernah ke pelayar).
const STRIPE_API = "https://api.stripe.com";
// Domain halaman bayaran Stripe. Digunakan untuk sahkan URL yang Stripe beri memang milik Stripe.
export const STRIPE_CHECKOUT_ORIGIN = "https://checkout.stripe.com";
// Senarai kaedah bayaran yang sistem ini kenal. Kaedah lain dalam .env diabaikan.
const KNOWN_METHODS = new Set(["card", "grabpay", "alipay", "wechat_pay", "fpx", "paynow", "promptpay", "link"]);

/** Labels for the payment methods customers see in the shop. */
// Nama kaedah bayaran yang ditunjukkan kepada pelanggan, contoh grabpay -> "GrabPay (QR)".
export const METHOD_LABELS: Record<string, string> = {
  card: "Card",
  grabpay: "GrabPay (QR)",
  alipay: "Alipay (QR)",
  wechat_pay: "WeChat Pay (QR)",
  fpx: "FPX online banking",
  paynow: "PayNow (QR)",
  promptpay: "PromptPay (QR)",
  link: "Link",
};

// URL frontend untuk pelanggan kembali selepas membayar.
/**
 * FUNGSI: frontendUrl
 * APA: Baca alamat laman web (FRONTEND_URL) dari .env, ke mana pelanggan dihantar balik selepas membayar.
 * SEMAKAN: mesti http/https, tiada nama pengguna, kata laluan, query atau # di dalamnya.
 *   Ini mengelak tetapan yang salah atau berbahaya digunakan sebagai pautan balik.
 * OUTPUT: alamat tanpa "/" di hujung, contoh "https://lakohsport.shop".
 */
function frontendUrl() {
  const raw = process.env.FRONTEND_URL?.trim();
  try {
    const url = new URL(raw || "");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
    return url.href.replace(/\/$/, "");
  } catch {
    throw new StripeConfigurationError("Payment setup is incomplete: set FRONTEND_URL to your website address.");
  }
}

/**
 * FUNGSI: apiBase
 * APA: Alamat API Stripe yang digunakan. Biasanya alamat Stripe sebenar.
 * Untuk ujian di laptop sahaja, boleh dihala ke pelayan Stripe palsu di localhost. Alamat lain ditolak.
 */
function apiBase() {
  // Only for local tests against a fake Stripe server.
  const raw = process.env.STRIPE_API_BASE?.trim();
  if (!raw) return STRIPE_API;
  const url = new URL(raw);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new StripeConfigurationError("STRIPE_API_BASE may only point to a local test server.");
  return url.href.replace(/\/$/, "");
}

// Kaedah bayaran yang dibenarkan (kad, GrabPay ...).
/**
 * FUNGSI: paymentMethods
 * APA: Senarai kaedah bayaran yang dihidupkan, dari STRIPE_PAYMENT_METHODS dalam .env (lalai: "card,grabpay").
 * CARA: pecah ikut koma, buang ruang, huruf kecil, simpan yang dikenali sahaja, buang pendua.
 * OUTPUT: contoh ["card", "grabpay"]. Jika tiada yang sah, sekurang-kurangnya ["card"].
 */
export function paymentMethods() {
  const list = (process.env.STRIPE_PAYMENT_METHODS || "card,grabpay")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => KNOWN_METHODS.has(item));
  return list.length ? [...new Set(list)] : ["card"];
}

// Semak kunci Stripe dalam .env.
/**
 * FUNGSI: stripeConfig
 * APA: Kumpul semua tetapan Stripe dan pastikan ia sah sebelum digunakan.
 * SEMAKAN: STRIPE_SECRET_KEY mesti bermula sk_test_ / sk_live_ (atau rk_ untuk kunci terhad).
 * OUTPUT: kunci rahsia, testMode (true jika sk_test_, iaitu mod ujian, tiada wang sebenar),
 *   rahsia webhook, alamat frontend, kaedah bayaran dan alamat API.
 */
export function stripeConfig() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || !/^(sk|rk)_(test|live)_\w+$/.test(secretKey)) {
    throw new StripeConfigurationError("Payment setup is incomplete: STRIPE_SECRET_KEY is missing.");
  }
  return {
    secretKey,
    testMode: /^(sk|rk)_test_/.test(secretKey),
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() || null,
    frontendUrl: frontendUrl(),
    methods: paymentMethods(),
    api: apiBase(),
  };
}

/** What the shop may show about payments (no secrets). */
/**
 * FUNGSI: stripePublicStatus
 * APA: Maklumat bayaran yang SELAMAT untuk dihantar ke pelayar: sudah sedia atau belum, mod ujian,
 *   dan kaedah bayaran beserta labelnya. Tiada kunci rahsia di sini.
 */
export function stripePublicStatus() {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const ready = /^(sk|rk)_(test|live)_\w+$/.test(key);
  return {
    ready,
    testMode: ready && /^(sk|rk)_test_/.test(key),
    methods: paymentMethods().map((id) => ({ id, label: METHOD_LABELS[id] ?? id })),
  };
}

/** Stripe's form encoding: a[b][0][c]=value. */
// Tukar data kepada format borang yang diterima Stripe.
/**
 * FUNGSI: encode
 * APA: Tukar objek JavaScript kepada format borang yang Stripe mahu, contoh
 *   { line_items: [{ quantity: 1 }] } -> "line_items[0][quantity]=1".
 * CARA: rekursif. Objek dan tatasusunan bersarang menambah [nama] atau [indeks] pada kunci.
 *   Nilai kosong (undefined/null) dilangkau.
 */
function encode(params: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const key = prefix ? `${prefix}[${name}]` : name;
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item !== null && typeof item === "object") encode(item as Record<string, unknown>, `${key}[${index}]`, out);
        else out.append(`${key}[${index}]`, String(item));
      });
    } else if (typeof value === "object") {
      encode(value as Record<string, unknown>, key, out);
    } else {
      out.append(key, String(value));
    }
  }
  return out;
}

// Fungsi asas untuk memanggil API Stripe dengan kunci rahsia.
/**
 * FUNGSI: stripe (fungsi asas memanggil Stripe)
 * APA: Hantar satu permintaan ke API Stripe dan pulangkan jawapannya sebagai JSON.
 * INPUT: method (GET/POST), path (contoh "checkout/sessions"), params (data).
 * CARA:
 *   - Kunci rahsia dihantar dalam header Authorization: Bearer sk_...
 *   - Versi API Stripe ditetapkan (Stripe-Version) supaya perubahan Stripe tidak memecahkan sistem.
 *   - Had masa 15 saat supaya server tidak tergantung jika Stripe lambat.
 *   - Jika Stripe menolak, baling StripeRequestError bersama mesej Stripe.
 */
async function stripe<T>(method: "GET" | "POST", path: string, params?: Record<string, unknown>): Promise<T> {
  const config = stripeConfig();
  const body = params && method === "POST" ? encode(params) : undefined;
  const query = params && method === "GET" ? `?${encode(params)}` : "";
  const response = await fetch(`${config.api}/v1/${path}${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      "Stripe-Version": "2024-06-20",
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(body ? { body } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = result?.error ?? {};
    throw new StripeRequestError(String(error.message || `Stripe request failed (HTTP ${response.status})`), response.status, error.param, error.code);
  }
  return result as T;
}

/**
 * CheckoutSession: maklumat satu halaman bayaran Stripe.
 *   id: contoh "cs_test_..."; url: alamat halaman bayaran;
 *   status: open (belum selesai), complete (selesai), expired (tamat);
 *   payment_status: paid / unpaid; amount_total: jumlah dalam sen;
 *   metadata: label kita sendiri (jenis dan id pesanan/tempahan) untuk padankan bayaran dengan rekod.
 */
export type CheckoutSession = {
  id: string;
  url: string | null;
  status: "open" | "complete" | "expired";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null;
  currency: string | null;
  metadata: Record<string, string> | null;
  payment_method_types?: string[];
  payment_intent: string | { id: string; status?: string; payment_method?: { type?: string } | string | null } | null;
};

/** Amount in sen (RM 12.50 → 1250), exact from the stored decimal. */
/**
 * FUNGSI: amountInSen
 * APA: Tukar harga RM kepada sen, kerana Stripe mengira dalam unit terkecil (RM 12.50 -> 1250).
 * CARA: dibaca sebagai TEKS ("12.50"), bukan nombor perpuluhan, supaya tiada ralat pembundaran.
 *   Jumlah yang pelik atau 0 ditolak.
 */
export function amountInSen(amount: { toString(): string }) {
  const value = amount.toString();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Invalid payment amount");
  const [whole = "0", fraction = ""] = value.split(".");
  const sen = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(sen) || sen <= 0) throw new Error("Invalid payment amount");
  return sen;
}

/**
 * CheckoutInput: maklumat untuk mencipta halaman bayaran:
 *   kind ("order" atau "booking") dan id rekod, reference (nombor pesanan), description (nama dalam Stripe),
 *   amountSen, email pelanggan, successPath / cancelPath (ke mana kembali), tempoh sah halaman, dan kaedah bayaran.
 */
export type CheckoutInput = {
  kind: "order" | "booking";
  id: number;
  reference: string;
  description: string;
  amountSen: number;
  email: string;
  successPath: string;
  cancelPath: string;
  /** When the payment page closes (Stripe allows 30 minutes to 24 hours). */
  expiresInMinutes: number;
  /** Only these methods on the payment page (from chosenMethods()); default: all that are on. */
  methods?: string[];
};

/**
 * The method the customer picked in the shop ("card", "grabpay", …) as the
 * list for the payment page. Anything not turned on means "all methods".
 */
// Kaedah bayaran yang dipilih pelanggan (kad atau QR); jika tiada, semua kaedah.
/**
 * FUNGSI: chosenMethods
 * APA: Kaedah bayaran yang pelanggan pilih di kedai (contoh "grabpay"), sebagai senarai untuk halaman Stripe.
 * Jika pilihan itu tidak dihidupkan atau kosong, tunjuk semua kaedah yang dihidupkan.
 */
export function chosenMethods(raw: unknown) {
  const all = paymentMethods();
  const id = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return all.includes(id) ? [id] : all;
}

/** True when an open session offers exactly these methods (so it can be reused). */
/**
 * FUNGSI: sameMethods
 * APA: Semak sama ada halaman bayaran yang masih terbuka menawarkan kaedah yang SAMA dengan pilihan pelanggan.
 * KENAPA: jika sama, halaman lama boleh digunakan semula, bukannya mencipta halaman baru setiap kali.
 */
export function sameMethods(session: CheckoutSession, methods: string[]) {
  const offered = session.payment_method_types;
  if (!offered) return false;
  return [...offered].sort().join(",") === [...methods].sort().join(",");
}

// Cipta sesi Stripe Checkout dan pulangkan URL halaman bayaran.
/**
 * FUNGSI: createCheckoutSession
 * APA: Cipta halaman bayaran Stripe Checkout dan pulangkan sesi (termasuk URL untuk dihantar kepada pelanggan).
 * INPUT: CheckoutInput.
 * LANGKAH:
 *   1. Tempoh sah halaman dihadkan antara 31 minit dan hampir 24 jam (had Stripe).
 *   2. metadata { kind, id, reference } dilekatkan pada sesi dan pada bayaran. Bila Stripe memberitahu
 *      "sudah dibayar", kita tahu bayaran itu untuk pesanan/tempahan yang mana.
 *   3. success_url mengandungi {CHECKOUT_SESSION_ID}; Stripe menggantikannya dengan id sesi sebenar,
 *      supaya halaman kita boleh menyemak bayaran itu selepas pelanggan kembali.
 *   4. Jika Stripe menolak dompet QR (belum dihidupkan dalam akaun Stripe), cuba semula dengan kad sahaja
 *      supaya pelanggan masih boleh membayar.
 *   5. Sahkan URL yang dipulangkan memang di checkout.stripe.com dan id bermula "cs_".
 * KESELAMATAN: butiran kad dimasukkan di laman Stripe, tidak pernah melalui server Lakoh Sport.
 */
export async function createCheckoutSession(input: CheckoutInput): Promise<CheckoutSession> {
  const config = stripeConfig();
  const methods = input.methods?.length ? input.methods : config.methods;
  const minutes = Math.min(24 * 60 - 5, Math.max(31, input.expiresInMinutes));
  const metadata = { kind: input.kind, id: String(input.id), reference: input.reference };
  const params = (methods: string[]) => ({
    mode: "payment",
    payment_method_types: methods,
    line_items: [{ quantity: 1, price_data: { currency: "myr", unit_amount: input.amountSen, product_data: { name: input.description.slice(0, 250) } } }],
    customer_email: input.email,
    client_reference_id: `${input.kind}-${input.id}`,
    metadata,
    payment_intent_data: { metadata, description: input.description.slice(0, 250) },
    success_url: `${config.frontendUrl}${input.successPath}${input.successPath.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.frontendUrl}${input.cancelPath}`,
    expires_at: Math.floor(Date.now() / 1000) + minutes * 60,
  });
  let session: CheckoutSession;
  try {
    session = await stripe<CheckoutSession>("POST", "checkout/sessions", params(methods));
  } catch (error) {
    // A wallet that isn't turned on in the Stripe account: still let customers pay by card.
    const methodProblem = error instanceof StripeRequestError && error.status === 400 && (error.param?.startsWith("payment_method_types") || /payment method/i.test(error.message));
    if (!methodProblem || (methods.length === 1 && methods[0] === "card")) throw error;
    console.warn(`Stripe refused payment methods ${methods.join(", ")} (${(error as Error).message}). Using card only; turn them on in the Stripe Dashboard.`);
    session = await stripe<CheckoutSession>("POST", "checkout/sessions", params(["card"]));
  }
  if (!session.url || new URL(session.url).origin !== STRIPE_CHECKOUT_ORIGIN || !/^cs_\w+$/.test(session.id)) {
    throw new StripeRequestError("Stripe returned an unexpected payment page", 502);
  }
  return session;
}

// Dapatkan semula sesi bayaran dari Stripe untuk semakan.
/**
 * FUNGSI: retrieveCheckoutSession
 * APA: Tanya Stripe terus tentang satu sesi bayaran (guna kunci rahsia), contohnya selepas pelanggan kembali.
 * CARA: id mesti bermula "cs_"; expand meminta Stripe sertakan kaedah bayaran yang digunakan.
 */
export function retrieveCheckoutSession(id: string) {
  if (!/^cs_\w+$/.test(id)) throw new StripeRequestError("Invalid session", 400);
  return stripe<CheckoutSession>("GET", `checkout/sessions/${id}`, { expand: ["payment_intent.payment_method"] });
}

/** The payment method a completed session was paid with (card, grabpay, …). */
/**
 * FUNGSI: sessionMethod
 * APA: Ambil kaedah yang pelanggan guna untuk membayar (contoh "card" atau "grabpay") daripada sesi yang sudah selesai.
 * OUTPUT: nama kaedah, atau null jika Stripe tidak menyertakannya.
 */
export function sessionMethod(session: CheckoutSession) {
  const intent = session.payment_intent;
  if (!intent || typeof intent === "string") return null;
  const method = intent.payment_method;
  return method && typeof method === "object" && typeof method.type === "string" ? method.type.slice(0, 40) : null;
}

/** True only when Stripe says this exact session paid this exact amount for this record. */
/**
 * FUNGSI: sessionPaid
 * APA: Keputusan akhir "adakah ini benar-benar sudah dibayar?".
 * OUTPUT: true HANYA jika SEMUA syarat dipenuhi:
 *   - sesi selesai (complete) dan status bayaran "paid";
 *   - jumlah yang dibayar sama tepat dengan jumlah pesanan (dalam sen);
 *   - mata wang MYR;
 *   - metadata menunjuk kepada jenis dan id rekod yang sama.
 * KENAPA ketat: supaya sesi bayaran untuk pesanan lain, atau jumlah yang berbeza, tidak boleh digunakan
 *   untuk menandakan pesanan ini sebagai dibayar.
 */
export function sessionPaid(session: CheckoutSession, expected: { kind: "order" | "booking"; id: number; amountSen: number }) {
  return (
    session.status === "complete" &&
    session.payment_status === "paid" &&
    session.amount_total === expected.amountSen &&
    session.currency === "myr" &&
    session.metadata?.kind === expected.kind &&
    session.metadata?.id === String(expected.id)
  );
}

/** Close an open payment page so it can no longer be paid. Never throws. */
/**
 * FUNGSI: expireCheckoutSession
 * APA: Tutup halaman bayaran yang masih terbuka supaya ia tidak boleh dibayar lagi
 *   (contoh pesanan dibatalkan, atau halaman baru dicipta).
 * CARA: minta Stripe "expire". Jika sesi sudah selesai atau tamat, itu bukan masalah, jadi ralat itu diabaikan.
 *   Fungsi ini tidak pernah membaling ralat, supaya kerja lain tidak gagal kerananya.
 */
export async function expireCheckoutSession(id: string) {
  try {
    await stripe("POST", `checkout/sessions/${id}/expire`, {});
  } catch (error) {
    // Already complete / expired is fine.
    if (!(error instanceof StripeRequestError && error.status === 400)) {
      console.warn(`Stripe session ${id} not expired:`, error instanceof Error ? error.message : error);
    }
  }
}

/** Fire-and-forget: close each payment page after the database change has been committed. */
/**
 * FUNGSI: expireCheckoutSessions
 * APA: Tutup beberapa halaman bayaran sekaligus, tanpa menunggu jawapan (fire-and-forget).
 * Dipanggil SELEPAS perubahan pangkalan data disimpan, supaya kita tidak menutup halaman untuk perubahan yang gagal.
 */
export function expireCheckoutSessions(ids: string[]) {
  for (const id of ids) void expireCheckoutSession(id);
}

/** Check a webhook's Stripe-Signature header (t=…,v1=…) against the raw body. */
/**
 * FUNGSI: verifyWebhookSignature (penting untuk panel)
 * APA: Sahkan bahawa mesej webhook benar-benar dari Stripe, bukan dari orang yang berpura-pura.
 * INPUT:
 *   - rawBody: badan mesej asal, tepat seperti diterima (sebab itu webhook dipasang sebelum pembaca JSON).
 *   - header: Stripe-Signature, contoh "t=1700000000,v1=abc123...".
 *   - secret: rahsia webhook (whsec_...) yang hanya Stripe dan server kita tahu.
 *   - toleranceSeconds: mesej lebih lama daripada 5 minit ditolak (elak mesej lama dihantar semula, "replay").
 * CARA:
 *   1. Ambil masa (t) dan tandatangan (v1) daripada header.
 *   2. Kira sendiri HMAC-SHA256 bagi "masa.badan" dengan rahsia webhook.
 *   3. Bandingkan dengan tandatangan Stripe menggunakan timingSafeEqual (masa perbandingan tetap).
 * OUTPUT: true jika sepadan. Tanpa rahsia itu, tiada sesiapa boleh menghasilkan tandatangan yang betul.
 */
export function verifyWebhookSignature(rawBody: Buffer, header: string | undefined, secret: string, toleranceSeconds = 300) {
  if (!header) return false;
  const parts = header.split(",").map((part) => part.split("=") as [string, string?]);
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1]);
  const signatures = parts.filter(([key, value]) => key === "v1" && value && /^[a-f0-9]{64}$/.test(value)).map(([, value]) => Buffer.from(value!, "hex"));
  if (!Number.isFinite(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest();
  return signatures.some((signature) => signature.length === expected.length && timingSafeEqual(signature, expected));
}
