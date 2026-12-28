// OFFICE - BAYARAN: senarai bayaran dan sahkan bayaran manual.

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  Wallet,
} from "lucide-react";

import {
  confirmPayment,
  getPayments,
  type PaymentRecord,
  type PaymentStatus,
} from "@/lib/api/payments";

import { useAdminRole } from "@/components/auth/admin-guard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { methodLabel } from "@/components/payments/payment-methods";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function formatCurrency(amount: string | number) {
  return new Intl.NumberFormat("en-MY", {
    style: "currency",
    currency: "MYR",
  }).format(Number(amount));
}

function formatDate(date: string | null) {
  if (!date) return "—";

  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

function StatusBadge({ status }: { status: PaymentStatus }) {
  const variants: Record<
    PaymentStatus,
    "default" | "secondary" | "destructive" | "outline"
  > = {
    PAID: "default",
    UNPAID: "secondary",
    FAILED: "destructive",
    REFUNDED: "outline",
  };

  return (
    <Badge variant={variants[status]}>
      {status}
    </Badge>
  );
}

// Komponen utama halaman bayaran.
export default function PaymentsPage() {
  // Sales Admins can check payments; only Admins confirm a bank transfer.
  const canConfirm = useAdminRole() === "ADMIN";
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmingId, setConfirmingId] = useState<number | null>(
    null
  );
  const [refreshKey, setRefreshKey] = useState(0);

  // Muat senarai bayaran.
  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("adminToken");

      if (!token) {
        throw new Error(
          "Admin token not found. Please sign in again."
        );
      }

      const result = await getPayments(token);

      if (!Array.isArray(result.data)) {
        throw new Error(
          "Unexpected payment response from the server."
        );
      }

      setPayments(result.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load payments."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data from the API
    void loadPayments();
  }, [loadPayments, refreshKey]);

  // Sahkan satu bayaran.
  async function handleConfirm(paymentId: number) {
    setConfirmingId(paymentId);
    setError("");
    setNotice("");

    try {
      const token = localStorage.getItem("adminToken");

      if (!token) {
        throw new Error(
          "Admin token not found. Please sign in again."
        );
      }

      const result = await confirmPayment(token, paymentId);

      setNotice(result.message || "Payment confirmed successfully.");

      // Reload to show the latest payment and order status.
      await loadPayments();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to confirm payment."
      );
    } finally {
      setConfirmingId(null);
    }
  }

  const paidPayments = payments.filter(
    (payment) => payment.status === "PAID"
  );

  const unpaidPayments = payments.filter(
    (payment) => payment.status === "UNPAID"
  );

  const totalPaid = paidPayments.reduce(
    (total, payment) => total + Number(payment.amount),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Payment Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review payment records and verify bank transfers.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-green-600/20 bg-green-600/5 p-4 text-sm"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Payments
            </CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {payments.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              All payment records
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Awaiting Confirmation
            </CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {unpaidPayments.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Unpaid payment records
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Confirmed
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(totalPaid)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sum of paid payment records
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payment Records</CardTitle>
          <p className="text-sm text-muted-foreground">
            {payments.length} record(s)
          </p>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading payments...
            </div>
          ) : payments.length === 0 ? (
            <div className="py-12 text-center">
              <CreditCard className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <p className="font-medium">No payments found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Payment records will appear here when created.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Payment ID</TableHead>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="font-medium">
                        #{payment.id}
                      </TableCell>

                      <TableCell>
                        #{payment.orderId}
                      </TableCell>

                      <TableCell>
                        <div className="min-w-32">
                          <p className="font-medium">
                            {payment.order?.customer?.name || "—"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {payment.order?.customer?.email || ""}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell>
                        {payment.provider === "MANUAL_BANK_TRANSFER"
                          ? "Bank transfer"
                          : payment.provider === "STRIPE"
                            ? `Stripe${payment.method ? ` · ${methodLabel(payment.method)}` : ""}`
                            : payment.provider === "BILLPLZ_SANDBOX"
                              ? "Billplz (old)"
                              : payment.provider}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        {formatCurrency(payment.amount)}
                      </TableCell>

                      <TableCell>
                        <StatusBadge status={payment.status} />
                      </TableCell>

                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDate(payment.createdAt)}
                      </TableCell>

                      <TableCell className="text-right">
                        {canConfirm &&
                        payment.status === "UNPAID" && payment.provider === "MANUAL_BANK_TRANSFER" ? (
                          <AlertDialog>
                            <AlertDialogTrigger>
                              <Button
                                size="sm"
                                disabled={confirmingId !== null}
                              >
                                {confirmingId === payment.id ? (
                                  <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Confirming
                                  </>
                                ) : (
                                  "Confirm Payment"
                                )}
                              </Button>
                            </AlertDialogTrigger>

                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Confirm bank transfer?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will mark payment #{payment.id} for
                                  order #{payment.orderId} as PAID. Only
                                  proceed after verifying the funds have
                                  arrived in the bank account.
                                </AlertDialogDescription>
                              </AlertDialogHeader>

                              <AlertDialogFooter>
                                <AlertDialogCancel>
                                  Cancel
                                </AlertDialogCancel>

                                <AlertDialogAction
                                  disabled={confirmingId !== null}
                                  onClick={() => {
                                    void handleConfirm(payment.id);
                                  }}
                                >
                                  Confirm as Paid
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {payment.status === "PAID"
                              ? `Paid ${formatDate(payment.paidAt)}`
                              : "No action"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
