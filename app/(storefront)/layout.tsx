import { SiteFooter } from "@/components/layout/site-footer";
import { StorefrontHeader } from "@/components/layout/storefront-header";
import { Suspense } from "react";
import { ClosureBanner } from "@/components/layout/closure-banner";
import { ChatWidget } from "@/components/chat/chat-widget";
import { LoginPrompt } from "@/components/auth/login-prompt";
import { SmoothScroll } from "@/components/motion/smooth-scroll";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SmoothScroll>
      <ClosureBanner />
      <StorefrontHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter />
      <Suspense fallback={null}>
        <ChatWidget />
      </Suspense>
      <LoginPrompt />
    </SmoothScroll>
  );
}
