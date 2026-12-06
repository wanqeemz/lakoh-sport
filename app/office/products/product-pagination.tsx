// Butang halaman (pagination) senarai produk.
/*
"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";

type ProductPaginationProps = {
  page: number;
  totalPages: number;
};

export function ProductPagination({
  page,
  totalPages,
}: ProductPaginationProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function goToPage(nextPage: number) {
    const params = new URLSearchParams(searchParams.toString());

    params.set("page", String(nextPage));

    router.push(`/products?${params.toString()}`);
  }

  if (totalPages <= 1) {
    return null;
  }

  return (
    <div className="flex items-center justify-between">
      <p className="text-sm text-muted-foreground">
        Page {page} of {totalPages}
      </p>

      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => goToPage(page - 1)}
        >
          Previous
        </Button>

        <Button
          variant="outline"
          disabled={page >= totalPages}
          onClick={() => goToPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
*/

"use client";

import { useRouter, useSearchParams } from "next/navigation";

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

type ProductPaginationProps = {
  page: number;
  totalPages: number;
};

export function ProductPagination({
  page,
  totalPages,
}: ProductPaginationProps) {

  const router = useRouter();
  const searchParams = useSearchParams();

  const pageNumbers = getPageNumbers(page, totalPages);

  function goToPage(nextPage: number) {

    const params = new URLSearchParams(searchParams.toString());

    params.set("page", String(nextPage));

    router.push(`/office/products?${params.toString()}`);
  }

  function getPageNumbers(page: number, totalPages: number) {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    if (page <= 4) {
        return [1, 2, 3, 4, 5, "...", totalPages];
    }

    if (page >= totalPages - 3) {
        return [
        1,
        "...",
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
        ];
    }

    return [
        1,
        "...",
        page - 1,
        page,
        page + 1,
        "...",
        totalPages,
    ];
    }

  if (totalPages <= 1) {
    return null;
  }

  return (
    // <Pagination>
    <Pagination className="mx-0 w-auto justify-end">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            href="#"
            onClick={(event) => {
              event.preventDefault();

              if (page > 1) {
                goToPage(page - 1);
              }
            }}
            aria-disabled={page <= 1}
            className={
              page <= 1 ? "pointer-events-none opacity-50" : ""
            }
          />
        </PaginationItem>

        {/* {Array.from({ length: totalPages }, (_, index) => {
          const pageNumber = index + 1;

          return (
            <PaginationItem key={pageNumber}>
              <PaginationLink
                href="#"
                isActive={pageNumber === page}
                onClick={(event) => {
                  event.preventDefault();
                  goToPage(pageNumber);
                }}
              >
                {pageNumber}
              </PaginationLink>
            </PaginationItem>
          );
        })} */}

        {pageNumbers.map((pageNumber, index) => {
          
        if (pageNumber === "...") {
            return (
            <PaginationItem key={`ellipsis-${index}`}>
                <span className="px-2">...</span>
            </PaginationItem>
            );
        }

        return (
            <PaginationItem key={pageNumber}>
            <PaginationLink
                href="#"
                isActive={pageNumber === page}
                onClick={(event) => {
                event.preventDefault();
                goToPage(Number(pageNumber));
                }}
            >
                {pageNumber}
            </PaginationLink>
            </PaginationItem>
        );
        })}

        <PaginationItem>
          <PaginationNext
            href="#"
            onClick={(event) => {
              event.preventDefault();

              if (page < totalPages) {
                goToPage(page + 1);
              }
            }}
            aria-disabled={page >= totalPages}
            className={
              page >= totalPages
                ? "pointer-events-none opacity-50"
                : ""
            }
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}