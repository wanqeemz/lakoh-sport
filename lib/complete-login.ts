"use client";
// Langkah akhir selepas log masuk pelanggan berjaya: simpan token dan pindahkan troli.

import type { SignedIn } from "@/lib/api/auth";
import { claimShopperData } from "@/lib/customer-session";
import { CUSTOMER_TOKEN_EVENT } from "@/lib/login-gate";
import { safeRedirect } from "@/lib/safe-redirect";
import { rememberTheme } from "@/lib/theme";

/**
 * Finish any sign-in (password, email code, Google, Facebook, new account):
 * keep the session, hand over this browser's cart / draft, load the account's
 * theme, then go back to the page that asked (?redirect=, same site only).
 */
export function completeLogin(result: SignedIn) {
  localStorage.setItem("customerToken", result.token);
  localStorage.setItem("customer", JSON.stringify(result.customer));
  // A different customer's jersey draft and cart must not carry over on a shared browser.
  claimShopperData(result.customer.id);
  // This customer's own theme, ready for the first paint of the next page.
  rememberTheme("customer", result.customer.id, result.customer.theme);
  window.dispatchEvent(new Event(CUSTOMER_TOKEN_EVENT));
  const requested = new URLSearchParams(window.location.search).get("redirect");
  window.location.assign(safeRedirect(requested));
}
