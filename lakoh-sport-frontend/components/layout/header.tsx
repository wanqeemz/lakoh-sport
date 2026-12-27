"use client";
// HEADER OFFICE: tajuk, loceng notifikasi dan log keluar admin.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { forgetPushDevice } from "@/lib/push";

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role?: "ADMIN" | "SALES_ADMIN";
}

// Label under the name; an older stored profile without a role shows nothing rather than a wrong one.
const ROLE_LABEL = { ADMIN: "Administrator", SALES_ADMIN: "Sales Admin" } as const;

// Komponen header.
export function Header() {
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminUser | null>(null);

  useEffect(() => {
    const storedAdmin = localStorage.getItem("admin");

    if (storedAdmin) {
      try {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the signed-in admin lives in localStorage
        setAdmin(JSON.parse(storedAdmin) as AdminUser);
      } catch {
        localStorage.removeItem("admin");
      }
    }
  }, []);

  useEffect(() => {
    const updateProfile = () => {
      const stored = localStorage.getItem("admin");
      if (stored) {
        try { setAdmin(JSON.parse(stored) as AdminUser); } catch { /* Keep the current profile. */ }
      }
    };
    window.addEventListener("admin-profile-updated", updateProfile);
    return () => window.removeEventListener("admin-profile-updated", updateProfile);
  }, []);

  const handleLogout = () => {
    // This device stops getting office phone notifications (before the token goes).
    forgetPushDevice("admin");
    localStorage.removeItem("adminToken");
    localStorage.removeItem("admin");

    router.replace("/admin/login");
  };

  return (
    <header className="flex h-16 items-center justify-between border-b bg-background px-6">
      <div className="flex items-center gap-3">
        <SidebarTrigger aria-label="Toggle sidebar">
          <Menu className="h-5 w-5" />
        </SidebarTrigger>

        <Separator orientation="vertical" className="h-6" />

        <div>
          <h1 className="text-sm font-semibold">Lakoh Sport</h1>
          <p className="text-xs text-muted-foreground">
            Admin Dashboard
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium">
            Welcome, {admin?.name || "Admin"}
          </p>
          {admin?.role && (
            <p className="text-xs text-muted-foreground">
              {ROLE_LABEL[admin.role]}
            </p>
          )}
        </div>

        <Separator orientation="vertical" className="h-8" />

        <div className="flex items-center gap-2">
          <NotificationBell audience="admin" className="text-muted-foreground hover:bg-muted hover:text-foreground" />
          <ThemeToggle className="text-muted-foreground hover:bg-muted hover:text-foreground" />
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
            <User className="h-4 w-4" />
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
            className="text-muted-foreground hover:text-destructive"
          >
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </header>
  );
}