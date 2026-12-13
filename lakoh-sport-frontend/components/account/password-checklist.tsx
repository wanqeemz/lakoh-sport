"use client";
// Senarai semak peraturan kata laluan (tanda betul apabila dipenuhi).

import { Check, X } from "lucide-react";

import { PASSWORD_RULES } from "@/lib/password-policy";
import { cn } from "@/lib/utils";

/** Live list of the password rules, ticking each one off as it is met. */
export function PasswordChecklist({ password, className }: { password: string; className?: string }) {
  return (
    <ul className={cn("grid gap-1 text-xs sm:grid-cols-2", className)} aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = password.length > 0 && rule.test(password);
        return (
          <li key={rule.label} className={cn("flex items-center gap-1.5", met ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
            {met ? <Check className="size-3.5 shrink-0" /> : <X className="size-3.5 shrink-0 opacity-60" />}
            <span>{rule.label}</span>
            <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
