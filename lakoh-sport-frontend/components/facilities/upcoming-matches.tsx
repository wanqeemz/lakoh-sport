"use client";
// PERLAWANAN AKAN DATANG di laman utama (dari tempahan padang yang dibayar).

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, MapPin } from "lucide-react";

import { facilityRequest, type UpcomingMatch } from "@/lib/api/facilities";
import {
  parts,
  shortLeft,
  useNow,
} from "@/components/facilities/match-countdown";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { Reveal } from "@/components/motion/reveal";

const MYT = "Asia/Kuala_Lumpur";

/** Home page: upcoming (and live) paid games as matchday scoreboards. Hidden when there are none. */
// Komponen senarai perlawanan.
export function UpcomingMatches() {
  const [matches, setMatches] = useState<UpcomingMatch[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      facilityRequest<{ data: UpcomingMatch[] }>("/facilities/matches", {
        signal: controller.signal,
      })
        .then((result) => setMatches(result.data))
        .catch(() => undefined);
    void load();
    // Matches end and new ones get booked: refresh now and then.
    const timer = window.setInterval(load, 60000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  if (!matches.length) return null;

  return (
    <section
      aria-labelledby="upcoming-matches"
      className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 pt-14 sm:px-6 sm:pt-20 lg:px-8"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.2em] text-brand-strong">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-strong opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-brand-strong" />
            </span>
            Lakoh Arena · Matchday
          </p>
          <h2
            id="upcoming-matches"
            className="text-display text-4xl font-extrabold sm:text-5xl"
          >
            Upcoming matches.
          </h2>
        </div>
        <Link
          href="/facilities"
          className="inline-flex items-center gap-1 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-ink hover:text-ink-foreground"
        >
          Book a pitch <ArrowUpRight className="size-4" />
        </Link>
      </div>
      <Reveal
        stagger=":scope > article"
        className={cn(
          "grid gap-4 md:grid-cols-2",
          matches.length > 2 && "xl:grid-cols-3",
        )}
      >
        {matches.map((match) => (
          <MatchCard key={match.id} match={match} />
        ))}
      </Reveal>
    </section>
  );
}

/** Two letters for a crest: "Harimau Kuning FC" → "HK". */
function initials(name: string) {
  const words = name
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter((word) => word && !/^(fc|sc|cf|club|team)$/i.test(word));
  const picked =
    words.length > 1
      ? words[0]![0]! + words[1]![0]!
      : (words[0] ?? name).slice(0, 2);
  return picked.toUpperCase() || "?";
}

/** A steady colour per team name, so each side keeps its own crest colour. */
function crestHue(name: string) {
  let hash = 0;
  for (const char of name.toLowerCase())
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

// Lambang pasukan (dijana dari nama).
function Crest({
  name,
  side,
  hue,
}: {
  name: string | null;
  side: "home" | "away";
  hue: number | null;
}) {
  const label = name?.trim() || (side === "home" ? "Home" : "TBA");
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
      <span
        className={cn(
          "flex size-14 items-center justify-center rounded-2xl border-2 font-heading text-xl font-bold shadow-lg sm:size-16 sm:text-2xl",
          hue === null &&
            "border-dashed border-white/25 bg-white/5 text-ink-muted",
        )}
        style={
          hue === null
            ? undefined
            : {
                background: `linear-gradient(145deg, oklch(0.62 0.17 ${hue}), oklch(0.38 0.13 ${hue}))`,
                borderColor: `oklch(0.75 0.14 ${hue} / 0.6)`,
                color: "white",
              }
        }
        aria-hidden
      >
        {name ? initials(name) : "?"}
      </span>
      <span
        className="line-clamp-2 w-full font-heading text-base font-bold uppercase leading-tight sm:text-lg"
        title={label}
      >
        {label}
      </span>
      <span className="text-[10px] font-semibold uppercase tracking-[.18em] text-ink-muted">
        {side === "home" ? "Home" : "Away"}
      </span>
    </div>
  );
}

const day = (value: Date) => ({
  weekday: value.toLocaleDateString("en-MY", {
    timeZone: MYT,
    weekday: "short",
  }),
  date: value.toLocaleDateString("en-MY", { timeZone: MYT, day: "numeric" }),
  month: value.toLocaleDateString("en-MY", { timeZone: MYT, month: "short" }),
});
const clock = (value: Date) =>
  value.toLocaleTimeString("en-MY", {
    timeZone: MYT,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

/** "Today", "Tomorrow" or "Upcoming", by the Malaysian calendar day. */
function dayLabel(start: Date, now: number | null) {
  if (now === null) return "Upcoming";
  const key = (value: number) =>
    new Date(value).toLocaleDateString("en-CA", { timeZone: MYT });
  if (key(start.getTime()) === key(now)) return "Today";
  if (key(start.getTime()) === key(now + 86400000)) return "Tomorrow";
  return "Upcoming";
}

// Kad satu perlawanan.
function MatchCard({ match }: { match: UpcomingMatch }) {
  const now = useNow();
  const start = new Date(match.startsAt);
  const end = new Date(match.endsAt);
  const state =
    now === null
      ? "loading"
      : now < start.getTime()
        ? "upcoming"
        : now < end.getTime()
          ? "live"
          : "finished";
  const left = parts(start.getTime() - (now ?? start.getTime()));
  const played =
    now === null
      ? 0
      : Math.min(
          100,
          Math.max(
            0,
            ((now - start.getTime()) / (end.getTime() - start.getTime())) * 100,
          ),
        );
  const when = day(start);
  const hasTeams = Boolean(match.homeTeam || match.awayTeam);
  // Each side its own colour: move the away crest round the colour wheel when the two are too alike.
  const homeHue = match.homeTeam ? crestHue(match.homeTeam) : null;
  let awayHue = match.awayTeam ? crestHue(match.awayTeam) : null;
  if (
    homeHue !== null &&
    awayHue !== null &&
    Math.min(Math.abs(homeHue - awayHue), 360 - Math.abs(homeHue - awayHue)) <
      60
  )
    awayHue = (homeHue + 180) % 360;

  return (
    <article
      className={cn(
        "group relative isolate flex flex-col overflow-hidden rounded-3xl bg-ink text-ink-foreground shadow-xl shadow-ink/10 ring-1 ring-white/10 transition-transform duration-300 hover:-translate-y-1",
        state === "live" && "ring-2 ring-red-500/70",
      )}
    >
      {/* Pitch markings and a brand stripe behind the scoreboard. */}
      <svg
        aria-hidden
        viewBox="0 0 400 260"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 -z-10 size-full text-white/[.05]"
      >
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="12" y="12" width="376" height="236" rx="6" />
          <line x1="200" y1="12" x2="200" y2="248" />
          <circle cx="200" cy="130" r="46" />
          <rect x="12" y="78" width="52" height="104" />
          <rect x="336" y="78" width="52" height="104" />
        </g>
      </svg>
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 -z-10 size-48 rounded-full bg-brand/20 blur-3xl transition-opacity group-hover:opacity-80"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1 bg-gradient-to-r from-brand via-brand-strong to-transparent"
      />

      {/* Date and status */}
      <div className="flex items-center justify-between gap-3 px-5 pt-5">
        <div className="flex items-center gap-3">
          <span className="flex size-12 flex-col items-center justify-center rounded-xl bg-brand leading-none text-brand-foreground">
            <span className="text-[9px] font-bold uppercase">{when.month}</span>
            <span className="font-heading text-xl font-bold">{when.date}</span>
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">{when.weekday}</p>
            <p className="text-xs text-ink-muted">
              {clock(start)} – {clock(end)}
            </p>
          </div>
        </div>
        {state === "live" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-500/30">
            <span className="size-1.5 animate-pulse rounded-full bg-white" />{" "}
            Live
          </span>
        ) : state === "finished" ? (
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Full time
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <Clock className="size-3 text-brand" /> {dayLabel(start, now)}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-center">
        {/* Teams */}
        {hasTeams ? (
          <div className="flex items-start gap-2 px-5 pt-6">
            <Crest name={match.homeTeam} side="home" hue={homeHue} />
            <span className="mt-3 flex shrink-0 flex-col items-center sm:mt-4">
              <span className="font-heading text-3xl font-black italic text-brand drop-shadow-[0_0_12px_oklch(0.915_0.21_124/0.45)]">
                VS
              </span>
            </span>
            <Crest name={match.awayTeam} side="away" hue={awayHue} />
          </div>
        ) : (
          <div className="px-5 pt-6 text-center">
            <p className="font-heading text-4xl font-black uppercase italic leading-none">
              Game <span className="text-brand">on</span>
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              Teams not announced yet
            </p>
          </div>
        )}

        {/* Scoreboard */}
        <div className="px-5 pb-5 pt-6">
          {state === "live" ? (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="uppercase tracking-wider text-red-300">
                  In play
                </span>
                <span className="text-ink-muted">
                  ends in {shortLeft(end.getTime() - (now ?? 0))}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-label="Game played"
                aria-valuenow={Math.round(played)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-500 to-orange-400"
                  style={{ width: `${played}%` }}
                />
              </div>
            </div>
          ) : state === "finished" ? (
            <p className="rounded-2xl bg-white/5 p-3 text-center text-sm text-ink-muted">
              This game has finished.
            </p>
          ) : (
            <div>
              <p className="mb-2 text-center text-[10px] font-semibold uppercase tracking-[.25em] text-ink-muted">
                Kick-off in
              </p>
              <div
                className="grid grid-cols-4 gap-1.5"
                role="timer"
                aria-live="off"
              >
                {(
                  [
                    [left.days, "Days"],
                    [left.hours, "Hrs"],
                    [left.minutes, "Min"],
                    [left.seconds, "Sec"],
                  ] as const
                ).map(([value, label]) => (
                  <span
                    key={label}
                    className="relative flex flex-col items-center overflow-hidden rounded-xl bg-black/40 py-2 ring-1 ring-white/10"
                  >
                    <span
                      aria-hidden
                      className="absolute inset-x-0 top-1/2 h-px bg-black/50"
                    />
                    {/* Each new number drops in like a scoreboard flap. */}
                    <span className="relative font-heading text-2xl font-bold leading-none tabular-nums text-brand sm:text-3xl">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={state === "loading" ? "--" : value}
                          className="inline-block"
                          initial={{ y: "-60%", opacity: 0, rotateX: 80 }}
                          animate={{ y: 0, opacity: 1, rotateX: 0 }}
                          exit={{ y: "60%", opacity: 0, rotateX: -80 }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                        >
                          {state === "loading" ? "--" : String(value).padStart(2, "0")}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                    <span className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                      {label}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Venue */}
      <p className="mt-auto flex items-center gap-1.5 border-t border-dashed border-white/15 bg-black/20 px-5 py-3 text-xs text-ink-muted">
        <MapPin className="size-3.5 shrink-0 text-brand" />
        <span className="truncate">
          <span className="font-medium text-ink-foreground">
            {match.facilityName}
          </span>{" "}
          · {match.location}
        </span>
      </p>
    </article>
  );
}
