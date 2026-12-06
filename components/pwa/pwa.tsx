"use client";
// PWA: daftar service worker, butang 'Install app' dan notis luar talian.

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, SquarePlus, WifiOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * PWA pieces: the service worker (public/sw.js), the browser's install offer
 * shared with every "Install app" button, and a "You're offline" notice.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// The browser's install offer (Chrome, Edge, Android). Kept here so any button can use it.
let installEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Running as the installed app (own window), not in a browser tab. */
function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone / iPad Safari: no install offer, the customer adds it from the Share menu. */
function isIos() {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

/**
 * Mounted once in the root layout. Production builds register the service worker
 * from <head> (SW_REGISTER_SCRIPT in lib/pwa.ts); in `next dev` files change all
 * the time, so any old one is removed here.
 */
// Daftar service worker semasa laman dibuka.
export function PwaProvider() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV === "production") return;
    navigator.serviceWorker.getRegistrations().then((list) => list.forEach((registration) => registration.unregister()));
  }, []);

  useEffect(() => {
    // An offer that came before this page was ready (caught by INSTALL_SCRIPT in the layout).
    const early = (window as Window & { __lakohInstall?: InstallPromptEvent }).__lakohInstall;
    if (early && !installEvent) {
      installEvent = early;
      notify();
    }
    const offer = (event: Event) => {
      event.preventDefault();
      installEvent = event as InstallPromptEvent;
      notify();
    };
    const installed = () => {
      installEvent = null;
      notify();
    };
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  return <OfflineNotice />;
}

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** A small notice while the connection is down. */
// Notis apabila internet terputus.
function OfflineNotice() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-4 z-[60] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-ink-foreground shadow-xl ring-1 ring-white/10"
    >
      <WifiOff className="size-4 shrink-0 text-brand" />
      You&apos;re offline. Some things won&apos;t load until you&apos;re back online.
    </div>
  );
}

type InstallState = "unknown" | "installed" | "prompt" | "ios" | "none";

function readInstallState(): InstallState {
  if (isStandalone()) return "installed";
  if (installEvent) return "prompt";
  if (isIos()) return "ios";
  return "none";
}

/**
 * "Install app": opens the browser's install window (Chrome, Edge, Android) or,
 * on iPhone/iPad, shows how to add it from the Share menu. Hidden in the installed
 * app and in browsers that can't install it.
 */
// Butang pasang aplikasi.
export function InstallAppButton({ className }: { className?: string }) {
  const state = useSyncExternalStore(subscribeInstall, readInstallState, () => "unknown" as InstallState);
  const [iosHelp, setIosHelp] = useState(false);

  if (state === "unknown" || state === "installed" || state === "none") return null;

  async function install() {
    if (state === "ios") {
      setIosHelp(true);
      return;
    }
    const event = installEvent;
    if (!event) return;
    await event.prompt();
    await event.userChoice.catch(() => undefined);
    // The offer can only be used once.
    installEvent = null;
    notify();
  }

  return (
    <>
      <button
        type="button"
        onClick={install}
        className={cn(
          "inline-flex items-center gap-2 rounded-lg border border-white/15 px-3.5 py-2 text-sm font-medium transition-colors hover:border-brand hover:text-brand",
          className
        )}
      >
        <Download className="size-4" /> Install the app
      </button>

      <Dialog open={iosHelp} onOpenChange={setIosHelp}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Lakoh Sport to your Home Screen</DialogTitle>
            <DialogDescription>It opens like an app, in its own window.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Share className="size-4" />
              </span>
              <span>
                In Safari, tap <span className="font-semibold">Share</span> at the bottom of the screen.
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                <SquarePlus className="size-4" />
              </span>
              <span>
                Scroll down and tap <span className="font-semibold">Add to Home Screen</span>, then <span className="font-semibold">Add</span>.
              </span>
            </li>
          </ol>
          <Button variant="outline" onClick={() => setIosHelp(false)}>
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
