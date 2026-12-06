"use client";
// DIALOG PAUTAN KONGSI: salin pautan untuk rakan sepasukan, atau hentikan perkongsian.

import { useEffect, useState } from "react";
import { Check, Copy, Link2, Link2Off, Loader2, MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { createShareLink, removeShareLink, shareLinkUrl, type SavedDesignSummary } from "@/lib/api/jersey-designs";

/**
 * Share a saved design with teammates before ordering: a link to a view-only
 * page (preview, style, fabric, sizes; no player names). The link can be turned
 * off at any time.
 */
export function ShareLinkDialog({
  design,
  token,
  onOpenChange,
  onChange,
}: {
  design: SavedDesignSummary | null;
  token: string | null;
  onOpenChange: (open: boolean) => void;
  onChange: (design: SavedDesignSummary) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // The design whose link couldn't be made (shows the error instead of "Making the link…").
  const [failedId, setFailedId] = useState<number | null>(null);
  const shareToken = design?.shareToken ?? null;
  const url = shareToken ? shareLinkUrl(shareToken) : "";

  // Opening the dialog makes the link if there isn't one yet.
  useEffect(() => {
    if (!design || design.shareToken || !token) return;
    let cancelled = false;
    createShareLink(token, design.id)
      .then((updated) => !cancelled && onChange(updated))
      .catch((error) => {
        if (!cancelled) setFailedId(design.id);
        toast.add({ title: "Unable to make the link", description: error instanceof Error ? error.message : undefined, type: "error" });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design?.id]);

  // Salin pautan ke papan klip.
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.add({ title: "Copy the link from the box", type: "error" });
    }
  }

  // Hentikan perkongsian pautan.
  async function stop() {
    if (!design || !token) return;
    setBusy(true);
    try {
      const updated = await removeShareLink(token, design.id);
      onChange(updated);
      toast.add({ title: "Link turned off", description: "Anyone with the old link can't open the design any more.", type: "success" });
      onOpenChange(false);
    } catch (error) {
      toast.add({ title: "Unable to turn the link off", description: error instanceof Error ? error.message : undefined, type: "error" });
    } finally {
      setBusy(false);
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Check our jersey design “${design?.name ?? ""}”: ${url}`)}`;

  return (
    <Dialog open={design !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Link2 className="size-5" /> Share with your team</DialogTitle>
          <DialogDescription>
            Anyone with this link can see “{design?.name}” (the preview, style, fabric and sizes). Player names stay private, and they can&apos;t change it.
          </DialogDescription>
        </DialogHeader>
        {!url && design && failedId === design.id ? (
          <p className="py-3 text-sm text-destructive">The link couldn&apos;t be made. Close this and try again.</p>
        ) : !url ? (
          <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Making the link…</p>
        ) : url ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input readOnly value={url} aria-label="Share link" onFocus={(event) => event.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-lg border bg-muted/40 px-3 text-sm" />
              <Button onClick={() => void copy()} className="h-10">
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" nativeButton={false} render={<a href={whatsapp} target="_blank" rel="noopener noreferrer" />}>
                <MessageCircle className="size-4" /> Send on WhatsApp
              </Button>
              <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => void stop()}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2Off className="size-4" />} Turn link off
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
