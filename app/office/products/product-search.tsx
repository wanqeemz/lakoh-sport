"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function ProductSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentSearch = searchParams.get("search") ?? "";

  const [search, setSearch] = useState(currentSearch);

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const params = new URLSearchParams(searchParams.toString());

    if (search.trim()) {
      params.set("search", search.trim());
    } else {
      params.delete("search");
    }

    // Always return to page 1 when a new search is performed
    params.set("page", "1");

    router.push(`/office/products?${params.toString()}`);
  }

  return (
    // <div className="flex items-end gap-2">
        <form
        onSubmit={handleSearch}
        className="flex w-full max-w-md gap-2"
        >
        <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products..."
            className="h-10 flex-1 rounded-md border px-4 text-sm"
        />

        {/* <Button type="submit" size="lg" variant="outline">
            Search
        </Button> */}
        </form>
    // </div>
  );
}