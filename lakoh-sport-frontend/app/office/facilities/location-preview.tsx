"use client";
// Pratonton lokasi padang di Google Maps.

import { useEffect, useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";

import { mapEmbedUrl, mapSearchUrl } from "@/lib/maps";

/**
 * Live Google map of the address being typed in the facility form, so the
 * office can check the pin customers will see before saving. Waits for typing
 * to pause before reloading the map.
 */
export function LocationPreview({ address }: { address: string }) {
  const [shown, setShown] = useState(address.trim());

  useEffect(() => {
    const timer = window.setTimeout(() => setShown(address.trim()), 900);
    return () => window.clearTimeout(timer);
  }, [address]);

  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <MapPin className="size-4" /> Map preview (what customers see)
        </p>
        {shown && (
          <a
            href={mapSearchUrl(shown)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Open in Google Maps <ExternalLink className="size-3" />
          </a>
        )}
      </div>
      {shown.length >= 2 ? (
        <iframe
          key={shown}
          title="Facility location preview"
          src={mapEmbedUrl(shown)}
          className="h-64 w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <p className="flex h-64 items-center justify-center p-4 text-center text-sm text-muted-foreground">
          Type the location above to see it on the map.
        </p>
      )}
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        For an exact pin, use the place name and full address as shown on Google Maps, e.g.{" "}
        <span className="font-medium text-foreground">LAKOH ARENA, LOT 1072, BATU 9 KADOK, 16450 Ketereh, Kelantan</span>. If the pin
        only shows the town, add more of the address.
      </p>
    </div>
  );
}
