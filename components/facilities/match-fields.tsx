"use client";
// Medan nama pasukan sendiri dan lawan untuk tempahan.

import { Swords } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TEAM_NAME_MAX, type MatchDetails } from "@/lib/api/facilities";

/** Optional match details for a pitch booking: your team and the opponent. */
export function MatchFields({ id, value, onChange, disabled = false }: { id: string; value: MatchDetails; onChange: (value: MatchDetails) => void; disabled?: boolean }) {
  const set = (patch: Partial<MatchDetails>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Swords className="size-4 text-brand-strong" /> Match <span className="font-normal text-muted-foreground">(optional)</span>
      </p>
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-home`} className="text-xs">Your team</Label>
          <Input
            id={`${id}-home`}
            maxLength={TEAM_NAME_MAX}
            value={value.homeTeam}
            disabled={disabled}
            placeholder="e.g. Lakoh FC"
            onChange={(event) => set({ homeTeam: event.target.value })}
            className="h-10"
          />
        </div>
        <span className="hidden pb-2.5 text-xs font-bold uppercase text-muted-foreground sm:block">vs</span>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-away`} className="text-xs">Opponent</Label>
          <Input
            id={`${id}-away`}
            maxLength={TEAM_NAME_MAX}
            value={value.awayTeam}
            disabled={disabled}
            placeholder="e.g. Kota Bharu United"
            onChange={(event) => set({ awayTeam: event.target.value })}
            className="h-10"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Once paid, the game is listed under Upcoming matches on the home page with a countdown. Team names are shown if you add them; your name and contact details are never shown.
      </p>
    </div>
  );
}
