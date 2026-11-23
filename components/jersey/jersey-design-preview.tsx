
"use client";

import { useState } from "react";

type JerseyDesignPreviewProps = {
  frontImageUrl: string | null;
  backImageUrl: string | null;
  playerName: string;
  playerNumber: string;
  jerseyColor: string;
};

export function JerseyDesignPreview({
  frontImageUrl,
  backImageUrl,
  playerName,
  playerNumber,
  jerseyColor,
}: JerseyDesignPreviewProps) {
  const [side, setSide] = useState<"front" | "back">("front");

  const apiUrl = (
    process.env.NEXT_PUBLIC_API_URL ??
    "http://localhost:5000"
  ).replace(/\/$/, "");

  const imagePath =
    side === "front" ? frontImageUrl : backImageUrl;

  const imageUrl = imagePath
    ? `${apiUrl}${imagePath}`
    : null;

  return (
    <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border bg-gradient-to-b from-slate-100 to-slate-200">
      <div className="flex justify-center gap-2 p-4">
        <button
          type="button"
          onClick={() => setSide("front")}
          aria-pressed={side === "front"}
          className={`rounded-lg px-5 py-2 text-sm font-medium ${
            side === "front"
              ? "bg-primary text-primary-foreground"
              : "border bg-background"
          }`}
        >
          Front
        </button>

        <button
          type="button"
          onClick={() => setSide("back")}
          aria-pressed={side === "back"}
          className={`rounded-lg px-5 py-2 text-sm font-medium ${
            side === "back"
              ? "bg-primary text-primary-foreground"
              : "border bg-background"
          }`}
        >
          Back
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {imageUrl ? (
          <div className="relative aspect-square h-full max-w-full overflow-hidden">
            <img
              src={imageUrl}
              alt={`${side} jersey design`}
              className="h-full w-full object-contain"
            />

            {side === "back" && (
              <div
                className="pointer-events-none absolute inset-x-[25%] top-[20%] flex flex-col items-center text-center"
                style={{
                  color: jerseyColor === "#F5F5F5"
                    ? "#171717"
                    : "#FFFFFF",
                  textShadow: "0 1px 3px rgba(0,0,0,0.7)",
                }}
              >
                <span className="max-w-full truncate text-[clamp(10px,1.8vw,18px)] font-bold">
                  {playerName || "PLAYER"}
                </span>

                <span className="text-[clamp(36px,5vw,70px)] font-black leading-tight">
                  {playerNumber || "10"}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center text-sm text-muted-foreground">
            No {side} jersey image uploaded for this template.
          </div>
        )}
      </div>

      <p className="pb-3 text-center text-xs text-muted-foreground">
        {side === "front" ? "Front View" : "Back View"}
      </p>
    </div>
  );
}
