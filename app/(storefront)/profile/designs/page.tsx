"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Shirt, Trash2, Users } from "lucide-react";

import { AccountPanel, Feedback } from "@/components/account/account-shell";
import { DesignNameDialog } from "@/components/jersey/design-name-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  deleteDesign,
  getSavedDesigns,
  renameDesign,
  SavedDesignError,
  type SavedDesignSummary,
} from "@/lib/api/jersey-designs";
import { assetUrl } from "@/lib/custom-jersey";
import { styleLabel } from "@/lib/jersey-design";

/** Profile › My Designs: jerseys saved from the designer, to open again later. */

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });

function readToken() {
  try {
    return localStorage.getItem("customerToken");
  } catch {
    return null;
  }
}

export default function MyDesignsPage() {
  const router = useRouter();
  const [designs, setDesigns] = useState<SavedDesignSummary[] | null>(null);
  const [limit, setLimit] = useState(50);
  const [error, setError] = useState("");
  const [renaming, setRenaming] = useState<SavedDesignSummary | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  function handleError(err: unknown, fallback: string) {
    if (err instanceof SavedDesignError && err.status === 401) {
      router.replace("/login?redirect=/profile/designs");
      return;
    }
    toast.add({ title: fallback, description: err instanceof Error ? err.message : "Please try again.", type: "error" });
  }

  useEffect(() => {
    const token = readToken();
    if (!token) return;
    const controller = new AbortController();
    getSavedDesigns(token, controller.signal)
      .then((result) => {
        setDesigns(result.data);
        setLimit(result.limit);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof SavedDesignError && err.status === 401) {
          router.replace("/login?redirect=/profile/designs");
          return;
        }
        setError(err instanceof Error ? err.message : "Unable to load your designs");
      });
    return () => controller.abort();
  }, [router]);

  async function rename(name: string) {
    const token = readToken();
    if (!renaming || !token) return;
    setBusyId(renaming.id);
    try {
      const updated = await renameDesign(token, renaming.id, name);
      setDesigns((list) => list?.map((design) => (design.id === updated.id ? updated : design)) ?? null);
      setRenaming(null);
      toast.add({ title: "Design renamed", type: "success" });
    } catch (err) {
      handleError(err, "Unable to rename the design");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(design: SavedDesignSummary) {
    const token = readToken();
    if (!token || busyId !== null || !window.confirm(`Delete “${design.name}”? This can't be undone.`)) return;
    setBusyId(design.id);
    try {
      await deleteDesign(token, design.id);
      setDesigns((list) => list?.filter((item) => item.id !== design.id) ?? null);
      toast.add({ title: "Design deleted", type: "success" });
    } catch (err) {
      handleError(err, "Unable to delete the design");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AccountPanel
      title="My Designs"
      description="Jerseys you saved in the designer. Open one to keep editing or to order it."
      action={
        <Button variant="brand" nativeButton={false} render={<Link href="/jersey-designer" />}>
          <Plus className="size-4" /> New design
        </Button>
      }
    >
      {error ? (
        <Feedback error={error} success="" />
      ) : designs === null ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-72 animate-pulse rounded-2xl border bg-muted/40" />
          ))}
        </div>
      ) : designs.length === 0 ? (
        <div className="flex flex-col items-center py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand/20">
            <Shirt className="size-7 text-brand-strong" />
          </span>
          <h2 className="mt-4 font-heading text-xl font-bold uppercase">No saved designs yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            In the jersey designer, click <span className="font-medium text-foreground">Save to My Designs</span> to keep a design here
            and come back to it any time.
          </p>
          <Button className="mt-6" variant="brand" size="lg" nativeButton={false} render={<Link href="/jersey-designer" />}>
            Start designing
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            {designs.length} of {limit} designs saved
          </p>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {designs.map((design) => (
              <DesignCard
                key={design.id}
                design={design}
                busy={busyId === design.id}
                onRename={() => setRenaming(design)}
                onDelete={() => remove(design)}
              />
            ))}
          </ul>
        </>
      )}

      <DesignNameDialog
        open={renaming !== null}
        onOpenChange={(open) => !open && setRenaming(null)}
        title="Rename design"
        initialName={renaming?.name ?? ""}
        submitLabel="Rename"
        busy={busyId !== null}
        onSubmit={rename}
      />
    </AccountPanel>
  );
}

function DesignCard({
  design,
  busy,
  onRename,
  onDelete,
}: {
  design: SavedDesignSummary;
  busy: boolean;
  onRename: () => void;
  onDelete: () => void;
}) {
  const href = `/jersey-designer?design=${design.id}`;
  const preview = assetUrl(design.previewImageUrl);

  return (
    <li className="group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      {/* The preview is front and back side by side (2:1). */}
      <Link href={href} className="relative block aspect-[2/1] overflow-hidden bg-gradient-to-b from-zinc-100 to-zinc-200 dark:from-zinc-200 dark:to-zinc-300">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt={`Preview of ${design.name}`}
            className="size-full object-contain pt-6 transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <Shirt className="absolute inset-0 m-auto size-12 text-zinc-400" />
        )}
        {design.style && (
          <span className="absolute left-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-xs font-medium text-ink-foreground">
            {styleLabel(design.style)}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <Link href={href} className="block truncate font-semibold hover:underline" title={design.name}>
            {design.name}
          </Link>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="size-3.5" />
            {design.playerCount} jersey{design.playerCount === 1 ? "" : "s"}
            {!design.printNames && " · no names"} · Updated {formatDate(design.updatedAt)}
          </p>
        </div>
        <div className="mt-auto flex items-center gap-2">
          <Button variant="brand" size="sm" className="flex-1" nativeButton={false} render={<Link href={href} />}>
            Open in designer
          </Button>
          <Button variant="outline" size="icon-sm" aria-label={`Rename ${design.name}`} title="Rename" disabled={busy} onClick={onRename}>
            <Pencil className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            className="text-destructive hover:text-destructive"
            aria-label={`Delete ${design.name}`}
            title="Delete"
            disabled={busy}
            onClick={onDelete}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
          </Button>
        </div>
      </div>
    </li>
  );
}
