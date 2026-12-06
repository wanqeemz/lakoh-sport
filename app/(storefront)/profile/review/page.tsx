// HALAMAN PROFIL - ULASAN saya.
import { AccountPanel } from "@/components/account/account-shell";
import { MyProductReviews } from "@/components/reviews/my-product-reviews";

/**
 * Profile › My Reviews: the customer's product reviews and the received items
 * still waiting for one. The best reviews are shown on the Home page.
 */
export default function MyReviewsPage() {
  return (
    <AccountPanel title="My Reviews" description="Rate the items you bought. Your reviews show on the product page, and the best ones on our Home page.">
      <MyProductReviews />
    </AccountPanel>
  );
}
