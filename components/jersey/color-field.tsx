"use client";
// MEDAN WARNA dalam designer: pilihan warna siap dan kod hex.

import { useState } from "react";

import { JERSEY_BASE_COLORS } from "@/lib/custom-jersey";

type ColorFieldProps = {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
  /** Extra swatches shown before the standard jersey colours. */
  swatches?: readonly { name: string; value: string }[];
  compact?: boolean;
};

/** Swatches + colour picker + hex box. Calls onChange with "#RRGGBB". */
export function ColorField({ value, onChange, label, swatches = JERSEY_BASE_COLORS, compact = false }: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const hex = value.toUpperCase();

  function apply(next: string) {
    setDraft(null);
    onChange(next.toUpperCase());
  }

  function typeHex(raw: string) {
    const clean = raw.replace(/[^0-9a-fA-F]/g, "").slice(0, 6).toUpperCase();
    setDraft(clean);
    if (clean.length === 6) onChange(`#${clean}`);
    else if (clean.length === 3) onChange(`#${clean.split("").map((c) => c + c).join("")}`);
  }

  return (
    <div className="space-y-2">
      {label && <p className="text-xs font-medium text-muted-foreground">{label}</p>}
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((color) => (
          <button
            key={color.value}
            type="button"
            title={color.name}
            aria-label={color.name}
            aria-pressed={hex === color.value.toUpperCase()}
            onClick={() => apply(color.value)}
            className={`rounded-full border ${compact ? "h-6 w-6" : "h-7 w-7"} ${
              hex === color.value.toUpperCase() ? "ring-2 ring-primary ring-offset-1" : ""
            }`}
            style={{ backgroundColor: color.value }}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label ? `${label}: pick a colour` : "Pick a colour"}
          value={hex.toLowerCase()}
          onChange={(event) => apply(event.target.value)}
          className="h-8 w-10 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
        />
        <div className="flex h-8 min-w-0 flex-1 items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring">
          <span className="pl-2 text-sm text-muted-foreground">#</span>
          <input
            aria-label={label ? `${label}: hex code` : "Hex colour code"}
            autoComplete="off"
            spellCheck={false}
            maxLength={7}
            value={draft ?? hex.slice(1)}
            onChange={(event) => typeHex(event.target.value)}
            onBlur={() => setDraft(null)}
            placeholder="C2185B"
            className="h-full min-w-0 flex-1 bg-transparent px-1 font-mono text-sm uppercase outline-none"
          />
        </div>
      </div>
    </div>
  );
}
