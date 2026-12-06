"use client";
// MEDAN FAIL LOGO/PENAJA untuk pesanan pasukan (setiap tempat pada jersi).

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";

import { toast } from "@/components/ui/toast";
import { CustomJerseyUploadError, uploadCustomJerseyImage } from "@/lib/api/custom-jersey";
import { assetUrl } from "@/lib/custom-jersey";
import { requireLogin } from "@/lib/login-gate";
import {
  TEAM_ARTWORK_INFO,
  TEAM_ARTWORK_NOTE_MAX,
  TEAM_ARTWORK_OTHER_MAX,
  TEAM_ARTWORK_PLACEMENTS,
  type TeamArtworkItem,
  type TeamArtworkPlacement,
} from "@/lib/team-order";

/**
 * Team order artwork, every place optional: team logo, sponsors (front / back),
 * left and right sleeves, and up to three "other" files with a note saying where.
 * Files upload straight away (PNG or JPG) and go to production with the order.
 */
export function TeamArtworkField({ value, onChange, loginReturn }: { value: TeamArtworkItem[]; onChange: (value: TeamArtworkItem[]) => void; loginReturn: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<{ placement: TeamArtworkPlacement; index: number } | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  // Rows: one per place, "Other" as many as were added (+ an empty one to add).
  const others = value.filter((art) => art.placement === "OTHER");
  const rows: { placement: TeamArtworkPlacement; index: number; art: TeamArtworkItem | undefined }[] = [
    ...TEAM_ARTWORK_PLACEMENTS.filter((placement) => placement !== "OTHER").map((placement) => ({ placement, index: 0, art: value.find((art) => art.placement === placement) })),
    ...others.map((art, index) => ({ placement: "OTHER" as const, index, art })),
  ];
  const canAddOther = others.length < TEAM_ARTWORK_OTHER_MAX;

  function pick(placement: TeamArtworkPlacement, index: number) {
    if (!requireLogin("upload your team artwork", loginReturn)) return;
    setTarget({ placement, index });
    fileRef.current?.click();
  }

  // Muat naik fail logo.
  async function upload(file: File) {
    const token = localStorage.getItem("customerToken");
    if (!token || !target) return;
    const key = `${target.placement}-${target.index}`;
    setUploading(key);
    try {
      const uploaded = await uploadCustomJerseyImage(token, file, "ARTWORK", file.name);
      const art: TeamArtworkItem = { placement: target.placement, uploadId: uploaded.id, url: uploaded.fileUrl, name: uploaded.originalName, note: null };
      if (target.placement === "OTHER") {
        const list = [...others];
        list[target.index] = { ...art, note: list[target.index]?.note ?? null };
        onChange([...value.filter((item) => item.placement !== "OTHER"), ...list]);
      } else {
        const note = value.find((item) => item.placement === target.placement)?.note ?? null;
        onChange([...value.filter((item) => item.placement !== target.placement), { ...art, note }]);
      }
    } catch (error) {
      toast.add({ title: "Upload failed", description: error instanceof CustomJerseyUploadError ? error.message : "Please try again.", type: "error" });
    } finally {
      setUploading(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function remove(placement: TeamArtworkPlacement, index: number) {
    if (placement === "OTHER") onChange([...value.filter((item) => item.placement !== "OTHER"), ...others.filter((_, at) => at !== index)]);
    else onChange(value.filter((item) => item.placement !== placement));
  }

  function setNote(placement: TeamArtworkPlacement, index: number, note: string) {
    if (placement === "OTHER") onChange([...value.filter((item) => item.placement !== "OTHER"), ...others.map((item, at) => (at === index ? { ...item, note } : item))]);
    else onChange(value.map((item) => (item.placement === placement ? { ...item, note } : item)));
  }

  return (
    <div>
      <p className="mb-1 text-sm font-semibold uppercase tracking-wider">
        Artwork <span className="font-normal normal-case tracking-normal text-muted-foreground">(all optional)</span>
      </p>
      <p className="mb-2 text-xs text-muted-foreground">Logo, sponsors and sleeve badges are printed on every jersey. PNG or JPG, max 5 MB each.</p>
      <ul className="divide-y rounded-xl border">
        {rows.map(({ placement, index, art }) => {
          const info = TEAM_ARTWORK_INFO[placement];
          const key = `${placement}-${index}`;
          return (
            <li key={key} className="space-y-2 p-2.5">
              <div className="flex items-center gap-2.5">
                {art ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(art.url) ?? ""} alt={info.label} className="size-11 shrink-0 rounded-lg border bg-white object-contain p-0.5" />
                ) : (
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                    <ImagePlus className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {info.label}
                    {placement === "OTHER" && others.length > 1 ? ` ${index + 1}` : ""}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{art ? art.name : info.hint}</p>
                </div>
                <button
                  type="button"
                  disabled={uploading !== null}
                  onClick={() => pick(placement, index)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border px-2.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  {uploading === key ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                  {art ? "Change" : "Upload"}
                </button>
                {art && (
                  <button type="button" aria-label={`Remove ${info.label}`} onClick={() => remove(placement, index)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive">
                    <X className="size-4" />
                  </button>
                )}
              </div>
              {art && (
                <input
                  value={art.note ?? ""}
                  maxLength={TEAM_ARTWORK_NOTE_MAX}
                  onChange={(event) => setNote(placement, index, event.target.value)}
                  placeholder={placement === "OTHER" ? "Where should it go? e.g. back of the collar" : "Note (optional), e.g. size or colour"}
                  aria-label={`${info.label} note`}
                  className="h-8 w-full rounded-md border bg-background px-2.5 text-xs"
                />
              )}
            </li>
          );
        })}
        {canAddOther && (
          <li className="p-2.5">
            <button
              type="button"
              disabled={uploading !== null}
              onClick={() => pick("OTHER", others.length)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline disabled:opacity-50"
            >
              {uploading === `OTHER-${others.length}` ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              Add other artwork
            </button>
          </li>
        )}
      </ul>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
