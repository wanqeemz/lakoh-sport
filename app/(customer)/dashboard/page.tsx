
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Shirt,
} from "lucide-react";

export default function CustomerDashboardPage() {
  return (
    <div className="flex items-center justify-between gap-4">
  <div>
    <h1 className="text-2xl font-bold">
      Dashboard
    </h1>

    <p className="text-muted-foreground">
      Welcome to your Lakoh Sport account.
    </p>
  </div>

  <Button >
    <Link href="/"> Shop Now </Link>
  </Button>
</div>
  );
}