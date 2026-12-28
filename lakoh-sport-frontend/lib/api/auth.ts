// API LOG MASUK PELANGGAN: daftar, log masuk, kod email (OTP), Google/Facebook,
// lupa dan set semula kata laluan.
import { API_URL } from "@/lib/config";

/** A signed-in customer as the sign-in endpoints return it. */
export type SignedIn = {
  customer: { id: number; name: string; email: string; phone: string | null; avatarUrl: string | null; theme?: "light" | "dark" | "system" };
  token: string;
};

/** An emailed 6-digit code waiting to be entered (sign-up or two-step sign-in). */
export type Verification = { ticket: string; email: string; expiresAt: string; resendAt: string };

export type AuthConfig = { google: { clientId: string } | null; facebook: { appId: string } | null };

// FUNGSI: post - hantar POST ke /api/customers/...; jika gagal, baling ralat dengan sebab sebenar dari server (contoh peraturan kata laluan yang gagal).
async function post<T>(path: string, body: unknown, fallback: string): Promise<{ data: T; message: string }> {
  const response = await fetch(`${API_URL}/api/customers/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    // Validation replies carry the real reason in errors[0] (e.g. which password rule failed).
    throw new Error(result?.errors?.[0]?.message || result?.message || fallback);
  }
  return { data: result.data as T, message: result.message as string };
}

/** Check the details and email a code; the account is created by verifyRegistration. */
// Daftar akaun: server hantar kod ke email.
// FUNGSI: registerCustomer - langkah 1 daftar: hantar butiran; server email kod 6 digit dan pulangkan tiket pengesahan.
export async function registerCustomer(data: { name: string; email: string; password: string; phone?: string }) {
  return (await post<{ verification: Verification }>("register", data, "Registration failed")).data.verification;
}

// Sahkan kod pendaftaran dan cipta akaun.
// FUNGSI: verifyRegistration - langkah 2 daftar: hantar tiket + kod; server mencipta akaun dan memulangkan token.
export async function verifyRegistration(ticket: string, code: string) {
  return (await post<SignedIn>("register/verify", { ticket, code }, "Unable to check the code")).data;
}

/** Signed in, or a code is needed first (two-step sign-in). */
// Log masuk dengan email dan kata laluan.
// FUNGSI: loginCustomer - log masuk email + kata laluan. Jika dua langkah hidup, jawapan meminta kod email.
export async function loginCustomer(data: { email: string; password: string }) {
  return (await post<SignedIn | { otpRequired: true; verification: Verification }>("login", data, "Login failed")).data;
}

// Sahkan kod log masuk dua langkah.
// FUNGSI: verifyLogin - langkah kedua log masuk: hantar kod email.
export async function verifyLogin(ticket: string, code: string) {
  return (await post<SignedIn>("login/verify", { ticket, code }, "Unable to check the code")).data;
}

// FUNGSI: resendEmailCode - minta kod baru (selepas 60 saat).
export async function resendEmailCode(ticket: string) {
  return (await post<{ verification: Verification }>("email-code/resend", { ticket }, "Unable to send a new code")).data.verification;
}

export async function socialLogin(provider: "google", credential: string): Promise<SignedIn>;
export async function socialLogin(provider: "facebook", accessToken: string): Promise<SignedIn>;
// Log masuk dengan Google atau Facebook.
// FUNGSI: socialLogin - hantar token Google/Facebook ke server untuk disahkan; server memulangkan token Lakoh Sport.
export async function socialLogin(provider: "google" | "facebook", token: string) {
  const body = provider === "google" ? { credential: token } : { accessToken: token };
  return (await post<SignedIn>(`auth/${provider}`, body, "Sign-in failed")).data;
}

let config: Promise<AuthConfig> | null = null;
/** Which sign-in providers are set up on the server (cached). */
// FUNGSI: getAuthConfig - butang log masuk sosial yang boleh dipaparkan (disimpan sekali dalam memori).
export function getAuthConfig() {
  config ??= fetch(`${API_URL}/api/customers/auth-config`, { cache: "no-store" })
    .then((response) => response.json())
    .then((result) => (result?.data ?? { google: null, facebook: null }) as AuthConfig)
    .catch(() => {
      config = null;
      return { google: null, facebook: null };
    });
  return config;
}

// Dapatkan profil pelanggan yang sedang log masuk.
// FUNGSI: getCustomerProfile - profil pelanggan yang log masuk.
export async function getCustomerProfile(token: string) {
  const response = await fetch(`${API_URL}/api/customers/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch customer profile");
  }

  return result;
}

// FUNGSI: postAccount - POST untuk lupa/reset kata laluan; pulangkan mesej server.
async function postAccount(path: string, body: unknown): Promise<string> {
  return (await post<unknown>(path, body, "Something went wrong. Please try again.")).message;
}

/** Email a password reset link (the reply is the same whether or not the account exists). */
// requestPasswordReset: minta pautan reset kata laluan dihantar ke email.
export const requestPasswordReset = (email: string) => postAccount("forgot-password", { email });

/** Set a new password with the token from the emailed link. */
// resetPassword: tetapkan kata laluan baru menggunakan token dari pautan email.
export const resetPassword = (token: string, password: string) => postAccount("reset-password", { token, password });
