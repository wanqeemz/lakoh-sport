import { SiteFooter } from "@/components/layout/site-footer";
import { StorefrontHeader } from "@/components/layout/storefront-header";
import { ClosureBanner } from "@/components/layout/closure-banner";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <ClosureBanner />
      <StorefrontHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter />
    </>
  );
}
