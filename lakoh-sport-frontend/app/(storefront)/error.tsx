"use client";
// Ralat halaman kedai: header dan footer kekal dipaparkan.

import { ErrorScreen } from "@/components/error-screen";

export default function StoreError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
