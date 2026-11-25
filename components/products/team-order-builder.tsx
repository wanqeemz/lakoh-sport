"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ClipboardPaste, ImagePlus, Loader2, Plus, ShoppingCart, Trash2, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { CustomJerseyUploadError, uploadCustomJerseyImage } from "@/lib/api/custom-jersey";
import { colorVariants, compareSizes, isKidsSize, sizeLabel, sizeName, type ProductSize } from "@/lib/api/products";
import { useProductColor } from "@/lib/store/product-color";
import { ColorPicker } from "@/components/products/color-picker";
import { isVideo } from "@/lib/media";
import { assetUrl } from "@/lib/custom-jersey";
import { useCartStore } from "@/lib/store/cart-store";
import { requireLogin } from "@/lib/login-gate";
import { SizeChartButton } from "@/components/shop/size-chart-dialog";
import type { ProductColor, ProductSizeChart } from "@/lib/types/product";
import { sizeCounts, teamSizeSummary, TEAM_NAME_MAX, TEAM_ORDER_MAX_PLAYERS } from "@/lib/team-order";
import type { JerseySize, TeamOrderCartItem } from "@/lib/types/cart";
import { cn } from "@/lib/utils";

type Variant = { color?: string; size: ProductSize; stock: number };
type Row = { key: string; name: string; number: string; size: ProductSize };

