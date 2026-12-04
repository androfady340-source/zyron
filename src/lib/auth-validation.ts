export type AuthMode = "signin" | "signup";
export type AuthFields = { displayName?: string; email: string; password: string };
export type AuthErrors = Partial<Record<"displayName" | "email" | "password", string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuth(mode: AuthMode, f: AuthFields): AuthErrors {
  const errors: AuthErrors = {};
  const email = f.email.trim();
  if (mode === "signup") {
    const name = (f.displayName ?? "").trim();
    if (!name) errors.displayName = "Enter your name.";
    else if (name.length > 80) errors.displayName = "Keep your name under 80 characters.";
  }
  if (!email) errors.email = "Enter your email.";
  else if (!EMAIL_RE.test(email)) errors.email = "Enter a valid email address.";
  if (!f.password) errors.password = "Enter your password.";
  else if (mode === "signup" && f.password.length < 8) errors.password = "Use at least 8 characters.";
  else if (mode === "signup" && f.password.length > 72) errors.password = "Use 72 characters or fewer.";
  return errors;
}

export function friendlyAuthError(message: string | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match an account.";
  if (m.includes("already registered") || m.includes("already exists")) return "An account with this email already exists. Sign in instead.";
  if (m.includes("email not confirmed")) return "This account's email isn't confirmed yet. Check your inbox for the confirmation link.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("password")) return "That password isn't accepted. Try a longer, less common one.";
  if (m.includes("fetch") || m.includes("network")) return "Couldn't reach the account service. Check your connection and try again.";
  return "Something went wrong. Please try again.";
}
