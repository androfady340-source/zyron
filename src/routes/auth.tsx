import { useState, type FormEvent } from "react";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, KeyRound, Loader2, Orbit, ShieldCheck } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { friendlyAuthError, validateAuth, type AuthErrors } from "@/lib/auth-validation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Account Access — ZYRON" },
      { name: "description", content: "Sign in or create your ZYRON account." },
      { property: "og:title", content: "Account Access — ZYRON" },
      { property: "og:description", content: "Sign in or create your ZYRON business intelligence account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/dashboard" });
  },
  component: AuthPreviewPage,
});

function AuthPreviewPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AuthErrors>({});
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  function switchMode(next: "signin" | "signup") {
    setMode(next); setNotice(""); setError(""); setFieldErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const form = new FormData(event.currentTarget);
    const fields = {
      displayName: String(form.get("displayName") ?? ""),
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    };
    setNotice(""); setError("");
    const errors = validateAuth(mode, fields);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email: fields.email,
          password: fields.password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: fields.displayName.trim() } },
        });
        if (err) return setError(friendlyAuthError(err.message));
        // Existing confirmed emails come back with no identities instead of an error.
        if (data.user && data.user.identities?.length === 0) return setError(friendlyAuthError("already registered"));
        if (!data.session) return setNotice("Account created. Confirm your email from the link we sent, then sign in.");
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: fields.email, password: fields.password });
        if (err) return setError(friendlyAuthError(err.message));
      }
      navigate({ to: "/dashboard", replace: true });
    } catch (e) {
      setError(friendlyAuthError(e instanceof Error ? e.message : undefined));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.85fr)]">
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3" aria-label="Return to ZYRON home">
            <span className="grid size-9 place-items-center rounded-md border border-electric/40 bg-electric/10 text-electric"><Orbit className="size-5" /></span>
            <span className="font-display text-sm font-bold tracking-[0.1em]">ZYRON</span>
          </Link>
          <Button asChild variant="ghost" size="sm"><Link to="/"><ArrowLeft className="size-4" /> Home</Link></Button>
        </header>

        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-12">
          <Badge variant="outline" className="mb-5 w-fit border-cyan/30 bg-cyan/10 text-cyan">Secure account</Badge>
          <h1 className="font-display text-3xl font-semibold">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{mode === "signup" ? "Start with a personal profile for your ZYRON workspace." : "Sign in to continue to your ZYRON workspace."}</p>

          <div className="mt-7 grid grid-cols-2 border-b border-border/70" role="tablist" aria-label="Account access mode">
            <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => switchMode("signup")} className={`border-b-2 py-3 text-sm font-medium transition-colors ${mode === "signup" ? "border-electric text-electric" : "border-transparent text-muted-foreground hover:text-foreground"}`}>Create account</button>
            <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => switchMode("signin")} className={`border-b-2 py-3 text-sm font-medium transition-colors ${mode === "signin" ? "border-electric text-electric" : "border-transparent text-muted-foreground hover:text-foreground"}`}>Sign in</button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4" aria-busy={loading}>
            {mode === "signup" && (
              <div className="space-y-2">
                <Label htmlFor="display-name">Display name</Label>
                <Input id="display-name" name="displayName" autoComplete="name" placeholder="Your name" maxLength={80} aria-invalid={!!fieldErrors.displayName} disabled={loading} />
                {fieldErrors.displayName && <p className="text-xs text-destructive">{fieldErrors.displayName}</p>}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Work email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@company.com" aria-invalid={!!fieldErrors.email} disabled={loading} />
              {fieldErrors.email && <p className="text-xs text-destructive">{fieldErrors.email}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} aria-invalid={!!fieldErrors.password} disabled={loading} />
              {fieldErrors.password && <p className="text-xs text-destructive">{fieldErrors.password}</p>}
            </div>
            
            <Button type="submit" disabled={loading} className="mt-2 h-11 w-full bg-electric text-primary-foreground hover:bg-electric/90">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />} {loading ? (mode === "signup" ? "Creating account…" : "Signing in…") : (mode === "signup" ? "Create account" : "Sign in")}
            </Button>
          </form>

          {error && <p role="alert" className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="mt-4 rounded-md border border-cyan/30 bg-cyan/10 px-4 py-3 text-sm text-cyan">{notice}</p>}

          <div className="mt-6 flex gap-3 rounded-md border border-border/80 bg-card/60 p-4">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-cyan" />
            <p className="text-xs leading-5 text-muted-foreground">Your session stays signed in on this device until you sign out. Your profile and workspace are private to your account.</p>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground lg:text-left">ZYRON · Intelligence Beyond Data</p>
      </section>

      <aside className="relative hidden overflow-hidden border-l border-border/70 bg-sidebar p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-y-0 right-0 w-1 border-r border-cyan/10" />
        <div className="relative max-w-xl">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-cyan">INTELLIGENCE BEYOND DATA</p>
          <h2 className="mt-6 font-display text-4xl font-semibold leading-tight">A clear line from your data to what happens next.</h2>
          <p className="mt-4 max-w-lg text-sm leading-7 text-muted-foreground">Your account experience is designed for individual and company workspaces. Each account gets its own private workspace.</p>
        </div>
        <div className="relative space-y-4 border-t border-border/70 pt-6">
          <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Authentication service</span><span className="text-cyan">Connected</span></div>
          <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Profile storage</span><span className="text-cyan">Private to you</span></div>
          <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Workspace access</span><span className="text-cyan">Owner only</span></div>
        </div>
      </aside>
    </main>
  );
}