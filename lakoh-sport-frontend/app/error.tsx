"use client";
// Ralat pada mana-mana halaman yang tiada error.tsx sendiri.

import { ErrorScreen } from "@/components/error-screen";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
