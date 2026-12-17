// LOG MASUK GOOGLE dan FACEBOOK: server menyemak token dengan Google/Facebook
// sebelum mempercayai email pelanggan.
import crypto from "crypto";
import jwt from "jsonwebtoken";

/**
 * Sign in with Google and Facebook: the browser gets a token from the
 * provider, and the server checks it with the provider before trusting the
 * email address. Turned on by setting the keys in .env:
 *   GOOGLE_CLIENT_ID                     (Google Cloud › Credentials › OAuth client ID, Web)
 *   FACEBOOK_APP_ID, FACEBOOK_APP_SECRET (Meta for Developers › App › Settings › Basic)
 */

export type SocialProfile = { id: string; email: string; name: string };

export class SocialAuthError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

// Semak sama ada kunci Google/Facebook telah ditetapkan dalam .env.
export function socialConfig() {
  const google = process.env.GOOGLE_CLIENT_ID?.trim() || null;
  const facebookId = process.env.FACEBOOK_APP_ID?.trim() || null;
  const facebookReady = Boolean(facebookId && process.env.FACEBOOK_APP_SECRET?.trim());
  return { google: google ? { clientId: google } : null, facebook: facebookReady ? { appId: facebookId! } : null };
}

// --- Google ---------------------------------------------------------------------

// Never leave the customer waiting on a provider that doesn't answer.
const TIMEOUT_MS = 10_000;

type Jwk = { kid?: string; [key: string]: unknown };
let googleKeys: { keys: Jwk[]; until: number } | null = null;

// Dapatkan kunci awam Google untuk menyemak tandatangan token.
async function googleKey(kid: string) {
  if (!googleKeys || googleKeys.until < Date.now() || !googleKeys.keys.some((key) => key.kid === kid)) {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/certs", { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new SocialAuthError("Google sign-in is unavailable right now. Please try again.", 503);
    const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "")?.[1] ?? 3600);
    googleKeys = { keys: ((await response.json()) as { keys: Jwk[] }).keys, until: Date.now() + maxAge * 1000 };
  }
  const key = googleKeys.keys.find((item) => item.kid === kid);
  if (!key) throw new SocialAuthError("Google sign-in failed. Please try again.");
  return crypto.createPublicKey({ key: key as never, format: "jwk" });
}

/** Check a Google ID token (from the "Sign in with Google" button). */
export async function verifyGoogleCredential(credential: string): Promise<SocialProfile> {
  const clientId = socialConfig().google?.clientId;
  if (!clientId) throw new SocialAuthError("Google sign-in isn't set up.", 503);
  const decoded = jwt.decode(credential, { complete: true });
  const kid = decoded && typeof decoded === "object" ? decoded.header.kid : undefined;
  if (!kid) throw new SocialAuthError("Google sign-in failed. Please try again.");
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(credential, await googleKey(kid), {
      algorithms: ["RS256"],
      audience: clientId,
      issuer: ["accounts.google.com", "https://accounts.google.com"],
    }) as jwt.JwtPayload;
  } catch (error) {
    if (error instanceof SocialAuthError) throw error;
    throw new SocialAuthError("Google sign-in failed or expired. Please try again.");
  }
  if (!payload.sub || typeof payload.email !== "string") throw new SocialAuthError("Google didn't share your email address.");
  if (payload.email_verified !== true) throw new SocialAuthError("Your Google email address isn't verified yet.");
  return { id: String(payload.sub), email: payload.email.toLowerCase(), name: typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : payload.email.split("@")[0] ?? "Customer" };
}

// --- Facebook -------------------------------------------------------------------

const GRAPH = "https://graph.facebook.com/v19.0";

/** Check a Facebook user access token (from the Facebook login dialog). */
export async function verifyFacebookToken(accessToken: string): Promise<SocialProfile> {
  const appId = process.env.FACEBOOK_APP_ID?.trim();
  const secret = process.env.FACEBOOK_APP_SECRET?.trim();
  if (!appId || !secret) throw new SocialAuthError("Facebook sign-in isn't set up.", 503);

  const check = await fetch(`${GRAPH}/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(`${appId}|${secret}`)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const info = (await check.json().catch(() => null)) as { data?: { is_valid?: boolean; app_id?: string; user_id?: string } } | null;
  if (!check.ok || !info?.data?.is_valid || info.data.app_id !== appId || !info.data.user_id) {
    throw new SocialAuthError("Facebook sign-in failed or expired. Please try again.");
  }
  const proof = crypto.createHmac("sha256", secret).update(accessToken).digest("hex");
  const me = await fetch(`${GRAPH}/me?fields=id,name,email&access_token=${encodeURIComponent(accessToken)}&appsecret_proof=${proof}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const profile = (await me.json().catch(() => null)) as { id?: string; name?: string; email?: string } | null;
  if (!me.ok || !profile?.id || profile.id !== info.data.user_id) throw new SocialAuthError("Facebook sign-in failed. Please try again.");
  if (!profile.email) throw new SocialAuthError("Your Facebook account didn't share an email address. Sign up with your email instead.", 400);
  return { id: profile.id, email: profile.email.toLowerCase(), name: profile.name?.trim() || (profile.email.split("@")[0] ?? "Customer") };
}
