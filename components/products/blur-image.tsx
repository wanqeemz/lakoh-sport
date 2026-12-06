// Gambar dengan latar kabur semasa dimuat.
/* eslint-disable @next/next/no-img-element -- product pictures come from the API server */
import { cn } from "@/lib/utils";

/** A product photo filling its own box (thumbnails in the cart, checkout, orders …). */
export function BlurImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden", className)}>
      <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
    </span>
  );
}
