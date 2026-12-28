// TEMA terang/gelap: simpan pilihan setiap akaun dan elak 'kelipan' semasa halaman dimuat.
/**
 * Light / dark theme, kept per account.
 *
 * The store and the office are separate: a page under /office or /admin uses
 * the signed-in admin's theme, every other page the signed-in customer's (or
 * the guest choice when nobody is signed in). Each account's choice is saved
 * on the server and cached in this browser under its own key, e.g.
 * "lakoh-theme:customer:24" or "lakoh-theme:admin:3", so one account's choice
 * never changes another's, even on a shared computer.
 */

// THEMES: tiga pilihan tema: light (cerah), dark (gelap), system (ikut peranti).
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export type ResolvedTheme = "light" | "dark";
export type ThemeScope = "customer" | "admin";

/** Which account's theme a page uses; print pages (job sheets) are always light. */
// FUNGSI: themeScope - halaman ini guna tema siapa: /office dan /admin -> staf; /print -> sentiasa cerah (untuk cetak); lain-lain -> pelanggan.
export function themeScope(pathname: string): ThemeScope | "print" {
  if (pathname.startsWith("/print")) return "print";
  if (pathname.startsWith("/office") || pathname.startsWith("/admin")) return "admin";
  return "customer";
}

// isTheme: semak sama ada nilai ialah salah satu tema yang sah.
export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);

const TOKEN_KEY: Record<ThemeScope, string> = { customer: "customerToken", admin: "adminToken" };
const ID_FIELD: Record<ThemeScope, string> = { customer: "customerId", admin: "adminId" };

/** The signed-in account's id from its token (only used to pick a storage key). */
// FUNGSI: accountId - id akaun daripada token (customerId atau adminId), untuk memilih kunci simpanan tema yang betul.
export function accountId(scope: ThemeScope): number | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY[scope]);
    const payload = token?.split(".")[1];
    if (!payload) return null;
    const data = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;
    const id = data[ID_FIELD[scope]];
    return typeof id === "number" && Number.isSafeInteger(id) ? id : null;
  } catch {
    return null;
  }
}

// themeStorageKey: kunci simpanan tema setiap akaun, contoh "lakoh-theme:customer:24". Akaun berbeza tidak berkongsi tema.
export const themeStorageKey = (scope: ThemeScope, id: number | null) => `lakoh-theme:${scope}:${id ?? "guest"}`;

/** Cache an account's theme in this browser (e.g. right after it signs in). */
// FUNGSI: rememberTheme - simpan tema akaun dalam pelayar sejurus selepas log masuk.
export function rememberTheme(scope: ThemeScope, id: number, theme: unknown) {
  if (!isTheme(theme)) return;
  try {
    localStorage.setItem(themeStorageKey(scope, id), theme);
  } catch {}
}

/**
 * Runs in <head> before the first paint (keep in step with the functions above):
 * picks the account for this page, reads its cached theme and sets the "dark" class.
 */
/**
 * THEME_SCRIPT: skrip kecil yang dijalankan dalam <head> SEBELUM halaman dilukis. Ia membaca tema akaun dan memasang
 * kelas "dark" lebih awal, supaya halaman tidak berkelip putih sebelum menjadi gelap.
 */
export const THEME_SCRIPT = `(function(){try{
var p=location.pathname,d=document.documentElement,t="light";
if(p.indexOf("/print")!==0){
var a=p.indexOf("/office")===0||p.indexOf("/admin")===0,id="guest";
var k=localStorage.getItem(a?"adminToken":"customerToken");
if(k){try{var j=JSON.parse(atob(k.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));var v=a?j.adminId:j.customerId;if(typeof v==="number")id=String(v)}catch(e){}}
var m=localStorage.getItem("lakoh-theme:"+(a?"admin":"customer")+":"+id);
t=m==="dark"||m==="light"?m:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
}
d.classList.toggle("dark",t==="dark");d.style.colorScheme=t;
}catch(e){}})()`;
