// PENGAWAL OFFICE: pastikan admin sudah log masuk dan ada kebenaran untuk halaman itu.

"use client";

import { useEffect, useState, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";

import { API_URL } from "@/lib/config";

interface AdminGuardProps {
  children: React.ReactNode;
}

type AdminRole = "ADMIN" | "SALES_ADMIN";

type AdminProfile = {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
};

// Same pages as the SALES_ADMIN items in the sidebar (app-sidebar.tsx) and the backend role checks.
const salesAdminRoutes = [
  "/office/dashboard",
  "/office/products",
  "/office/chat",
  "/office/reviews",
  "/office/designs",
  "/office/settings",
];

/** The admin id inside a sign-in token (only to tell accounts apart; the server checks the token). */
function tokenAdminId(token: string): number | null {
  try {
    const data = JSON.parse(atob((token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"))) as { adminId?: unknown };
    return typeof data.adminId === "number" ? data.adminId : null;
  } catch {
    return null;
  }
}

// Semak sama ada peranan admin boleh membuka halaman ini.
function canAccessRoute(
  role: AdminRole,
  pathname: string
): boolean {
  if (role === "ADMIN") {
    return true;
  }

  return salesAdminRoutes.some(
    (route) =>
      pathname === route ||
      pathname.startsWith(`${route}/`)
  );
}

// Jika token tiada / tidak sah, hantar ke halaman log masuk admin.
export function AdminGuard({ children }: AdminGuardProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Another tab signed in as someone else, or signed out: this tab would keep showing the old
  // account while sending the new one's requests, so start again from the current sign-in.
  // The same account signing in again (e.g. after its session ran out) leaves this tab and its unsaved work alone.
  const shownId = useRef<number | null>(null);
  useEffect(() => {
    shownId.current = admin?.id ?? null;
  }, [admin]);
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== null && event.key !== "adminToken") return;
      if (event.key !== null && event.oldValue === event.newValue) return;
      let token: string | null = null;
      try {
        token = localStorage.getItem("adminToken");
      } catch {}
      if (!token) return router.replace("/admin/login");
      if (shownId.current !== null && tokenAdminId(token) === shownId.current) return;
      window.location.reload();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();

    async function verifyAdmin() {
      setLoading(true);
      setAdmin(null);

      const token = localStorage.getItem("adminToken");

      if (!token) {
        router.replace("/admin/login");
        return;
      }

      try {
        const response = await fetch(`${API_URL}/api/admin/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 401) {
          localStorage.removeItem("adminToken");
          localStorage.removeItem("admin");

          router.replace("/admin/login");
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to verify admin session");
        }

        const result = await response.json();
        const profile = result.data as AdminProfile | undefined;

        if (
          !result.success ||
          !profile ||
          !Number.isInteger(profile.id) ||
          !["ADMIN", "SALES_ADMIN"].includes(profile.role)
        ) {
          localStorage.removeItem("adminToken");
          localStorage.removeItem("admin");

          router.replace("/admin/login");
          return;
        }

        if (controller.signal.aborted) return;

        localStorage.setItem("admin", JSON.stringify(profile));
        // The header shows the name and role from this fresh copy.
        window.dispatchEvent(new Event("admin-profile-updated"));
        setAdmin(profile);
      } catch (error) {
        if (controller.signal.aborted) return;

        console.error("Admin verification failed:", error);
        setAdmin(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void verifyAdmin();

    return () => controller.abort();
  }, [router]);

  if (loading || !admin) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        {loading ? (
          <Loader2
            className="h-6 w-6 animate-spin text-muted-foreground"
            aria-label="Verifying admin session"
          />
        ) : (
          <div role="alert" className="text-center text-sm text-destructive">
            Unable to verify your session. Please sign in again.
          </div>
        )}
      </div>
    );
  }

  if (!canAccessRoute(admin.role, pathname)) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <ShieldAlert className="h-10 w-10 text-destructive" />

        <h1 className="text-xl font-semibold">
          Access Denied
        </h1>

        <p className="max-w-md text-sm text-muted-foreground">
          Your account does not have permission to access this page.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
