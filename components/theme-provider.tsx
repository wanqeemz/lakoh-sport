"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Light / dark / system theme for the whole site. Adds the "dark" class to
 * <html>, remembers the choice in localStorage and follows the device setting
 * until the person picks one. Print pages (job sheets) are always light,
 * since they go on white paper.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const forcedTheme = pathname.startsWith("/print") ? "light" : undefined;
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="lakoh-theme"
      forcedTheme={forcedTheme}
    >
      {children}
    </NextThemesProvider>
  );
}
