"use client";
// HALAMAN LOG MASUK ADMIN (Office).

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { loginAdmin } from "@/lib/api/admin-auth";
import { LOGIN_NOTICES } from "@/lib/login-handoff";
import { rememberTheme } from "@/lib/theme";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Label } from "@/components/ui/label";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address"),

  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

// Mesej hijau selepas kata laluan berjaya ditukar melalui pautan email.
function ResetNotice() {
  if (useSearchParams().get("notice") !== "reset") return null;
  const { title, body } = LOGIN_NOTICES.reset;
  return (
    <div role="status" className="mb-5 flex gap-2 rounded-md border border-brand-strong/40 bg-brand/10 px-4 py-3 text-sm">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-strong" />
      <p>
        <span className="font-semibold">{title}.</span> {body}
      </p>
    </div>
  );
}

export default function AdminLoginPage() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  // Bila borang dihantar: log masuk admin, simpan token dan pergi ke dashboard Office.
  const onSubmit = async (data: LoginForm) => {
    setServerError("");

    try {
      const result = await loginAdmin(data);

      // Keep admin authentication separate from customer authentication.
      localStorage.setItem("adminToken", result.data.token);
      localStorage.setItem(
        "admin",
        JSON.stringify(result.data.admin)
      );
      // This admin's own office theme (separate from any customer's).
      rememberTheme("admin", result.data.admin.id, result.data.admin.theme);

      router.replace("/office/dashboard");
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-stadium px-4 py-10">
      <Card className="w-full max-w-md shadow-2xl shadow-black/40">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex flex-col items-center gap-2">
            <BrandLogo tone="auto" priority className="h-16" />
            <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
              <ShieldCheck className="size-3.5" /> Office
            </span>
          </div>

          <div>
            <CardTitle className="text-2xl">
              Admin Sign In
            </CardTitle>

            <CardDescription className="mt-2">
              Sign in to manage Lakoh Sport.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <Suspense>
            <ResetNotice />
          </Suspense>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
          >
            {serverError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {serverError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Admin email</Label>

              <Input
                id="email"
                type="email"
                placeholder="Enter your admin email"
                autoComplete="username"
                autoFocus
                {...register("email")}
              />

              {errors.email && (
                <p className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/admin/forgot-password" className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Forgot password?
                </Link>
              </div>

              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="pr-10"
                  {...register("password")}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((value) => !value)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {errors.password && (
                <p className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign in as Admin"
              )}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            Restricted access for authorized administrators.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}