// Tema terang/gelap yang disimpan untuk setiap akaun.
import { z } from "zod";
import type { ThemePreference } from "../generated/prisma/client";

/**
 * Light / dark theme saved per account. The API speaks lowercase
 * ("light" | "dark" | "system"), the database stores the enum.
 */
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export const themeBodySchema = z.object({ theme: z.enum(THEMES) }).strict();

export const toTheme = (value: ThemePreference): Theme => value.toLowerCase() as Theme;
export const fromTheme = (value: Theme): ThemePreference => value.toUpperCase() as ThemePreference;
