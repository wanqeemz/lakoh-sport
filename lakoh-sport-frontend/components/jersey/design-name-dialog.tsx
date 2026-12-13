"use client";
// Dialog beri nama reka bentuk semasa menyimpan.

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SAVED_DESIGN_NAME_MAX } from "@/lib/api/jersey-designs";

/**
 * Asks for a saved design's name: "Save design" in the designer (update the
 * open design or keep a new copy) and "Rename" in My Designs.
 */
export function DesignNameDialog({
  open,
  onOpenChange,
  title,
  description,
  initialName,
  submitLabel,
  busy,
  onSubmit,
  secondary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  initialName: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: (name: string) => void;
  /** Another way to save with the same name (e.g. "Save as a new design"). */
  secondary?: { label: string; onClick: (name: string) => void };
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {/* Remounted each time it opens so it starts from the current name. */}
        {open && (
          <NameForm initialName={initialName} submitLabel={submitLabel} busy={busy} onSubmit={onSubmit} secondary={secondary} onCancel={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function NameForm({
  initialName,
  submitLabel,
  busy,
  onSubmit,
  secondary,
  onCancel,
}: {
  initialName: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: (name: string) => void;
  secondary?: { label: string; onClick: (name: string) => void };
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const clean = name.trim();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (clean && !busy) onSubmit(clean);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="design-name">Design name</Label>
        <Input
          id="design-name"
          value={name}
          maxLength={SAVED_DESIGN_NAME_MAX}
          autoFocus
          placeholder="e.g. Home kit 2026"
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-right text-xs text-muted-foreground">
          {name.length}/{SAVED_DESIGN_NAME_MAX}
        </p>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        {secondary && (
          <Button type="button" variant="outline" disabled={busy || !clean} onClick={() => secondary.onClick(clean)}>
            {secondary.label}
          </Button>
        )}
        <Button type="submit" variant="brand" disabled={busy || !clean}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
