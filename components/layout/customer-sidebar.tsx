"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  Shirt,
  Settings,
} from "lucide-react";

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
    url: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Products",
    url: "/products",
    icon: Package,
  },
  {
    title: "My Orders",
    url: "/orders",
    icon: ShoppingCart,
  },
  {
    title: "Customers",
    url: "/customers",
    icon: Users,
  },
  {
    title: "Jerseys",
    url: "/jerseys",
    icon: Shirt,
  },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings,
  },
];

export function AppSidebar() {
    
  const pathname = usePathname();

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

      <div className="flex h-12 items-center gap-2 px-4">
        {/* Logo */}
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Shirt className="size-5" />
        </div>

        {/* Brand */}
        <div className="min-w-0 group-data-[collapsible=icon]:hidden">
          <h1 className="truncate text-sm font-semibold">
            Lakoh Sport
          </h1>

          <p className="truncate text-xs text-muted-foreground">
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
              {menuItems.map((item) => {
                const isActive = pathname === item.url;

                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      isActive={isActive}
                      className="h-10 px-3"
                    >
                      <Link
                        href={item.url}
                        className="flex items-center gap-3"
                      >
                        <item.icon className="size-4" />

                        <span>{item.title}</span>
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