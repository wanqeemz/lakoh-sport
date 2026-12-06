// HALAMAN REKA BENTUK DIKONGSI: rakan sepasukan buka reka bentuk melalui pautan kongsi.
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Layers, Link2Off, Palette, Shirt, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { compareSizes, sizeName } from "@/lib/api/products";
import type { SharedDesign } from "@/lib/api/jersey-designs";
import { assetUrl } from "@/lib/custom-jersey";
import { styleLabel } from "@/lib/jersey-design";

type Props = { params: Promise<{ token: string }> };

/** A saved design shared by link: teammates look at it before the team orders. View only. */
// Dapatkan reka bentuk dari backend menggunakan token pautan.
async function loadShared(token: string): Promise<SharedDesign | null> {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(token)) return null;
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/jersey-designs/shared/${token}`, { cache: "no-store" });
    if (!response.ok) return null;
    const result = await response.json();
    return result?.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const design = await loadShared((await params).token);
  if (!design) return { title: "Design not found | Lakoh Sport", robots: { index: false } };
  const title = `${design.name} | Jersey design by ${design.designer}`;
  const description = `${design.playerCount} jersey${design.playerCount === 1 ? "" : "s"}${design.style ? ` · ${styleLabel(design.style)}` : ""}. Designed in the Lakoh Sport 3D jersey designer.`;
  const image = assetUrl(design.previewImageUrl);
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { type: "website", siteName: "Lakoh Sport", title, description, images: image ? [image] : [] },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : [] },
  };
}

const date = (value: string) => new Date(value).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

// Komponen utama halaman.
export default async function SharedDesignPage({ params }: Props) {
  const design = await loadShared((await params).token);

  if (!design) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-24">
        <div className="max-w-md text-center">
          <Link2Off className="mx-auto size-12 text-muted-foreground" />
          <h1 className="mt-4 font-heading text-3xl font-bold uppercase">This link doesn&apos;t work any more</h1>
          <p className="mt-2 text-sm text-muted-foreground">The designer may have turned the link off or deleted the design. Ask them for a new link.</p>
          <Button className="mt-6" variant="brand" size="lg" nativeButton={false} render={<Link href="/jersey-designer" />}>
            Design your own jersey
          </Button>
        </div>
      </main>
    );
  }

  const preview = assetUrl(design.previewImageUrl);
  const sizes = Object.entries(design.sizes).sort(([a], [b]) => compareSizes(a, b));

  return (
    <main className="flex-1">
      <section className="bg-ink text-ink-foreground">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
          <p className="flex items-center gap-3 font-heading text-sm font-bold uppercase tracking-[.18em] text-ink-foreground/80">
            <span aria-hidden className="h-[3px] w-10 bg-brand" /> Shared jersey design
          </p>
          <h1 className="text-display mt-3 text-5xl font-extrabold sm:text-6xl">{design.name}</h1>
          <p className="mt-2 text-ink-muted">
            Designed by <span className="font-semibold text-ink-foreground">{design.designer}</span> · updated {date(design.updatedAt)}
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="self-start overflow-hidden rounded-2xl border bg-gradient-to-b from-zinc-100 to-zinc-200 dark:from-zinc-200 dark:to-zinc-300">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={`Front and back of ${design.name}`} className="aspect-[2/1] w-full object-contain p-4" />
          ) : (
            <Shirt className="m-auto my-24 size-16 text-zinc-400" />
          )}
        </div>

        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-3">
            {[
              { icon: Shirt, label: "Style", value: design.style ? styleLabel(design.style) : "Custom" },
              { icon: Layers, label: "Fabric", value: design.fabric ?? "Microfiber" },
              { icon: Users, label: "Jerseys", value: `${design.playerCount}` },
              { icon: Palette, label: "Names & numbers", value: design.printNames ? "Printed" : "None" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border bg-card p-3.5">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><item.icon className="size-3.5" />{item.label}</dt>
                <dd className="mt-1 font-semibold">{item.value}</dd>
              </div>
            ))}
          </dl>

          {sizes.length > 0 && (
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-semibold">Sizes so far</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {sizes.map(([size, count]) => (
                  <li key={size} className="rounded-full bg-muted px-3 py-1 text-sm">
                    {sizeName(size)} <span className="font-semibold">× {count}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">Player names are only visible to the designer.</p>
            </div>
          )}

          <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            Like it? Tell <span className="font-medium text-foreground">{design.designer}</span> your name, number and size so they can add you before ordering.
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="brand" size="lg" nativeButton={false} render={<Link href="/jersey-designer" />}>
              Design your own <ArrowUpRight className="size-4" />
            </Button>
            <Button variant="outline" size="lg" nativeButton={false} render={<Link href="/products" />}>
              Shop jerseys
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
