"use client";
// BUTANG LOG MASUK GOOGLE dan FACEBOOK.

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { getAuthConfig, socialLogin, type AuthConfig, type SignedIn } from "@/lib/api/auth";

/**
 * "Continue with Google" and "Continue with Facebook". Each shows only when the
 * server has its keys (GOOGLE_CLIENT_ID, FACEBOOK_APP_ID + FACEBOOK_APP_SECRET).
 * The provider's own script opens its sign-in window; the server then checks
 * the token with Google / Facebook before signing the customer in.
 */

type GoogleId = {
  accounts: {
    id: {
      initialize: (options: { client_id: string; callback: (response: { credential?: string }) => void; ux_mode?: "popup"; auto_select?: boolean }) => void;
      renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
};
type FacebookSdk = {
  init: (options: { appId: string; version: string; cookie?: boolean; xfbml?: boolean }) => void;
  login: (callback: (response: { authResponse?: { accessToken?: string } | null; status?: string }) => void, options: { scope: string }) => void;
};
declare global {
  interface Window {
    google?: GoogleId;
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

const scripts = new Map<string, Promise<void>>();
// Muat skrip SDK Google/Facebook.
function loadScript(src: string) {
  let loading = scripts.get(src);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scripts.delete(src);
        reject(new Error("Unable to load the sign-in window. Check your connection and try again."));
      };
      document.head.appendChild(script);
    });
    scripts.set(src, loading);
  }
  return loading;
}

// Komponen butang-butang log masuk sosial.
export function SocialButtons({ onSignedIn, label = "Continue" }: { onSignedIn: (result: SignedIn) => void; label?: "Continue" | "Sign up" }) {
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [busy, setBusy] = useState<"google" | "facebook" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getAuthConfig().then((value) => active && setConfig(value));
    return () => {
      active = false;
    };
  }, []);

  if (!config || (!config.google && !config.facebook)) return null;

  // Hantar token Google/Facebook ke backend untuk disemak dan log masuk.
  async function finish(provider: "google" | "facebook", token: string) {
    setBusy(provider);
    setError("");
    try {
      onSignedIn(provider === "google" ? await socialLogin("google", token) : await socialLogin("facebook", token));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      setBusy(null);
    }
  }

  async function facebook() {
    if (!config?.facebook || busy) return;
    setError("");
    try {
      if (!window.FB) {
        await loadScript("https://connect.facebook.net/en_US/sdk.js");
      }
      window.FB?.init({ appId: config.facebook.appId, version: "v19.0", cookie: false, xfbml: false });
      window.FB?.login(
        (response) => {
          const token = response.authResponse?.accessToken;
          if (token) void finish("facebook", token);
          else setError("Facebook sign-in was cancelled.");
        },
        { scope: "email,public_profile" }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Facebook sign-in is unavailable right now.");
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        {config.google && <GoogleButton clientId={config.google.clientId} disabled={busy !== null} onCredential={(credential) => void finish("google", credential)} onError={setError} />}
        {config.facebook && (
          <button
            type="button"
            onClick={() => void facebook()}
            disabled={busy !== null}
            className="flex h-10 w-full items-center justify-center gap-2.5 rounded-full bg-[#1877F2] text-sm font-semibold text-white transition-colors hover:bg-[#166FE5] disabled:opacity-60"
          >
            {busy === "facebook" ? <Loader2 className="size-4 animate-spin" /> : <FacebookMark />}
            {label} with Facebook
          </button>
        )}
      </div>
      {busy === "google" && (
        <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" /> Signing in with Google…
        </p>
      )}
      {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
      <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or with email <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}

/** Google's own button (Google requires its rendered button for this sign-in). */
// Butang rasmi Google.
function GoogleButton({ clientId, disabled, onCredential, onError }: { clientId: string; disabled: boolean; onCredential: (credential: string) => void; onError: (message: string) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  useEffect(() => {
    callback.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let active = true;
    loadScript("https://accounts.google.com/gsi/client")
      .then(() => {
        if (!active || !holder.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          ux_mode: "popup",
          auto_select: false,
          callback: (response) => {
            if (response.credential) callback.current(response.credential);
            else onError("Google sign-in was cancelled.");
          },
        });
        holder.current.innerHTML = "";
        // White pill "Continue with Google" on both sign-in and sign-up, as on most sites.
        window.google.accounts.id.renderButton(holder.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          logo_alignment: "center",
          width: Math.min(400, holder.current.clientWidth || 320),
        });
      })
      .catch((err) => active && onError(err instanceof Error ? err.message : "Google sign-in is unavailable right now."));
    return () => {
      active = false;
    };
  }, [clientId, onError]);

  // Google's frame is a light page: in dark mode the browser would paint a white box behind the pill unless the schemes match.
  return <div ref={holder} aria-busy={disabled} className={disabled ? "pointer-events-none opacity-60" : undefined} style={{ minHeight: 40, colorScheme: "light" }} />;
}

function FacebookMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
      <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
    </svg>
  );
}
