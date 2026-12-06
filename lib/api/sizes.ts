"use client";
// API SENARAI SAIZ: dapatkan saiz yang dijual; Office boleh tambah/padam saiz.

import { useEffect, useState } from "react";

import { API_URL } from "@/lib/config";
import { ADULT_SIZES, KIDS_SIZES } from "@/lib/api/products";

/** A size the shop sells: built-in (XS–XXL, 4Y–14Y) or added by the office. */
export type SizeOption = { code: string; kids: boolean; builtIn: boolean; custom: boolean };

const BUILT_IN: SizeOption[] = [...ADULT_SIZES, ...KIDS_SIZES].map((code) => ({ code, kids: code.endsWith("Y"), builtIn: true, custom: false }));

let cache: Promise<SizeOption[]> | null = null;

/** Every size, in shop order (cached for the visit; refresh after a change). */
// Dapatkan senarai saiz (disimpan sementara supaya tidak dipanggil berulang kali).
export function getSizeList(refresh = false): Promise<SizeOption[]> {
  if (refresh || !cache) {
    cache = fetch(`${API_URL}/api/sizes`, { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => (Array.isArray(result?.data) ? (result.data as SizeOption[]) : BUILT_IN))
      .catch(() => {
        cache = null;
        return BUILT_IN;
      });
  }
  return cache;
}

/** The size list for a component (null while loading). */
// Hook React untuk menggunakan senarai saiz dalam komponen.
export function useSizeList() {
  const [sizes, setSizes] = useState<SizeOption[] | null>(null);
  useEffect(() => {
    let active = true;
    void getSizeList().then((list) => active && setSizes(list));
    return () => {
      active = false;
    };
  }, []);
  return [sizes, setSizes] as const;
}

async function adminRequest(path: string, init: RequestInit) {
  const token = localStorage.getItem("adminToken");
  if (!token) throw new Error("Admin session not found. Please log in again.");
  const response = await fetch(`${API_URL}/api/admin/sizes${path}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) throw new Error(result?.message || "Unable to update the sizes");
  cache = Promise.resolve(result.data as SizeOption[]);
  return { sizes: result.data as SizeOption[], message: result.message as string };
}

/** Office: add a size (adult e.g. "3XL", kids age e.g. "16Y"). */
export const addSize = (code: string) => adminRequest("", { method: "POST", body: JSON.stringify({ code }) });
/** Office: remove an added size no product uses. */
export const removeSize = (code: string) => adminRequest(`/${encodeURIComponent(code)}`, { method: "DELETE" });
