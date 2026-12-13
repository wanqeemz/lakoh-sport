// SUSUN ATUR AKAR (root layout) untuk seluruh laman web: fon, tema, PWA, toast dan metadata SEO.
import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toast";
import { ThemeProvider } from "@/components/theme-provider";
import { THEME_SCRIPT } from "@/lib/theme";
import { INSTALL_SCRIPT, SW_REGISTER_SCRIPT } from "@/lib/pwa";
import { PwaProvider } from "@/components/pwa/pwa-client";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { SITE_URL } from "@/lib/site";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

// Condensed sporty face for headings.
const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Tajuk, penerangan dan ikon laman web (SEO).
export const metadata: Metadata = {
  // Share previews and canonical links use the live address (NEXT_PUBLIC_SITE_URL).
  metadataBase: new URL(SITE_URL),
  title: "Lakoh Sport",
  description: "Shop jerseys, design your own team kit in 3D, and book a football pitch with Lakoh Sport.",
  applicationName: "Lakoh Sport",
  // Installed on iPhone/iPad (Share › Add to Home Screen): opens full screen with this name.
  appleWebApp: { capable: true, title: "Lakoh Sport", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    siteName: "Lakoh Sport",
    title: "Lakoh Sport",
    description: "Shop jerseys, design your own team kit in 3D, and book a football pitch with Lakoh Sport.",
    images: ["/icons/icon-512.png"],
  },
};

// Browser bar and installed app colour (brand navy, as in the app icon).
export const viewport: Viewport = {
  themeColor: "#0b1220",
};

// Kerangka HTML yang membalut setiap halaman.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={cn("h-full", "antialiased", inter.variable, display.variable, geistMono.variable, "font-sans")}>
      <head>
        {/* The signed-in account's own theme (customer in the store, admin in the office), before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
        {/* Service worker (PWA) in production builds; `next dev` changes files all the time. */}
        {process.env.NODE_ENV === "production" && <script dangerouslySetInnerHTML={{ __html: SW_REGISTER_SCRIPT }} />}
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          {/* Smooth scrolling and entrance animations on every page (store, sign-in, office). */}
          <SmoothScroll>{children}</SmoothScroll>
          <Toaster />
          <PwaProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}
