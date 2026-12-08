// Logo Lakoh Sport.
import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * The Lakoh Sport logo. "light" is the white logo for dark backgrounds (header,
 * footer, sidebar); "dark" is the navy logo for white backgrounds (print);
 * "auto" is navy in light mode and white in dark mode (cards on the auth pages).
 * Size it with a height class, e.g. className="h-10".
 */
export function BrandLogo({ tone = "light", className, priority }: { tone?: "light" | "dark" | "auto"; className?: string; priority?: boolean }) {
  const logo = (src: string, extra?: string) => (
    <Image
      src={src}
      alt="Lakoh Sport"
      width={925}
      height={416}
      // Logo sentiasa di atas halaman: muat segera (bukan lazy).
      loading="eager"
      fetchPriority={priority ? "high" : undefined}
      className={cn("h-10 w-auto select-none", className, extra)}
    />
  );
  if (tone === "auto") {
    return (
      <>
        {logo("/brand/logo-navy.png", "dark:hidden")}
        {logo("/brand/logo-white.png", "hidden dark:block")}
      </>
    );
  }
  return logo(tone === "light" ? "/brand/logo-white.png" : "/brand/logo-navy.png");
}
