// TROLI BELI-BELAH (Zustand): tambah, ubah dan buang item.
// Data troli disimpan dalam pelayar supaya tidak hilang apabila halaman dimuat semula.

"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  hasCartItemId,
  type CartItem,
  type CustomJerseyCartItem,
  type JerseySize,
  type ProductCartItem,
  type TeamOrderCartItem,
} from "@/lib/types/cart";

type CartStore = {
  items: CartItem[];

  addItem: (item: CartItem) => void;

  // color: the product colour of the line (left out = a product without colours).
  removeItem: (productId: number, size: JerseySize, color?: string) => void;

  updateQuantity: (
    productId: number,
    size: JerseySize,
    quantity: number,
    color?: string
  ) => void;

  // Removes a custom jersey or a team order by its cart id.
  removeCustomJersey: (cartItemId: string) => void;

  // Save an edited team order in place of the old one.
  replaceTeamOrder: (cartItemId: string, item: TeamOrderCartItem) => void;

  // Save an edited custom jersey in place of the old one (same position in the cart).
  replaceCustomJersey: (cartItemId: string, item: CustomJerseyCartItem) => void;

  clearCart: () => void;
};

// Lines with their own cart id (custom jerseys, team orders) are never merged.
/** Same shop product line: product, size and colour. */
const sameLine = (item: ProductCartItem, productId: number, size: JerseySize, color?: string) =>
  item.productId === productId && item.size === size && (item.color ?? "") === (color ?? "");

function isCustomJersey(
  item: CartItem
): item is Exclude<CartItem, ProductCartItem> {
  return hasCartItemId(item);
}

// Stor troli: senarai item dan fungsi untuk mengubahnya.
export const useCartStore = create<CartStore>()(
  persist(
    (set) => ({
      items: [],

      addItem: (item) =>
        set((state) => {
          // Custom jerseys use their own unique cart IDs.
          if (isCustomJersey(item)) {
            const existing = state.items.some(
              (cartItem) =>
                isCustomJersey(cartItem) &&
                cartItem.cartItemId === item.cartItemId
            );

            if (existing) {
              return state;
            }

            return {
              items: [...state.items, item],
            };
          }

          // Preserve existing normal-product behavior.
          const existingItem = state.items.find(
            (cartItem) =>
              !isCustomJersey(cartItem) && sameLine(cartItem, item.productId, item.size, item.color)
          );

          if (existingItem) {
            return {
              items: state.items.map((cartItem) =>
                !isCustomJersey(cartItem) && sameLine(cartItem, item.productId, item.size, item.color)
                  ? {
                      ...cartItem,
                      quantity: Math.min(
                        cartItem.quantity + item.quantity,
                        cartItem.stock
                      ),
                    }
                  : cartItem
              ),
            };
          }

          return {
            items: [...state.items, item],
          };
        }),

      // Existing product actions remain compatible.
      removeItem: (productId, size, color) =>
        set((state) => ({
          items: state.items.filter(
            (item) =>
              isCustomJersey(item) ||
              !sameLine(item, productId, size, color)
          ),
        })),

      updateQuantity: (productId, size, quantity, color) =>
        set((state) => ({
          items: state.items.map((item) =>
            !isCustomJersey(item) && sameLine(item, productId, size, color)
              ? {
                  ...item,
                  quantity: Math.max(
                    1,
                    Math.min(quantity, item.stock)
                  ),
                }
              : item
          ),
        })),

      // New custom-jersey actions.
      removeCustomJersey: (cartItemId) =>
        set((state) => ({
          items: state.items.filter(
            (item) =>
              !isCustomJersey(item) ||
              item.cartItemId !== cartItemId
          ),
        })),

      replaceTeamOrder: (cartItemId, item) =>
        set((state) => ({
          items: state.items.map((cartItem) =>
            isCustomJersey(cartItem) && cartItem.cartItemId === cartItemId ? item : cartItem
          ),
        })),

      replaceCustomJersey: (cartItemId, item) =>
        set((state) => ({
          items: state.items.map((cartItem) =>
            isCustomJersey(cartItem) && cartItem.cartItemId === cartItemId
              ? item
              : cartItem
          ),
        })),

      clearCart: () =>
        set({
          items: [],
        }),
    }),
    {
      // Keep the original storage key.
      name: "lakoh-sport-cart",
      // v4: every jersey style has its own pattern (design v3). Custom jerseys
      // saved in the browser before that can't be ordered any more, so drop them.
      version: 4,
      migrate: (persisted) => {
        const state = persisted as { items?: unknown[] } | undefined;
        const items = Array.isArray(state?.items) ? state.items : [];
        return {
          ...state,
          items: items.filter((item) => {
            const cartItem = item as { type?: string; design?: { version?: number } };
            return cartItem.type !== "CUSTOM_JERSEY" || cartItem.design?.version === 3;
          }),
        } as CartStore;
      },
    }
  )
);