const NAME_PATTERN = /^[A-Za-z .'-]*$/;
const NOTES_MAX = 500;
const money = (value: number) => new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" }).format(value);
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * Team order of a shop jersey: a list of players, each with their own size,
 * name and number, plus an optional team logo and notes. Goes into the cart
 * as one line; the order splits it per size for stock.
 */
export function TeamOrderBuilder({ productId, name, image, price, variants, sizeChart, colors = [] }: { productId: number; name: string; image: string | null; price: number; variants: Variant[]; sizeChart?: ProductSizeChart | null; colors?: ProductColor[] }) {
  const router = useRouter();
  const search = useSearchParams();
  const editId = search.get("team");
  const items = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const replaceTeamOrder = useCartStore((state) => state.replaceTeamOrder);
  const editing = useMemo(
    () => items.find((item): item is TeamOrderCartItem => item.type === "TEAM_ORDER" && item.cartItemId === editId && item.productId === productId) ?? null,
    [items, editId, productId]
  );

  // One colour for the whole team (the same one picked above the sizes).
  const [color, setColor] = useProductColor(productId, colors, variants);
  const stockOfColor = (colorName: string) => colorVariants(variants, colorName).reduce((sum, variant) => sum + variant.stock, 0);
  const sizes = useMemo(
    () => colorVariants(variants, color).sort((a, b) => compareSizes(a.size, b.size)),
    [variants, color]
  );
  const firstSize = (sizes.find((variant) => variant.size === "M" && variant.stock > 0) ?? sizes.find((variant) => variant.stock > 0) ?? sizes[0])?.size ?? "M";
  const blankRow = (): Row => ({ key: newKey(), name: "", number: "", size: firstSize });

  const [open, setOpen] = useState(Boolean(editId));
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 5 }, blankRow));
  const [logo, setLogo] = useState<TeamOrderCartItem["logo"]>(null);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [tried, setTried] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadedEdit = useRef<string | null>(null);

  // Editing a team order from the cart: load its players once.
  useEffect(() => {
    if (!editing || loadedEdit.current === editing.cartItemId) return;
    loadedEdit.current = editing.cartItemId;
    setRows(editing.players.map((player) => ({ key: newKey(), name: player.name, number: player.number, size: player.size as ProductSize })));
    setLogo(editing.logo ?? null);
    setNotes(editing.notes ?? "");
    if (editing.color && colors.some((item) => item.name === editing.color)) setColor(editing.color);
    setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // Another colour: empty rows move to a size that colour has in stock.
  function chooseColor(next: string) {
    setColor(next);
    const list = colorVariants(variants, next).filter((variant) => variant.stock > 0).sort((a, b) => compareSizes(a.size, b.size));
    const start = (list.find((variant) => variant.size === "M") ?? list[0])?.size;
    if (!start) return;
    setRows((current) => current.map((row) => (!row.name.trim() && !row.number.trim() && !list.some((variant) => variant.size === row.size) ? { ...row, size: start } : row)));
  }

  // Only rows with something typed (or every row, when they are all empty) count.
  const filled = rows.filter((row) => row.name.trim() || row.number.trim());
  const players = filled.length ? filled : [];
  const counts = sizeCounts(players);
  const stockOf = (size: string) => sizes.find((variant) => variant.size === size)?.stock ?? 0;
  const shortSizes = [...counts].filter(([size, count]) => count > stockOf(size));
  const badName = (row: Row) => !NAME_PATTERN.test(row.name) || row.name.trim().length > TEAM_NAME_MAX;
  const badNumber = (row: Row) => !/^\d{0,2}$/.test(row.number);
  const invalid = players.some((row) => badName(row) || badNumber(row));
  const duplicateNumbers = new Set(
    players.map((row) => row.number).filter((number, index, all) => number && all.indexOf(number) !== index)
  );

  const update = (key: string, patch: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const addRows = (count: number) =>
    setRows((current) => [...current, ...Array.from({ length: Math.min(count, TEAM_ORDER_MAX_PLAYERS - current.length) }, blankRow)]);

  function applyPaste() {
    const parsed: Row[] = [];
    for (const line of pasteText.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const cells = line.split(/[,;\t]/).map((cell) => cell.trim());
      if (/^(name|nama)$/i.test(cells[0] ?? "")) continue; // header row
      const sizeText = (cells[2] ?? "").toUpperCase().replace(/\s/g, "");
      const offered = sizes.map((variant) => variant.size);
      const size = offered.includes(sizeText) ? sizeText : sizeText === "2XL" && offered.includes("XXL") ? "XXL" : sizeText === "XXL" && offered.includes("2XL") ? "2XL" : firstSize;
      parsed.push({ key: newKey(), name: (cells[0] ?? "").slice(0, TEAM_NAME_MAX), number: (cells[1] ?? "").replace(/\D/g, "").slice(0, 2), size });
    }
    if (!parsed.length) {
      toast.add({ title: "No players found", description: "One player per line: NAME, NUMBER, SIZE", type: "error" });
      return;
    }
    setRows((current) => [...current.filter((row) => row.name.trim() || row.number.trim()), ...parsed].slice(0, TEAM_ORDER_MAX_PLAYERS));
    setPasteText("");
    setPasteOpen(false);
    toast.add({ title: `${parsed.length} player${parsed.length === 1 ? "" : "s"} added`, type: "success" });
  }

  async function uploadLogo(file: File) {
    if (!requireLogin("upload your team logo", `/products/${productId}#team-order`)) return;
    const token = localStorage.getItem("customerToken");
    if (!token) return;
    setUploading(true);
    try {
      const upload = await uploadCustomJerseyImage(token, file, "ARTWORK", file.name);
      setLogo({ uploadId: upload.id, url: upload.fileUrl, name: upload.originalName });
    } catch (error) {
      toast.add({ title: "Upload failed", description: error instanceof CustomJerseyUploadError ? error.message : "Please try again.", type: "error" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function save() {
    if (!requireLogin("add a team order to your cart", `/products/${productId}#team-order`)) return;
    setTried(true);
    if (!players.length) {
      toast.add({ title: "Add at least one player", description: "Type a name or a number for each jersey.", type: "error" });
      return;
    }
    if (invalid) {
      toast.add({ title: "Check the player list", description: "Names: letters only, up to 15. Numbers: up to 2 digits.", type: "error" });
      return;
    }
    if (shortSizes.length) {
      toast.add({ title: "Not enough stock", description: `${color ? `${color}: ` : ""}${shortSizes.map(([size]) => `${sizeName(size)}: ${stockOf(size)} left`).join(", ")}`, type: "error" });
      return;
    }
    const colorImage = colors.find((item) => item.name === color)?.images.find((url) => !isVideo(url));
    const line: TeamOrderCartItem = {
      type: "TEAM_ORDER",
      cartItemId: editing?.cartItemId ?? newKey(),
      productId,
      name,
      image: colorImage ?? image,
      price,
      ...(color ? { color } : {}),
      players: players.map((row) => ({ name: row.name.trim(), number: row.number, size: row.size as JerseySize })),
      logo,
      notes: notes.trim() || undefined,
    };
    if (editing) {
      replaceTeamOrder(editing.cartItemId, line);
      toast.add({ title: "Team order updated", type: "success" });
      router.push("/cart");
      return;
    }
    addItem(line);
    toast.add({ title: "Team order added to cart", description: `${name}${color ? ` · ${color}` : ""} · ${players.length} jerseys`, type: "success" });
    setRows(Array.from({ length: 5 }, blankRow));
    setLogo(null);
    setNotes("");
    setTried(false);
  }

  if (!variants.some((variant) => variant.stock > 0)) return null;

  return (
    <section id="team-order" className="mt-14 scroll-mt-24 overflow-hidden rounded-3xl border bg-card shadow-sm">
      <div className="bg-stadium flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground">
            <Users className="size-6" />
          </span>
          <div>
            <h2 className="font-heading text-2xl font-bold uppercase sm:text-3xl">{editing ? "Edit team order" : "Team order"}</h2>
            <p className="mt-1 max-w-xl text-sm text-ink-muted">
              Ordering for a team? List every player with their own size, name and number. Add your team logo and any notes, all in one go.
            </p>
          </div>
        </div>
        {!open && (
          <Button variant="brand" size="lg" className="h-11" onClick={() => setOpen(true)}>
            <Users className="size-4" /> Start a team order
          </Button>
        )}
      </div>

      {open && (
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Players */}
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold uppercase tracking-wider">
                Players <span className="font-normal normal-case tracking-normal text-muted-foreground">({players.length} jersey{players.length === 1 ? "" : "s"})</span>
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <SizeChartButton category="JERSEY" productChart={sizeChart} sizes={sizes.map((variant) => variant.size)} />
                <Button type="button" variant="outline" size="sm" onClick={() => setPasteOpen((value) => !value)}>
                  <ClipboardPaste className="size-4" /> Paste a list
                </Button>
              </div>
            </div>

            {pasteOpen && (
              <div className="mb-3 space-y-2 rounded-xl border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">
                  One player per line: <span className="font-medium text-foreground">NAME, NUMBER, SIZE</span> (from Excel or Google Sheets works too).
                </p>
                <textarea
                  rows={4}
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  placeholder={"AIMAN, 10, M\nHAKIM, 7, L"}
                  className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
                />
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={applyPaste}>Add players</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setPasteOpen(false)}>Cancel</Button>
                </div>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border">
              <div className="grid grid-cols-[1.25rem_minmax(0,1fr)_3rem_4.5rem_2rem] gap-1.5 px-2 sm:grid-cols-[2rem_minmax(0,1fr)_4.5rem_5.5rem_2.25rem] sm:gap-2 sm:px-3 border-b bg-muted/50 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <span>#</span>
                <span>Name</span>
                <span>No.</span>
                <span>Size</span>
                <span />
              </div>
              <ul className="max-h-[26rem] divide-y overflow-y-auto">
                {rows.map((row, index) => {
                  const counted = Boolean(row.name.trim() || row.number.trim());
                  return (
                    <li key={row.key} className="grid grid-cols-[1.25rem_minmax(0,1fr)_3rem_4.5rem_2rem] gap-1.5 px-2 sm:grid-cols-[2rem_minmax(0,1fr)_4.5rem_5.5rem_2.25rem] sm:gap-2 sm:px-3 items-center py-1.5">
                      <span className="text-xs text-muted-foreground">{index + 1}</span>
                      <input
                        aria-label={`Player ${index + 1} name`}
                        value={row.name}
                        maxLength={TEAM_NAME_MAX}
                        onChange={(event) => update(row.key, { name: event.target.value.toUpperCase() })}
                        placeholder="NAME"
                        className={cn("h-9 min-w-0 rounded-md border bg-background px-2 text-sm uppercase sm:px-2.5", counted && badName(row) && "border-destructive")}
                      />
                      <input
                        aria-label={`Player ${index + 1} number`}
                        value={row.number}
                        inputMode="numeric"
                        maxLength={2}
                        onChange={(event) => update(row.key, { number: event.target.value.replace(/\D/g, "").slice(0, 2) })}
                        placeholder="No."
                        className={cn(
                          "h-9 min-w-0 rounded-md border bg-background px-1 text-center text-sm sm:px-2.5",
                          duplicateNumbers.has(row.number) && "border-amber-500"
                        )}
                      />
                      <select
                        aria-label={`Player ${index + 1} size`}
                        value={row.size}
                        onChange={(event) => update(row.key, { size: event.target.value as ProductSize })}
                        className="h-9 min-w-0 rounded-md border bg-background px-1 text-sm sm:px-1.5"
                      >
                        {[
                          { label: "Adult", list: sizes.filter((variant) => !isKidsSize(variant.size)) },
                          { label: "Kids", list: sizes.filter((variant) => isKidsSize(variant.size)) },
                        ]
                          .filter((group) => group.list.length)
                          .map((group, _index, groups) => {
                            const options = group.list.map((variant) => (
                              <option key={variant.size} value={variant.size} disabled={variant.stock <= 0}>
                                {sizeLabel(variant.size)}{variant.stock <= 0 ? " (sold out)" : ""}
                              </option>
                            ));
                            return groups.length > 1 ? <optgroup key={group.label} label={group.label}>{options}</optgroup> : options;
                          })}
                      </select>
                      <button
                        type="button"
                        aria-label={`Remove player ${index + 1}`}
                        disabled={rows.length <= 1}
                        onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}
                        className="flex size-8 items-center justify-center rounded-md text-muted-foreground sm:size-9 hover:bg-muted hover:text-destructive disabled:opacity-30"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={rows.length >= TEAM_ORDER_MAX_PLAYERS} onClick={() => addRows(1)}>
                <Plus className="size-4" /> Add player
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={rows.length >= TEAM_ORDER_MAX_PLAYERS} onClick={() => addRows(5)}>
                + 5 rows
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Fill in a name, a number or both for each jersey. Empty rows are skipped. Names: letters only, up to {TEAM_NAME_MAX}.
            </p>
            {duplicateNumbers.size > 0 && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <AlertTriangle className="size-3.5" /> Number{duplicateNumbers.size === 1 ? "" : "s"} used twice: {[...duplicateNumbers].join(", ")}
              </p>
            )}
            {tried && invalid && <p className="mt-1 text-xs text-destructive">Fix the names marked in red (letters, spaces, . &apos; - only).</p>}
          </div>

          {/* Colour, logo, notes, summary */}
          <div className="space-y-5">
            <ColorPicker colors={colors} selected={color} onSelect={chooseColor} stockOf={stockOfColor} />
            <div>
              <p className="mb-2 text-sm font-semibold uppercase tracking-wider">Team logo <span className="font-normal normal-case tracking-normal text-muted-foreground">(optional)</span></p>
              {logo ? (
                <div className="flex items-center gap-3 rounded-xl border p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetUrl(logo.url) ?? ""} alt="Team logo" className="size-14 shrink-0 rounded-lg border bg-white object-contain p-1" />
                  <p className="min-w-0 flex-1 truncate text-sm">{logo.name}</p>
                  <button type="button" aria-label="Remove logo" onClick={() => setLogo(null)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive">
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-sm font-medium text-muted-foreground transition-colors hover:border-brand-strong hover:text-foreground disabled:opacity-60"
                >
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                  {uploading ? "Uploading…" : "Upload logo (PNG or JPG, max 5 MB)"}
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadLogo(file);
                }}
              />
            </div>

            <div>
              <label htmlFor="team-notes" className="mb-2 block text-sm font-semibold uppercase tracking-wider">
                Notes <span className="font-normal normal-case tracking-normal text-muted-foreground">(optional)</span>
              </label>
              <textarea
                id="team-notes"
                rows={3}
                maxLength={NOTES_MAX}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="e.g. Logo on the left chest. Needed by 15 Dec."
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
              <p className="text-right text-[11px] text-muted-foreground">{notes.length}/{NOTES_MAX}</p>
            </div>

            <div className="rounded-2xl border bg-muted/30 p-4">
              <p className="text-sm text-muted-foreground">{color && players.length ? `${color} · ` : ""}{players.length ? teamSizeSummary(players) : "No players yet"}</p>
              {shortSizes.length > 0 && (
                <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-destructive">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  Not enough stock: {shortSizes.map(([size, count]) => `${sizeName(size)} needs ${count}, ${stockOf(size)} left`).join("; ")}
                </p>
              )}
              <p className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-sm">
                  {players.length} × {money(price)}
                </span>
                <span className="font-heading text-3xl font-bold">{money(players.length * price)}</span>
              </p>
              <Button type="button" variant="brand" size="lg" className="mt-3 h-11 w-full" disabled={uploading} onClick={save}>
                <ShoppingCart className="size-4" /> {editing ? "Update team order" : "Add team order to cart"}
              </Button>
              {editing && (
                <Link href="/cart" className="mt-2 block text-center text-xs text-muted-foreground hover:underline">
                  Back to cart without changes
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
