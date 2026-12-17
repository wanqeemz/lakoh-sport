"use client";
// Ralat halaman Office: menu sisi kekal dipaparkan.

import { ErrorScreen } from "@/components/error-screen";

export default function OfficeError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} homeHref="/office/dashboard" homeLabel="Go to dashboard" />;
}
