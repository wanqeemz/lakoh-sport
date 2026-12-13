"use client";
// HALAMAN LOG MASUK PELANGGAN: email + kata laluan, Google/Facebook, dan kod email (dua langkah).

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginCustomer, verifyLogin, type Verification } from "@/lib/api/auth";
import { completeLogin } from "@/lib/complete-login";
import { CodeStep } from "@/components/auth/code-step";
import { SocialButtons } from "@/components/auth/social-buttons";
import { isLoginNotice, LOGIN_NOTICES, takeLoginEmail } from "@/lib/login-handoff";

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

  password: z
    .string()
    .min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

/** Green "account created" / "password changed" message after register or reset. */
// Banner mesej (contoh: 'akaun berjaya dicipta, sila log masuk').
function LoginNoticeBanner() {
  const notice = useSearchParams().get("notice");
  if (!isLoginNotice(notice)) return null;
  const { title, body } = LOGIN_NOTICES[notice];
  return (
    <div role="status" className="flex items-start gap-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm">
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <div>
        <p className="font-semibold text-emerald-700 dark:text-emerald-300">{title}</p>
        <p className="text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}

// Komponen utama halaman log masuk.
export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  // Two-step sign-in: the emailed code is asked for after the password.
  const [verification, setVerification] = useState<Verification | null>(null);
  const [registerHref, setRegisterHref] = useState("/register");
  useEffect(() => {
    const redirect = new URLSearchParams(window.location.search).get("redirect");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the URL once on the client
    if (redirect) setRegisterHref(`/register?redirect=${encodeURIComponent(redirect)}`);
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  // Coming from register: fill in the new email and jump to the password box.
  useEffect(() => {
    const email = takeLoginEmail();
    if (!email) return;
    setValue("email", email);
    setFocus("password");
  }, [setValue, setFocus]);

  // Bila borang dihantar: log masuk, atau minta kod email jika dua langkah dihidupkan.
  const onSubmit = async (data: LoginForm) => {
    setServerError("");

    try {
      const result = await loginCustomer(data);
      if ("otpRequired" in result) {
        setVerification(result.verification);
        return;
      }
      completeLogin(result);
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
          <Link href="/" aria-label="Lakoh Sport home" className="mx-auto">
            <BrandLogo tone="auto" priority className="h-16" />
          </Link>

          <div>
            <CardTitle className="text-2xl">
              Welcome back
            </CardTitle>

            <CardDescription className="mt-2">
              Sign in to manage your jersey orders.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          {verification ? (
            <CodeStep
              verification={verification}
              title="Check your email"
              description="Two-step sign-in is on. We sent a 6-digit code to"
              verify={verifyLogin}
              onDone={completeLogin}
              onBack={() => setVerification(null)}
            />
          ) : (
          <>
          <div className="mb-5">
            <SocialButtons onSignedIn={completeLogin} />
          </div>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
          >
            <Suspense fallback={null}>
              <LoginNoticeBanner />
            </Suspense>

            {serverError && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {serverError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>

              <Input
                id="email"
                type="email"
                placeholder="Enter your email"
                autoComplete="email"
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
                <Link href="/forgot-password" className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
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
                    showPassword
                      ? "Hide password"
                      : "Show password"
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
                "Sign in"
              )}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link
                href={registerHref}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Create account
              </Link>
            </p>
          </form>
          </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}