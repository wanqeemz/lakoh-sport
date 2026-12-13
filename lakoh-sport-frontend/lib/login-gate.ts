"use client";
// SEMAKAN LOG MASUK: tahu sama ada pelanggan sudah log masuk,
// dan papar tetingkap 'sila log masuk' apabila perlu.

import { useSyncExternalStore } from "react";

/**
 * Customer-only actions (cart, buying, booking, chat…) for guests: instead of
 * the action, a "Log in / Sign up" prompt opens (components/auth/login-prompt).
 *
 *   if (!requireLogin("add items to your cart")) return;
 */

/** Fired when the customer token is set or removed in this tab. */
export const CUSTOMER_TOKEN_EVENT = "customer-token-change";

function readSignedIn() {
  try {
    return Boolean(localStorage.getItem("customerToken"));
  } catch {
    return false;
  }
}

function subscribeSignedIn(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CUSTOMER_TOKEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CUSTOMER_TOKEN_EVENT, onChange);
  };
}

/** Whether a customer is signed in on this browser (false while rendering on the server). */
// Hook React: true jika pelanggan sudah log masuk (dikemas kini secara automatik).
export function useCustomerSignedIn() {
  return useSyncExternalStore(subscribeSignedIn, readSignedIn, () => false);
}

export function isCustomerSignedIn() {
  return readSignedIn();
}

// --- The prompt's state ---------------------------------------------------------

export type LoginPromptState = { reason: string; redirect: string } | null;

let prompt: LoginPromptState = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// Hook React untuk tetingkap minta log masuk.
export function useLoginPrompt() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => prompt,
    () => null
  );
}

export function closeLoginPrompt() {
  prompt = null;
  emit();
}

/**
 * True when a customer is signed in. Otherwise opens the Log in / Sign up
 * prompt ("Log in or create an account to {reason}.") and returns false.
 * After signing in the customer comes back to `redirect` (default: this page).
 */
// Minta pelanggan log masuk sebelum meneruskan (contoh: sebelum checkout).
export function requireLogin(reason: string, redirect?: string) {
  if (readSignedIn()) return true;
  prompt = { reason, redirect: redirect ?? window.location.pathname + window.location.search + window.location.hash };
  emit();
  return false;
}
