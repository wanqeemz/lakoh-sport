// Ikon media sosial (TikTok, Instagram, Facebook).
import type { ReactNode } from "react";

import { SOCIAL_LINKS } from "@/lib/social-links";

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.6 2.6 0 0 1-2.6-2.6 2.6 2.6 0 0 1 3.37-2.48V9.66a5.73 5.73 0 0 0-.77-.05 5.69 5.69 0 0 0-5.69 5.69A5.69 5.69 0 0 0 9.86 21a5.69 5.69 0 0 0 5.69-5.69V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.3 4.3 0 0 1-3.25-1.48z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

const SOCIALS: { key: keyof typeof SOCIAL_LINKS; label: string; icon: ReactNode }[] = [
  { key: "tiktok", label: "TikTok", icon: <TikTokIcon /> },
  { key: "instagram", label: "Instagram", icon: <InstagramIcon /> },
];

/** TikTok and Instagram icons (links set in lib/social-links.ts). */
export function SocialIcons({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        {SOCIALS.map((social) => {
          const href = SOCIAL_LINKS[social.key];
          const style = "flex size-10 items-center justify-center rounded-full border border-white/10 text-ink-muted transition-colors";
          return href ? (
            <a
              key={social.key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Lakoh Sport on ${social.label}`}
              title={social.label}
              className={`${style} hover:border-brand hover:bg-brand hover:text-brand-foreground`}
            >
              {social.icon}
            </a>
          ) : (
            <span key={social.key} title={`${social.label} (coming soon)`} aria-label={`${social.label} (coming soon)`} className={`${style} opacity-60`}>
              {social.icon}
            </span>
          );
        })}
      </div>
    </div>
  );
}
