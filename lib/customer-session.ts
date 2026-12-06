// Sesi pelanggan: log keluar dan kosongkan data troli/wishlist pada peranti.
import { clearDraft } from "@/components/jersey/designer-draft";
import { useCartStore } from "@/lib/store/cart-store";
import { CUSTOMER_TOKEN_EVENT } from "@/lib/login-gate";
import { dropBrowserPush, forgetPushDevice } from "@/lib/push";

/**
 * The jersey designer draft and the cart live in this browser's localStorage,
 * not on the server. This file makes sure they belong to one person: they are
 * tagged with the customer who owns them, wiped on sign-out, and wiped when a
 * different customer signs in on the same browser. Work done as a guest is
 * kept and handed to whoever signs in next (design first, then log in).
 */
const OWNER_KEY = "lakoh-data-owner";

function clearShopperData() {
  clearDraft();
  useCartStore.getState().clearCart();
}

/** Call right after a successful sign-in, before leaving the login page. */
export function claimShopperData(customerId: number) {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== String(customerId)) {
      clearShopperData();
      // Phone notifications on this device were for the previous customer.
      dropBrowserPush();
    }
    localStorage.setItem(OWNER_KEY, String(customerId));
  } catch {
    // Storage blocked: nothing was kept anyway.
  }
}

/** Sign the customer out and remove their design draft and cart from this browser. */
// Log keluar: buang token dan data pelanggan dari pelayar.
export function signOutCustomer() {
  // This device stops getting their phone notifications (before the token goes).
  forgetPushDevice("customer");
  try {
    localStorage.removeItem("customerToken");
    localStorage.removeItem("customer");
    localStorage.removeItem(OWNER_KEY);
  } catch {}
  clearShopperData();
  window.dispatchEvent(new Event(CUSTOMER_TOKEN_EVENT));
}
