// Hantar pengguna ke halaman log masuk bersama mesej dan email yang diisi awal.
/**
 * Sends someone to the sign-in page after they create an account or reset
 * their password, so it is clear the step worked. The email is passed through
 * sessionStorage (not the URL) to fill in the sign-in form.
 */
export type LoginNotice = "created" | "reset";

const EMAIL_KEY = "lakoh:login-email";

export const LOGIN_NOTICES: Record<LoginNotice, { title: string; body: string }> = {
  created: { title: "Account created successfully", body: "Sign in with your email and password to continue." },
  reset: { title: "Password changed successfully", body: "Sign in with your new password." },
};

export function loginUrl(notice: LoginNotice, options: { email?: string; redirect?: string | null } = {}) {
  if (options.email) {
    try {
      sessionStorage.setItem(EMAIL_KEY, options.email);
    } catch {
      // Storage blocked: the form just starts empty.
    }
  }
  const params = new URLSearchParams({ notice });
  if (options.redirect) params.set("redirect", options.redirect);
  return `/login?${params}`;
}

/** Email left by loginUrl(), read once. */
export function takeLoginEmail(): string {
  try {
    const email = sessionStorage.getItem(EMAIL_KEY) ?? "";
    sessionStorage.removeItem(EMAIL_KEY);
    return email;
  } catch {
    return "";
  }
}

export const isLoginNotice = (value: string | null): value is LoginNotice => value === "created" || value === "reset";
