// PENGAWAL OFFICE: pastikan admin sudah log masuk dan ada kebenaran untuk halaman itu.

"use client";

import { createContext, useContext, useEffect, useState, useRef } from "react";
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
  "/office/orders",
  "/office/payments",
  "/office/facility-bookings",
  "/office/products",
  "/office/chat",
  "/office/reviews",
  "/office/designs",
  "/office/settings",
  // Printing an order (the Print buttons on the order page).
  "/print/orders",
];

const AdminRoleContext = createContext<AdminRole | null>(null);

/** Role of the signed-in office user, as checked by AdminGuard (null outside the office). Display only: the server checks every request. */
// HOOK: useAdminRole - peranan staf yang log masuk, untuk menyembunyikan butang yang hanya untuk Admin.
export const useAdminRole = () => useContext(AdminRoleContext);

/** The admin id inside a sign-in token (only to tell accounts apart; the server checks the token). */
/**
 * FUNGSI: tokenAdminId
 * APA: Baca adminId daripada token log masuk (bahagian tengah JWT, dikodkan base64).
 * KEGUNAAN: hanya untuk membezakan akaun antara tab; server tetap menyemak token sebenar.
 */
function tokenAdminId(token: string): number | null {
  try {
    const data = JSON.parse(atob((token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"))) as { adminId?: unknown };
    return typeof data.adminId === "number" ? data.adminId : null;
  } catch {
    return null;
  }
}

// Semak sama ada peranan admin boleh membuka halaman ini.
/**
 * FUNGSI: canAccessRoute
 * APA: Tentukan sama ada peranan boleh membuka halaman Office tertentu.
 *   ADMIN: semua halaman. SALES_ADMIN: hanya halaman dalam salesAdminRoutes (dashboard, orders, payments, facility-bookings,
 *   products, chat, reviews, designs, settings, cetak pesanan) dan sub-halamannya.
 * NOTA: ini hanya untuk paparan. Server menyemak peranan sekali lagi pada setiap permintaan (authorizeAdmin).
 */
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
/**
 * KOMPONEN: AdminGuard
 * APA: Pembungkus untuk SEMUA halaman Office. Ia memaparkan halaman hanya selepas sesi staf disahkan.
 * LANGKAH:
 *   1. Tiada adminToken dalam localStorage -> terus ke /admin/login.
 *   2. Tanya server GET /api/admin/me. 401 -> token tamat atau akaun dibuang -> buang token, ke halaman log masuk.
 *   3. Simpan profil terkini (termasuk peranan) dan maklumkan header (event admin-profile-updated).
 *   4. Peranan tidak dibenarkan untuk halaman ini -> paparkan "Access Denied".
 * JUGA: jika tab lain log masuk sebagai AKAUN LAIN, tab ini dimuat semula; jika tab lain log keluar,
 *   tab ini ke halaman log masuk. Log masuk semula dengan akaun yang sama tidak mengganggu tab ini.
 */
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

  return <AdminRoleContext.Provider value={admin.role}>{children}</AdminRoleContext.Provider>;
}
