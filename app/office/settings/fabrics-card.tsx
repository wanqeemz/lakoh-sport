"use client";
// KAD JENIS KAIN jersi custom: tambah, edit dan padam kain.

import { useEffect, useState } from "react";
import { EyeOff, Loader2, Pencil, Plus, Shirt, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAdminFabric, getAdminFabrics, saveAdminFabric, surchargeLabel, type JerseyFabric } from "@/lib/api/fabrics";

type Draft = { code: string; name: string; description: string; surcharge: string; isActive: boolean; sortOrder: string };

const EMPTY: Draft = { code: "", name: "", description: "", surcharge: "0.00", isActive: true, sortOrder: "" };

const toDraft = (fabric: JerseyFabric): Draft => ({
  code: fabric.code,
  name: fabric.name,
  description: fabric.description,
  surcharge: fabric.surcharge.toFixed(2),
  isActive: fabric.isActive,
  sortOrder: String(fabric.sortOrder),
});

/** Office > Settings: fabrics customers can pick for a custom jersey, with their extra charge. */
export function FabricsCard() {
  const [fabrics, setFabrics] = useState<JerseyFabric[] | null>(null);
  const [loadError, setLoadError] = useState("");
  // null = list view; "new" = adding; a number = editing that fabric.
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    getAdminFabrics()
      .then(setFabrics)
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Unable to load fabrics"));
  }, []);

  function open(target: JerseyFabric | "new") {
    setError("");
    setSuccess("");
    if (target === "new") {
      const next = fabrics?.length ? Math.max(...fabrics.map((fabric) => fabric.sortOrder)) + 1 : 1;
      setDraft({ ...EMPTY, sortOrder: String(next) });
      setEditing("new");
    } else {
      setDraft(toDraft(target));
      setEditing(target.id);
    }
  }

  // Simpan kain.
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || editing === null) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveAdminFabric(
        {
          code: draft.code.trim().toUpperCase(),
          name: draft.name.trim(),
          description: draft.description.trim(),
          surcharge: Number(draft.surcharge || 0),
          isActive: draft.isActive,
          sortOrder: Number(draft.sortOrder || 0),
        },
        editing === "new" ? undefined : editing
      );
      setFabrics((list) =>
        [...(list ?? []).filter((fabric) => fabric.id !== saved.id), saved].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      );
      setEditing(null);
      setSuccess(`${saved.name} saved. Customers see it in the designer straight away.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the fabric");
    } finally {
      setSaving(false);
    }
  }

  // Padam kain.
  async function remove(fabric: JerseyFabric) {
    if (!window.confirm(`Delete ${fabric.name}? Orders that already use it keep their fabric. To only stop offering it, untick "Offered" instead.`)) return;
    setError("");
    setSuccess("");
    try {
      await deleteAdminFabric(fabric.id);
      setFabrics((list) => list?.filter((item) => item.id !== fabric.id) ?? list);
      setSuccess(`${fabric.name} deleted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete the fabric");
    }
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shirt className="size-5" />
              Jersey fabrics
            </CardTitle>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Fabrics customers choose in the jersey designer. The extra charge is added to the bulk price of every jersey in that
              fabric. Orders keep the fabric and charge they were placed with.
            </p>
          </div>
          {fabrics && editing === null && (
            <Button type="button" size="sm" onClick={() => open("new")}>
              <Plus className="size-4" /> Add fabric
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadError ? (
          <p className="text-sm text-destructive">{loadError}</p>
        ) : !fabrics ? (
          <p role="status" className="py-6 text-center text-sm">
            <Loader2 className="mr-2 inline size-4 animate-spin" />
            Loading fabrics...
          </p>
        ) : editing !== null ? (
          <form onSubmit={save} className="space-y-4 rounded-xl border p-4">
            <p className="text-sm font-semibold">{editing === "new" ? "New fabric" : `Edit ${draft.name || "fabric"}`}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fabric-name" className="text-xs">
                  Name
                </Label>
                <Input id="fabric-name" required maxLength={100} value={draft.name} onChange={(event) => set("name", event.target.value)} disabled={saving} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fabric-code" className="text-xs">
                  Code (letters, numbers, _)
                </Label>
                <Input
                  id="fabric-code"
                  required
                  maxLength={40}
                  value={draft.code}
                  onChange={(event) => set("code", event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))}
                  disabled={saving || editing !== "new"}
                  placeholder="e.g. DRIFIT"
                />
                {editing !== "new" && <p className="text-[11px] text-muted-foreground">The code can&apos;t change (saved designs refer to it).</p>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fabric-description" className="text-xs">
                Short description for customers
              </Label>
              <textarea
                id="fabric-description"
                required
                minLength={10}
                maxLength={500}
                rows={3}
                value={draft.description}
                onChange={(event) => set("description", event.target.value)}
                disabled={saving}
                placeholder="How it feels, and what it's best for."
                className="w-full rounded-lg border bg-background p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              <p className="text-right text-[11px] text-muted-foreground">{draft.description.length}/500</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="fabric-surcharge" className="text-xs">
                  Extra charge per jersey
                </Label>
                <div className="flex items-center rounded-lg border focus-within:ring-2 focus-within:ring-ring/50">
                  <span className="pl-2.5 text-sm text-muted-foreground">RM</span>
                  <Input
                    id="fabric-surcharge"
                    inputMode="decimal"
                    value={draft.surcharge}
                    onChange={(event) => /^\d{0,4}(\.\d{0,2})?$/.test(event.target.value) && set("surcharge", event.target.value)}
                    className="border-0 shadow-none focus-visible:ring-0"
                    disabled={saving}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fabric-order" className="text-xs">
                  Position in the list
                </Label>
                <Input
                  id="fabric-order"
                  inputMode="numeric"
                  value={draft.sortOrder}
                  onChange={(event) => /^\d{0,4}$/.test(event.target.value) && set("sortOrder", event.target.value)}
                  disabled={saving}
                />
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" checked={draft.isActive} onChange={(event) => set("isActive", event.target.checked)} disabled={saving} />
                Offered to customers
              </label>
            </div>
            {error && <p className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                {saving ? "Saving..." : "Save fabric"}
              </Button>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <>
            {success && <p className="rounded-lg border bg-muted p-3 text-sm">{success}</p>}
            {error && <p className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
            {fabrics.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                No fabrics yet. Customers won&apos;t see a fabric choice until you add one.
              </p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {fabrics.map((fabric) => (
                  <li key={fabric.id} className={`flex flex-wrap items-start gap-3 p-4 ${fabric.isActive ? "" : "bg-muted/40"}`}>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {fabric.name}
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted-foreground">{fabric.code}</span>
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium">{surchargeLabel(fabric.surcharge)}</span>
                        {!fabric.isActive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            <EyeOff className="size-3" /> Hidden
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">{fabric.description}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button type="button" size="sm" variant="outline" onClick={() => open(fabric)}>
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                      <Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete ${fabric.name}`} onClick={() => void remove(fabric)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
