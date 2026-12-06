"use client";
// HALAMAN DAFTAR AKAUN: isi butiran, kemudian sahkan kod 6 digit yang dihantar ke email.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { registerCustomer, verifyRegistration, type Verification } from "@/lib/api/auth";
import { passwordProblem } from "@/lib/password-policy";
import { completeLogin } from "@/lib/complete-login";
import { PasswordChecklist } from "@/components/account/password-checklist";
import { CodeStep } from "@/components/auth/code-step";
import { SocialButtons } from "@/components/auth/social-buttons";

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

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must not exceed 100 characters"),

  email: z
    .string()
    .trim()
    .email("Please enter a valid email address"),

  password: z.string().superRefine((value, ctx) => {
    const problem = passwordProblem(value);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  }),

  phone: z
    .string()
    .trim()
    .max(20, "Phone number must not exceed 20 characters")
    .optional(),
});

type RegisterForm = z.infer<typeof registerSchema>;

// Komponen utama halaman daftar.
export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  // Step 2: the 6-digit code emailed to confirm the address.
  const [verification, setVerification] = useState<Verification | null>(null);
  const [loginHref, setLoginHref] = useState("/login");
  useEffect(() => {
    const redirect = new URLSearchParams(window.location.search).get("redirect");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the URL once on the client
    if (redirect) setLoginHref(`/login?redirect=${encodeURIComponent(redirect)}`);
  }, []);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });
  const password = useWatch({ control, name: "password" }) ?? "";

  // Bila borang dihantar: backend semak data dan hantar kod ke email.
  const onSubmit = async (data: RegisterForm) => {
    setServerError("");

    try {
      // The account is created once the emailed code is entered.
      setVerification(await registerCustomer(data));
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
              Create your account
            </CardTitle>

            <CardDescription className="mt-2">
              Create an account to manage your jersey orders.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          {verification ? (
            <CodeStep
              verification={verification}
              title="Confirm your email"
              description="Enter the 6-digit code we sent to"
              verify={verifyRegistration}
              onDone={completeLogin}
              onBack={() => setVerification(null)}
            />
          ) : (
          <>
          <div className="mb-5">
            <SocialButtons onSignedIn={completeLogin} label="Sign up" />
          </div>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
          >
            {serverError && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {serverError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">
                Full name
              </Label>

              <Input
                id="name"
                autoComplete="name"
                {...register("name")}
              />

              {errors.name && (
                <p className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">
                Email
              </Label>

              <Input
                id="email"
                type="email"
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
              <Label htmlFor="phone">
                Phone number
              </Label>

              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                {...register("phone")}
              />

              {errors.phone && (
                <p className="text-sm text-destructive">
                  {errors.phone.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">
                Password
              </Label>

              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="e.g. Lakoh@2026"
                  autoComplete="new-password"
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

              <PasswordChecklist password={password} />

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
                  Creating account...
                </>
              ) : (
                "Create account"
              )}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link
                href={loginHref}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Sign in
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

