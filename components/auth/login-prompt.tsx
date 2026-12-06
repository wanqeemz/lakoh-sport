"use client";
// TETINGKAP 'SILA LOG MASUK' yang muncul apabila tindakan memerlukan akaun.

import Link from "next/link";
import { LogIn, UserPlus, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { closeLoginPrompt, useLoginPrompt } from "@/lib/login-gate";

/** Links to log in / sign up that bring the customer back to `redirect` afterwards. */
export function authLinks(redirect: string) {
  const query = `?redirect=${encodeURIComponent(redirect)}`;
  return { login: `/login${query}`, register: `/register${query}` };
}

/**
 * The "Log in / Sign up" prompt guests see when they try a customer-only
 * action (opened by requireLogin in lib/login-gate). Mounted once per store page.
 */
export function LoginPrompt() {
  const prompt = useLoginPrompt();
  const links = authLinks(prompt?.redirect ?? "/");

  return (
    <Dialog open={Boolean(prompt)} onOpenChange={(open) => !open && closeLoginPrompt()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="items-center text-center">
          <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-brand/15 text-brand-strong">
            <UserRound className="size-6" />
          </span>
          <DialogTitle className="text-lg">Log in to continue</DialogTitle>
          <DialogDescription>
            Log in or create a free account to {prompt?.reason ?? "continue"}. It only takes a minute.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Button variant="brand" size="lg" nativeButton={false} render={<Link href={links.login} onClick={closeLoginPrompt} />}>
            <LogIn className="size-4" /> Log in
          </Button>
          <Button variant="outline" size="lg" nativeButton={false} render={<Link href={links.register} onClick={closeLoginPrompt} />}>
            <UserPlus className="size-4" /> Sign up
          </Button>
          <Button variant="ghost" size="sm" onClick={closeLoginPrompt}>
            Not now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
