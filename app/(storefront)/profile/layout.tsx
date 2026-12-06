// Susun atur profil: menu sisi akaun untuk semua halaman profil.
import { AccountShell } from "@/components/account/account-shell";

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
