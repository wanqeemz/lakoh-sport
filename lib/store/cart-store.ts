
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

  removeItem: (productId: number, size: JerseySize) => void;

  updateQuantity: (
    productId: number,
    size: JerseySize,
    quantity: number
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
function isCustomJersey(
  item: CartItem
): item is Exclude<CartItem, ProductCartItem> {
  return hasCartItemId(item);
}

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
              !isCustomJersey(cartItem) &&
              cartItem.productId === item.productId &&
              cartItem.size === item.size
          );

          if (existingItem) {
            return {
              items: state.items.map((cartItem) =>
                !isCustomJersey(cartItem) &&
                cartItem.productId === item.productId &&
                cartItem.size === item.size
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
      removeItem: (productId, size) =>
        set((state) => ({
          items: state.items.filter(
            (item) =>
              isCustomJersey(item) ||
              !(
                item.productId === productId &&
                item.size === size
              )
          ),
        })),

      updateQuantity: (productId, size, quantity) =>
        set((state) => ({
          items: state.items.map((item) =>
            !isCustomJersey(item) &&
            item.productId === productId &&
            item.size === size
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