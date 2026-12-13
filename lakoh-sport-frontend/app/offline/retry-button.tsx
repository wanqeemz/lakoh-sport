"use client";
// Butang cuba semula apabila internet kembali.

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

/** The page the customer was opening (?from=…), only ever a page on this site. */
function target() {
  const from = new URLSearchParams(window.location.search).get("from") ?? "/";
  return from.startsWith("/") && !from.startsWith("//") ? from : "/";
}

/** Opens that page again; also does it by itself as soon as the connection comes back. */
export function RetryButton() {
  useEffect(() => {
    const back = () => window.location.assign(target());
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  return (
    <Button variant="brand" size="lg" className="mt-8" onClick={() => window.location.assign(target())}>
      <RefreshCw className="size-4" /> Try again
    </Button>
  );
}
