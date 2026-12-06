"use client";
// KAD MAKLUMAT SYARIKAT (untuk invois dan laman web).

import { useEffect, useState } from "react";
import { Building2, Loader2, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getCompanyDetails, saveCompanyDetails, type CompanyDetails } from "@/lib/api/admin-settings";

const EMPTY: CompanyDetails = { name: "Lakoh Sport", registrationNumber: "", address: "", phone: "", email: "", website: "", invoiceNote: "" };

/** Office › Settings: the company details printed on every new invoice. */
export function CompanyCard() {
  const [form, setForm] = useState<CompanyDetails | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    getCompanyDetails()
      .then((result) => setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(result.data).map(([key, value]) => [key, value ?? ""])) }))
      .catch((error) => {
        setForm(EMPTY);
        setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to load the company details" });
      });
  }, []);

  const field = (key: keyof CompanyDetails) => ({
    value: form?.[key] ?? "",
    disabled: saving,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => (current ? { ...current, [key]: event.target.value } : current)),
  });

  // Simpan maklumat syarikat.
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveCompanyDetails(form);
      setMessage({ ok: true, text: result.message });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to save" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-5" />
          Company details (invoices)
        </CardTitle>
        <p className="text-sm text-muted-foreground">Printed on the invoice each paid order gets. Invoices already issued keep the details they were issued with.</p>
      </CardHeader>
      <CardContent>
        {!form ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading...
          </p>
        ) : (
          <form className="space-y-4" onSubmit={save}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="company-name">Company name</Label>
                <Input id="company-name" required minLength={2} maxLength={120} {...field("name")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-reg">Registration no. (SSM)</Label>
                <Input id="company-reg" maxLength={60} placeholder="e.g. 202401012345 (1234567-X)" {...field("registrationNumber")} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-address">Address</Label>
              <textarea id="company-address" rows={3} maxLength={500} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" {...field("address")} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="company-phone">Phone</Label>
                <Input id="company-phone" maxLength={40} {...field("phone")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-email">Email</Label>
                <Input id="company-email" type="email" maxLength={191} {...field("email")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-website">Website</Label>
                <Input id="company-website" maxLength={191} placeholder="www.lakohsport.com" {...field("website")} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-note">Invoice note</Label>
              <textarea id="company-note" rows={2} maxLength={1000} placeholder="e.g. Thank you for your purchase! Exchanges within 7 days with the invoice." className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" {...field("invoiceNote")} />
            </div>
            {message && (
              <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-brand-strong" : "text-sm text-destructive"}>
                {message.text}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
              Save company details
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
