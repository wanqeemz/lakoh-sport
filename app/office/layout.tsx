// SUSUN ATUR OFFICE: menu sisi admin dan semakan log masuk admin untuk semua halaman /office.
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Header } from "@/components/layout/header";
import { AdminGuard } from "@/components/auth/admin-guard";
import { NumberInputHelper } from "@/components/office/number-input-helper";
import {
  SidebarProvider,
} from "@/components/ui/sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminGuard>
      {/* Kotak nombor: 0 hilang bila diklik, terus boleh taip. */}
      <NumberInputHelper />
      <SidebarProvider>
        <AppSidebar />

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <Header />

          <main className="flex-1 p-6">
            {children}
          </main>
        </div>
      </SidebarProvider>
    </AdminGuard>
  );
}