"use client";
// Butang tukar tema (terang / gelap / ikut sistem).

import { useSyncExternalStore } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { isTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

// The saved theme is only known in the browser, so render a neutral icon on the server.
const subscribe = () => () => {};
const useMounted = () => useSyncExternalStore(subscribe, () => true, () => false);

/**
 * Light / Dark / System picker. `className` styles the trigger so it fits the
 * dark storefront header or the light office header. The choice is saved on the
 * signed-in account only (customer in the store, admin in the office).
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const current = mounted ? (theme ?? "system") : "system";
  const Icon = !mounted ? Sun : resolvedTheme === "dark" ? Moon : Sun;

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Change theme"
        title="Theme"
        className={cn(
          "inline-flex size-9 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        <Icon className="size-[18px]" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-[60]">
          <Menu.Popup className="min-w-36 rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-lg outline-none">
            <Menu.RadioGroup value={current} onValueChange={(value) => isTheme(value) && setTheme(value)}>
              {OPTIONS.map(({ value, label, icon: OptionIcon }) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  closeOnClick
                  className="flex cursor-default items-center gap-2 rounded-md px-2.5 py-2 outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                >
                  <OptionIcon className="size-4 text-muted-foreground" />
                  <span className="flex-1">{label}</span>
                  <Menu.RadioItemIndicator>
                    <Check className="size-4" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
