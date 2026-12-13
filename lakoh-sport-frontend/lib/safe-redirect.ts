// Keselamatan: hanya benarkan redirect ke halaman dalam laman web ini sendiri.
/**
 * A "?redirect=" target that stays on this site, or "/" when it doesn't.
 * Rejects absolute URLs, "//host" and "/\host" (browsers treat both as another site).
 */
export function safeRedirect(target: string | null | undefined, fallback = "/"): string {
  if (!target || !target.startsWith("/") || target.startsWith("//") || target.includes("\\")) return fallback;
  try {
    const url = new URL(target, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
