// OFFICE - ULASAN PRODUK.
import { ProductReviewsPanel } from "./product-reviews-panel";

/**
 * Office › Reviews: the ratings customers left on the products they received.
 * They go live at once; the best 4★–5★ ones are shown on the Home page.
 */
export default function OfficeReviewsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Customer Reviews</h1>
        <p className="text-sm text-muted-foreground">
          Ratings of the products customers received. The best 4★ and 5★ reviews are shown on the Home page; hide a review to take it off.
        </p>
      </div>
      <ProductReviewsPanel />
    </div>
  );
}
