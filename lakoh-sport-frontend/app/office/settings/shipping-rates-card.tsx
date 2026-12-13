"use client";
// KAD KADAR PENGHANTARAN: harga kg pertama/tambahan setiap zon dan berat produk.

import { useEffect, useState } from "react";
import { Loader2, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAdminShippingRates, saveAdminShippingRates, type ShippingRates } from "@/lib/api/shipping";

type Draft = Record<Exclude<keyof ShippingRates, "updatedAt" | "freeShippingMin">, string> & { freeShippingMin: string };

const toDraft = (rates: ShippingRates): Draft => ({
  westFirstKg: rates.westFirstKg.toFixed(2),
  westExtraKg: rates.westExtraKg.toFixed(2),
  eastFirstKg: rates.eastFirstKg.toFixed(2),
  eastExtraKg: rates.eastExtraKg.toFixed(2),
  freeShippingMin: rates.freeShippingMin === null ? "" : rates.freeShippingMin.toFixed(2),
  packagingGrams: String(rates.packagingGrams),
  jerseyGrams: String(rates.jerseyGrams),
  pantsGrams: String(rates.pantsGrams),
  socksGrams: String(rates.socksGrams),
  accessoryGrams: String(rates.accessoryGrams),
  customJerseyGrams: String(rates.customJerseyGrams),
});

const ZONES = [
  { title: "Peninsular Malaysia", first: "westFirstKg", extra: "westExtraKg" },
  { title: "Sabah, Sarawak & Labuan", first: "eastFirstKg", extra: "eastExtraKg" },
] as const;

const WEIGHTS = [
  { key: "jerseyGrams", label: "Jersey" },
  { key: "pantsGrams", label: "Pants" },
  { key: "socksGrams", label: "Socks" },
  { key: "accessoryGrams", label: "Accessory" },
  { key: "customJerseyGrams", label: "Custom jersey" },
  { key: "packagingGrams", label: "Packaging (per parcel)" },
] as const;

/** Office > Settings: the courier rate card used for delivery charges at checkout. */
export function ShippingRatesCard() {
  const [saved, setSaved] = useState<ShippingRates | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    getAdminShippingRates()
      .then((rates) => {
        setSaved(rates);
        setDraft(toDraft(rates));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load delivery rates"))
      .finally(() => setLoading(false));
  }, []);

  const set = (key: keyof Draft, value: string) => draft && setDraft({ ...draft, [key]: value });
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  // Simpan kadar penghantaran.
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const rates = await saveAdminShippingRates({
        westFirstKg: Number(draft.westFirstKg),
        westExtraKg: Number(draft.westExtraKg),
        eastFirstKg: Number(draft.eastFirstKg),
        eastExtraKg: Number(draft.eastExtraKg),
        freeShippingMin: draft.freeShippingMin.trim() === "" ? null : Number(draft.freeShippingMin),
        packagingGrams: Number(draft.packagingGrams),
        jerseyGrams: Number(draft.jerseyGrams),
        pantsGrams: Number(draft.pantsGrams),
        socksGrams: Number(draft.socksGrams),
        accessoryGrams: Number(draft.accessoryGrams),
        customJerseyGrams: Number(draft.customJerseyGrams),
      });
      setSaved(rates);
      setDraft(toDraft(rates));
      setSuccess("Delivery rates saved. New orders use them straight away.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save delivery rates");
    } finally {
      setSaving(false);
    }
  }

  const moneyInput = (key: keyof Draft, label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`rate-${key}`} className="text-xs">
        {label}
      </Label>
      <div className="flex items-center rounded-lg border focus-within:ring-2 focus-within:ring-ring/50">
        <span className="pl-2.5 text-sm text-muted-foreground">RM</span>
        <Input
          id={`rate-${key}`}
          inputMode="decimal"
          required={key !== "freeShippingMin"}
          value={draft?.[key] ?? ""}
          onChange={(event) => /^\d*\.?\d{0,2}$/.test(event.target.value) && set(key, event.target.value)}
          className="border-0 shadow-none focus-visible:ring-0"
          disabled={saving}
        />
      </div>
    </div>
  );

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Truck className="size-5" />
          Delivery rates
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Enter your courier&apos;s rate card. The charge is the first-kilogram price plus the extra-kilogram price for every further
          kilogram (rounded up), by zone. Existing orders keep the charge they were placed with.
        </p>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p role="status" className="py-6 text-center text-sm">
            <Loader2 className="mr-2 inline size-4 animate-spin" />
            Loading delivery rates...
          </p>
        ) : !draft ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <form onSubmit={save} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              {ZONES.map((zone) => (
                <fieldset key={zone.title} className="space-y-3 rounded-xl border p-4">
                  <legend className="px-1 text-sm font-semibold">{zone.title}</legend>
                  <div className="grid grid-cols-2 gap-3">
                    {moneyInput(zone.first, "First 1 kg")}
                    {moneyInput(zone.extra, "Each extra kg")}
                  </div>
                </fieldset>
              ))}
            </div>

            <fieldset className="space-y-3 rounded-xl border p-4">
              <legend className="px-1 text-sm font-semibold">Weights (grams)</legend>
              <p className="text-xs text-muted-foreground">Weigh one of each item packed for delivery. Parcel weight = items + packaging.</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {WEIGHTS.map((weight) => (
                  <div key={weight.key} className="space-y-1.5">
                    <Label htmlFor={`rate-${weight.key}`} className="text-xs">
                      {weight.label}
                    </Label>
                    <div className="flex items-center rounded-lg border focus-within:ring-2 focus-within:ring-ring/50">
                      <Input
                        id={`rate-${weight.key}`}
                        inputMode="numeric"
                        required
                        value={draft[weight.key]}
                        onChange={(event) => /^\d{0,5}$/.test(event.target.value) && set(weight.key, event.target.value)}
                        className="border-0 shadow-none focus-visible:ring-0"
                        disabled={saving}
                      />
                      <span className="pr-2.5 text-sm text-muted-foreground">g</span>
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-3 rounded-xl border p-4">
              <legend className="px-1 text-sm font-semibold">Free delivery (optional)</legend>
              <div className="max-w-xs">{moneyInput("freeShippingMin", "Free when the items total reaches")}</div>
              <p className="text-xs text-muted-foreground">Leave empty to always charge delivery.</p>
            </fieldset>

            {error && <p className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
            {success && <p className="rounded-lg border bg-muted p-3 text-sm">{success}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving || !dirty}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                {saving ? "Saving..." : "Save delivery rates"}
              </Button>
              <Button type="button" variant="outline" disabled={saving || !dirty} onClick={() => saved && setDraft(toDraft(saved))}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
