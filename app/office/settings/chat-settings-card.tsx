"use client";
// KAD TETAPAN CHAT: nombor WhatsApp, waktu balas dan mesej sambutan.

import { useEffect, useState } from "react";
import { Loader2, MessageCircle, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAdminChatSettings, saveChatSettings, whatsappLink } from "@/lib/api/chat";

/** Office > Settings: the store chat box (reply hours, greeting) and the WhatsApp number for the hand-off. */
export function ChatSettingsCard() {
  const [form, setForm] = useState({ whatsappNumber: "", replyHours: "", welcome: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    getAdminChatSettings()
      .then((settings) => setForm({ whatsappNumber: settings.whatsappNumber ?? "", replyHours: settings.replyHours, welcome: settings.welcome }))
      .catch((error) => setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to load chat settings" }))
      .finally(() => setLoading(false));
  }, []);

  // Simpan tetapan chat.
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const saved = await saveChatSettings(form);
      setForm({ whatsappNumber: saved.whatsappNumber ?? "", replyHours: saved.replyHours, welcome: saved.welcome });
      setMessage({ ok: true, text: "Chat settings saved." });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Unable to save chat settings" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageCircle className="size-5" /> Chat &amp; WhatsApp
        </CardTitle>
        <p className="text-sm text-muted-foreground">The &quot;Chat with us&quot; box on the store. Replies are made in Office › Messages.</p>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </p>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="chat-whatsapp">WhatsApp number</Label>
              <Input
                id="chat-whatsapp"
                inputMode="tel"
                placeholder="60123456789 (with country code)"
                value={form.whatsappNumber}
                onChange={(event) => setForm((current) => ({ ...current, whatsappNumber: event.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Shows &quot;Continue on WhatsApp&quot; in the chat box. Leave empty to hide it.
                {form.whatsappNumber.replace(/\D/g, "").length >= 9 && (
                  <>
                    {" "}
                    <a href={whatsappLink(form.whatsappNumber, "Test from Lakoh Sport office")} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                      Test link
                    </a>
                  </>
                )}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="chat-hours">Reply hours</Label>
              <Input id="chat-hours" required maxLength={120} value={form.replyHours} onChange={(event) => setForm((current) => ({ ...current, replyHours: event.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="chat-welcome">Greeting</Label>
              <textarea
                id="chat-welcome"
                required
                rows={2}
                maxLength={300}
                value={form.welcome}
                onChange={(event) => setForm((current) => ({ ...current, welcome: event.target.value }))}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            {message && (
              <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
                {message.text}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
              Save
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
