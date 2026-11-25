import { Download, MessageSquareText, Users } from "lucide-react";

import { assetUrl } from "@/lib/custom-jersey";

type TeamItem = {
  productId?: number | null;
  color?: string | null;
  players?: { name: string; number: string; size: string }[];
  teamLogoUrl?: string | null;
  teamLogoName?: string | null;
  itemNotes?: string | null;
};

/** A shop-jersey order line that belongs to a team order (it has players). */
export function isTeamOrderItem(item: TeamItem) {
  return Boolean(item.productId && item.players?.length);
}

/** Players, team logo and notes of a team order line. `showFiles` adds the logo download (office). */
export function TeamOrderDetails({ item, showFiles = false }: { item: TeamItem; showFiles?: boolean }) {
  const players = item.players ?? [];
  const logo = assetUrl(item.teamLogoUrl);
  return (
    <div className="mt-2 space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
      <p className="flex items-center gap-1.5 font-medium">
        <Users className="size-4" /> Team order · {players.length} player{players.length === 1 ? "" : "s"}
        {item.color && <span className="font-normal text-muted-foreground"> · Color: {item.color}</span>}
      </p>

      {logo && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="Team logo" className="size-14 shrink-0 rounded-lg border bg-white object-contain p-1" />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Team logo</p>
            <p className="truncate">{item.teamLogoName ?? "logo"}</p>
            {showFiles && (
              <a href={logo} download={item.teamLogoName ?? undefined} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                <Download className="size-3.5" /> Download original
              </a>
            )}
          </div>
        </div>
      )}

      {item.itemNotes && (
        <p className="flex items-start gap-1.5 whitespace-pre-line break-words">
          <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>
            <span className="font-medium">Notes: </span>
            {item.itemNotes}
          </span>
        </p>
      )}

      <table className="w-full text-left">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="py-1 pr-2 font-medium">#</th>
            <th className="py-1 pr-2 font-medium">Name</th>
            <th className="py-1 pr-2 font-medium">Number</th>
            <th className="py-1 font-medium">Size</th>
          </tr>
        </thead>
        <tbody>
          {players.map((player, index) => (
            <tr key={index} className="border-b last:border-b-0">
              <td className="py-1 pr-2 text-muted-foreground">{index + 1}</td>
              <td className="py-1 pr-2">{player.name || "—"}</td>
              <td className="py-1 pr-2">{player.number || "—"}</td>
              <td className="py-1">{player.size}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
