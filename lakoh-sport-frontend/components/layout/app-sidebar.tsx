"use client";
// MENU SISI OFFICE: pautan ke semua halaman admin mengikut peranan.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  Shirt,
  Settings,
  CreditCard,
  CalendarDays,
  Trophy,
  MessageSquareQuote,
  Palette,
  MessagesSquare,
  TicketPercent
} from "lucide-react";
import { getChatWaiting } from "@/lib/api/chat";
import { NOTIFICATIONS_REFRESH_EVENT } from "@/lib/api/notifications";

import { BrandLogo } from "@/components/layout/brand-logo";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const menuItems = [
  {
    title: "Dashboard",
    url: "/office/dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "SALES_ADMIN"],
  },
  {
    title: "Payment",
    url: "/office/payments",
    icon: CreditCard,
    roles: ["ADMIN", "SALES_ADMIN"],
  },
  {
    title: "Products",
    url: "/office/products",
    icon: Package,
    roles: ["ADMIN","SALES_ADMIN"],
  },
  {
    title: "Orders",
    url: "/office/orders",
    icon: ShoppingCart,
    roles: ["ADMIN", "SALES_ADMIN"],
  },
  {
    title: "Customers",
    url: "/office/customers",
    icon: Users,
    roles: ["ADMIN"],
  },
  { title: "Messages", url: "/office/chat", icon: MessagesSquare, roles: ["ADMIN", "SALES_ADMIN"] },
  { title: "Facilities", url: "/office/facilities", icon: Trophy, roles: ["ADMIN"] },
  { title: "Facility Bookings", url: "/office/facility-bookings", icon: CalendarDays, roles: ["ADMIN", "SALES_ADMIN"] },
  { title: "Promo Codes", url: "/office/promo-codes", icon: TicketPercent, roles: ["ADMIN"] },
  { title: "Reviews", url: "/office/reviews", icon: MessageSquareQuote, roles: ["ADMIN", "SALES_ADMIN"] },
  { title: "Customer Designs", url: "/office/designs", icon: Palette, roles: ["ADMIN", "SALES_ADMIN"] },
  {
    title: "Settings",
    url: "/office/settings",
    icon: Settings,
    // A Sales Admin only sees their own profile and password there.
    roles: ["ADMIN", "SALES_ADMIN"],
  },
] satisfies {
  title: string;
  url: string;
  icon: typeof Shirt;
  roles: AdminRole[];
}[];

type AdminRole = "ADMIN" | "SALES_ADMIN";

// Komponen menu sisi.
/**
 * KOMPONEN: AppSidebar (MENU OFFICE)
 * Setiap item menu ada senarai roles. Menu ditapis ikut peranan staf yang log masuk:
 *   Admin nampak semua; Sales Admin hanya Dashboard, Products, Messages, Reviews, Customer Designs dan Settings.
 * Lencana nombor (contoh mesej belum dibaca) dikemas kini secara berkala.
 * NOTA: menyembunyikan menu hanya untuk kemudahan; server tetap menolak peranan yang salah (403).
 */
export function AppSidebar() {
    
  const pathname = usePathname();

  const router = useRouter();

const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
const [loading, setLoading] = useState(true);
// Conversations waiting for a reply (badge on Messages).
const [waiting, setWaiting] = useState(0);

useEffect(() => {
  if (!adminRole) return;
  const check = () => {
    if (document.visibilityState === "visible") getChatWaiting().then(setWaiting).catch(() => {});
  };
  check();
  const timer = window.setInterval(check, 20_000);
  window.addEventListener("focus", check);
  window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
    window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, check);
  };
}, [adminRole]);


useEffect(() => {
  const controller = new AbortController();

  // Muat profil admin untuk paparan nama dan peranan.
  // FUNGSI: loadAdminProfile - ambil profil staf (termasuk peranan) untuk menapis menu; tiada token -> ke log masuk.
  async function loadAdminProfile() {
    const token = localStorage.getItem("adminToken");

    if (!token) {
      router.replace("/admin/login");
      return;
    }

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL ??
        "http://localhost:5000";

      const response = await fetch(`${apiUrl}/api/admin/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to verify admin session");
      }

      const result = await response.json();

      if (
        !result.success ||
        !["ADMIN", "SALES_ADMIN"].includes(result.data?.role)
      ) {
        throw new Error("Invalid admin session");
      }

      if (!controller.signal.aborted) {
        setAdminRole(result.data.role as AdminRole);
      }
    } catch (error) {
      if (controller.signal.aborted) return;

      console.error("Admin profile verification failed:", error);

      setAdminRole(null);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }

  void loadAdminProfile();

  return () => controller.abort();
}, [router]);


  return (
    <Sidebar>
      {/* Logo / Brand */}
      {/* <div className="flex h-16 items-center border-b px-6">
        <div>
          <h1 className="text-lg font-bold">Lakoh Sport</h1>
          <p className="text-xs text-muted-foreground">
            Management System
          </p>
        </div>
      </div> */}

      <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-4">
        {/* Logo (runner icon when the sidebar is collapsed) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/icon.png" alt="Lakoh Sport" className="hidden size-8 shrink-0 rounded-md group-data-[collapsible=icon]:block" />
        <BrandLogo className="h-9 group-data-[collapsible=icon]:hidden" />

        {/* Brand */}
        <div className="min-w-0 border-l border-sidebar-border pl-2 group-data-[collapsible=icon]:hidden">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-sidebar-foreground/60">
            Management System
          </p>
        </div>
      </div>


      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 py-3">
            Menu
          </SidebarGroupLabel>

          <SidebarGroupContent>
            
            {/* to make an active clicked link */}
            <SidebarMenu>
              {!loading &&
  menuItems
    .filter(
      (item) =>
        adminRole !== null &&
        item.roles.some((role) => role === adminRole)
    )
    .map((item) => {
                const isActive = pathname === item.url || pathname.startsWith(`${item.url}/`);

                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      isActive={isActive}
                      className="h-10 px-3 data-active:bg-sidebar-primary data-active:font-semibold data-active:text-sidebar-primary-foreground"
                    >
                      <Link
                        href={item.url}
                        className="flex w-full items-center gap-3"
                      >
                        <item.icon className="size-4" />

                        <span>{item.title}</span>
                        {item.url === "/office/chat" && waiting > 0 && (
                          <span className={`ml-auto rounded-full px-1.5 py-px text-[11px] font-bold ${isActive ? "bg-ink text-brand" : "bg-brand text-brand-foreground"}`}>
                            {waiting > 99 ? "99+" : waiting}
                          </span>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}