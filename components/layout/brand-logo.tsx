import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * The Lakoh Sport logo. "light" is the white logo for dark backgrounds (header,
 * footer, sidebar); "dark" is the navy logo for white backgrounds (cards, print).
 * Size it with a height class, e.g. className="h-10".
 */
export function BrandLogo({ tone = "light", className, priority }: { tone?: "light" | "dark"; className?: string; priority?: boolean }) {
  return (
    <Image
      src={tone === "light" ? "/brand/logo-white.png" : "/brand/logo-navy.png"}
      alt="Lakoh Sport"
      width={925}
      height={416}
      priority={priority}
      className={cn("h-10 w-auto select-none", className)}
    />
  );
}
