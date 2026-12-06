"use client";
// KAD SAIZ: tambah atau buang saiz tambahan (dewasa / kanak-kanak).

import { useState } from "react";
import { Loader2, Lock, Plus, Ruler, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { addSize, removeSize, useSizeList, type SizeOption } from "@/lib/api/sizes";

/**
 * Office › Settings: the sizes products can come in. Built-in adult (XS–XXL)
 * and kids (4Y–14Y) sizes are fixed; the office adds more (3XL, 4XL, 16Y …)
 * and can remove an added size once no product uses it.
 */
export function SizesCard() {
  const [sizes, setSizes] = useSizeList();
  const [adult, setAdult] = useState("");
  const [age, setAge] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(key: string, action: () => Promise<{ sizes: SizeOption[]; message: string }>, after?: () => void) {
    setBusy(key);
    setMessage(null);
    try {
      const result = await action();
      setSizes(result.sizes);
      setMessage({ ok: true, text: result.message });
      after?.();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to update the sizes" });
    } finally {
      setBusy("");
    }
  }

  function addAdult() {
    const code = adult.trim().toUpperCase().replace(/\s+/g, "");
    if (!code) return;
    if (/^\d{1,2}Y$/.test(code)) return setMessage({ ok: false, text: "Add ages under Kids." });
    void run("add-adult", () => addSize(code), () => setAdult(""));
  }
  function addKids() {
    const years = age.trim().replace(/y$/i, "");
    if (!/^\d{1,2}$/.test(years) || Number(years) < 1) return setMessage({ ok: false, text: "Kids sizes are ages from 1 to 99, e.g. 16." });
    void run("add-kids", () => addSize(`${Number(years)}Y`), () => setAge(""));
  }

  const chip = (size: SizeOption) => (
    <li key={size.code} className="inline-flex items-center gap-1 rounded-full border bg-background py-1 pl-3 pr-1.5 text-sm font-semibold">
      {size.code}
      {size.builtIn ? (
        <Lock className="ml-0.5 size-3 text-muted-foreground" aria-label="Built-in" />
      ) : (
        <button
          type="button"
          onClick={() => window.confirm(`Remove size ${size.code}?`) && void run(`remove-${size.code}`, () => removeSize(size.code))}
          disabled={!!busy}
          aria-label={`Remove size ${size.code}`}
          className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-red-600 hover:text-white disabled:opacity-50"
        >
          {busy === `remove-${size.code}` ? <Loader2 className="size-3 animate-spin" /> : <X className="size-3" />}
        </button>
      )}
    </li>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ruler className="size-5" />
          Product sizes
        </CardTitle>
        <p className="text-sm text-muted-foreground">Sizes you can tick on any product. Add new ones (e.g. 3XL, 4XL or a kids age); built-in sizes stay. A size can be removed once no product uses it.</p>
      </CardHeader>
      <CardContent className="space-y-5">
        {!sizes ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading...
          </p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Adult</p>
              <ul className="flex flex-wrap gap-2">{sizes.filter((size) => !size.kids).map(chip)}</ul>
              <div className="mt-3 flex gap-2">
                <input
                  value={adult}
                  onChange={(event) => setAdult(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), addAdult())}
                  maxLength={5}
                  aria-label="New adult size"
                  placeholder="e.g. 3XL"
                  className="h-9 w-32 rounded-md border bg-background px-3 text-sm uppercase placeholder:normal-case"
                />
                <Button type="button" variant="outline" size="sm" className="h-9" disabled={!adult.trim() || !!busy} onClick={addAdult}>
                  {busy === "add-adult" ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Plus className="mr-1 size-4" />}
                  Add adult size
                </Button>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Kids (age)</p>
              <ul className="flex flex-wrap gap-2">{sizes.filter((size) => size.kids).map(chip)}</ul>
              <div className="mt-3 flex gap-2">
                <input
                  value={age}
                  onChange={(event) => setAge(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), addKids())}
                  maxLength={3}
                  inputMode="numeric"
                  aria-label="New kids size (age in years)"
                  placeholder="Age, e.g. 16"
                  className="h-9 w-32 rounded-md border bg-background px-3 text-sm"
                />
                <Button type="button" variant="outline" size="sm" className="h-9" disabled={!age.trim() || !!busy} onClick={addKids}>
                  {busy === "add-kids" ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Plus className="mr-1 size-4" />}
                  Add kids size
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              <Lock className="mr-1 inline size-3" />
              Built-in. Free size (one size fits all) is always available.
            </p>
          </>
        )}
        {message && (
          <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-brand-strong" : "text-sm text-destructive"}>
            {message.text}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
