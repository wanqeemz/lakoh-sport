"use client";
// PENYEDIA TEMA: urus tema terang/gelap untuk seluruh aplikasi dan simpan pilihan setiap akaun.

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

import { fetchAccountTheme, saveAccountTheme } from "@/lib/api/theme";
import { accountId, isTheme, themeScope, themeStorageKey, type ResolvedTheme, type Theme } from "@/lib/theme";

/**
 * Light / dark / system theme, per account (see lib/theme.ts). Store pages use
 * the signed-in customer's theme, office pages the signed-in admin's, so a
 * customer choosing dark mode never changes the office, and the other way round.
 * The choice is saved on the account and cached in this browser; the inline
 * script in the root layout applies it before the first paint.
 */

type ThemeContextValue = {
  /** The account's choice ("system" follows the device). */
  theme: Theme;
  /** What is shown: light or dark. */
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
});

// useTheme: cara komponen lain membaca dan menukar tema, contoh const { resolvedTheme, setTheme } = useTheme().
export const useTheme = () => useContext(ThemeContext);

const THEME_EVENT = "lakoh-theme-changed";
const LEGACY_KEY = "lakoh-theme"; // one theme for everyone on the browser (before per-account themes)

// FUNGSI: subscribeStorage - dengar perubahan tema (dari tab lain melalui event storage, atau dari tab ini melalui THEME_EVENT).
function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

const DARK_QUERY = "(prefers-color-scheme: dark)";
// FUNGSI: subscribeSystem - dengar perubahan tema sistem peranti (gelap/cerah), untuk pilihan "system".
function subscribeSystem(onChange: () => void) {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const subscribeNothing = () => () => {};

// FUNGSI: readStored - baca tema yang disimpan dalam pelayar bagi akaun ini; null jika tiada atau localStorage disekat.
function readStored(key: string | null): string | null {
  if (!key) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// FUNGSI: writeStored - simpan tema dalam pelayar dan maklumkan semua pendengar dalam tab ini.
function writeStored(key: string, theme: Theme) {
  try {
    localStorage.setItem(key, theme);
  } catch {}
  window.dispatchEvent(new Event(THEME_EVENT));
}

// Tukar kelas tema pada <html>.
/**
 * FUNGSI: applyTheme
 * APA: Tukar kelas "dark" pada <html>. Semua warna CSS (Tailwind dark:) mengikut kelas ini.
 * Semasa menukar, animasi warna dimatikan seketika supaya seluruh halaman bertukar sekaligus tanpa kelipan.
 */
function applyTheme(resolved: ResolvedTheme, animate: boolean) {
  const root = document.documentElement;
  if (root.classList.contains("dark") === (resolved === "dark") && root.style.colorScheme === resolved) return;

  // Switch without every colour transition running at once.
  const style = animate ? null : document.createElement("style");
  if (style) {
    style.appendChild(document.createTextNode("*,*::before,*::after{transition:none!important}"));
    document.head.appendChild(style);
  }
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
  if (style) {
    void window.getComputedStyle(document.body).opacity; // apply the change before re-enabling transitions
    window.setTimeout(() => style.remove(), 1);
  }
}

// Komponen penyedia tema.
/**
 * KOMPONEN: ThemeProvider
 * APA: Urus tema light/dark/system bagi SETIAP AKAUN.
 *   - Halaman kedai guna tema pelanggan; halaman Office guna tema staf (themeScope).
 *   - Pilihan disimpan di server pada akaun DAN disalin ke pelayar, supaya ia sama di semua peranti.
 *   - Bila pilihan di server berbeza (ditukar di peranti lain), pilihan server digunakan.
 * useSyncExternalStore: cara React yang selamat untuk membaca nilai dari luar React (localStorage, tema sistem).
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const scope = themeScope(pathname);
  const accountScope = scope === "print" ? null : scope;

  // Re-read on navigation, sign-in / sign-out (storage) and theme changes.
  const id = useSyncExternalStore(subscribeStorage, () => (accountScope ? accountId(accountScope) : null), () => null);
  const key = accountScope ? themeStorageKey(accountScope, id) : null;
  const stored = useSyncExternalStore(subscribeStorage, () => readStored(key), () => null);
  const systemDark = useSyncExternalStore(subscribeSystem, () => window.matchMedia(DARK_QUERY).matches, () => false);
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);

  const theme: Theme = isTheme(stored) ? stored : "system";
  const resolvedTheme: ResolvedTheme = scope === "print" ? "light" : theme === "system" ? (systemDark ? "dark" : "light") : theme;

  // The inline script already set the class on first load; keep it in step afterwards
  // (navigation between store and office, sign-in, theme changes, dev remounts).
  useLayoutEffect(() => {
    if (hydrated) applyTheme(resolvedTheme, false);
  }, [hydrated, resolvedTheme]);

  // Forget the old shared theme so it can't leak into anyone's account.
  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_KEY);
    } catch {}
  }, []);

  // The account's saved theme wins over this browser's copy (chosen on another device).
  const changedHere = useRef(new Set<string>());
  useEffect(() => {
    if (!accountScope || id === null || !key) return;
    const controller = new AbortController();
    fetchAccountTheme(accountScope, controller.signal)
      .then((saved) => {
        if (saved && !changedHere.current.has(key) && saved !== readStored(key)) writeStored(key, saved);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [accountScope, id, key]);

  const setTheme = useCallback(
    (next: Theme) => {
      if (!accountScope || !key || !isTheme(next)) return;
      changedHere.current.add(key);
      writeStored(key, next);
      if (id !== null) saveAccountTheme(accountScope, next).catch(() => {});
    },
    [accountScope, id, key]
  );

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
