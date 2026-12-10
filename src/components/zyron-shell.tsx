import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BrainCircuit,
  CreditCard,
  Database,
  LogOut,
  Menu,
  Orbit,
  ShieldCheck,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

const navigationSections: { title: string; links: { label: string; to: string; icon: LucideIcon }[] }[] = [
  {
    title: "INTELLIGENCE",
    links: [
      { label: "Reality simulator", to: "/simulator", icon: BrainCircuit },\n      { label: "Reality simulator", to: "/simulator", icon: BrainCircuit },
      { label: "Data workspace", to: "/workspace", icon: Database },
      { label: "Plans & billing", to: "/billing", icon: CreditCard },
      { label: "Owner console", to: "/owner", icon: ShieldCheck },
    ],
  },
];

const pageTitles: Record<string, string> = {
  "/dashboard": "Executive overview",
  "/workspace": "Data workspace",
  "/simulator": "Business Reality Simulator",\n  "/simulator": "Business Reality Simulator",
  "/billing": "Plans & billing",
  "/owner": "Platform owner",
  "/analyst": "AI analyst",
  "/reports": "Reports & analytics",
};

export function ZyronShell({ children }: { children: ReactNode }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = useLocation({ select: (location) => location.pathname });
  const pageTitle = pageTitles[pathname] ?? "Workspace";

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border/70 bg-sidebar lg:flex">
        <BrandMark />
        <Navigation pathname={pathname} />
        <WorkspaceStamp />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/70 bg-background/95 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              {mobileNavOpen ? <X /> : <Menu />}
            </Button>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                ZYRON / WORKSPACE
              </p>
              <h1 className="text-sm font-semibold sm:text-base">{pageTitle}</h1>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <AccountMenu />
          </div>
        </header>

        {mobileNavOpen && (
          <div className="fixed inset-x-0 top-16 z-20 border-b border-border bg-sidebar px-4 py-4 shadow-xl lg:hidden">
            <Navigation pathname={pathname} onNavigate={() => setMobileNavOpen(false)} />
            <WorkspaceStamp />
          </div>
        )}

        <main className="flex-1 px-4 py-6 sm:px-7 sm:py-8 xl:px-10">
          <div key={pathname} className="animate-page-in mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

function BrandMark() {
  return (
    <div className="flex h-20 items-center gap-3 border-b border-border/70 px-6">
      <div className="grid size-9 place-items-center rounded-md border border-electric/40 bg-electric/10 text-electric">
        <Orbit className="size-5" strokeWidth={1.7} />
      </div>
      <div>
        <Link to="/" className="text-[15px] font-bold tracking-[0.08em] text-foreground">
          ZYRON
        </Link>
        <p className="text-[10px] text-muted-foreground">Intelligence Beyond Data</p>
      </div>
    </div>
  );
}

function Navigation({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
      if (active) setIsOwner((roles ?? []).some((item) => item.role === "platform_owner"));
    });
    return () => { active = false; };
  }, []);
  return (
    <nav aria-label="Product navigation" className="flex-1 px-3 py-6">
      {navigationSections.map((section) => (
        <div key={section.title} className="mb-7">
          <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground">
            {section.title}
          </p>
          <div className="space-y-1">
            {section.links.map(({ label, to, icon: Icon }) => {
              if (to === "/owner" && !isOwner) return null;
              const active = pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`group flex h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors ${
                    active
                      ? "bg-electric/12 font-medium text-electric"
                      : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                  }`}
                >
                  <Icon className={`size-[17px] ${active ? "text-electric" : "text-muted-foreground"}`} strokeWidth={1.8} />
                  <span>{label}</span>
                  {active && <span className="ml-auto h-4 w-0.5 rounded-full bg-electric" />}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function WorkspaceStamp() {
  return (
    <div className="border-t border-border/70 p-4">
      <div className="flex items-center gap-3 rounded-md border border-border/70 bg-background/50 px-3 py-3">
        <div className="grid size-8 place-items-center rounded-md bg-violet/15 text-violet">
          <Activity className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium">ZYRON workspace</p>
          <p className="truncate text-[10px] text-muted-foreground">Decision intelligence</p>
        </div>
      </div>
    </div>
  );
}
function AccountMenu() {
  const [name, setName] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      const user = data.user;
      if (!user || !active) return;
      const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
      if (active) setName(profile?.display_name || user.email || "");
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      {name && <span className="hidden max-w-[160px] truncate text-xs text-muted-foreground md:inline" data-testid="account-name">{name}</span>}
      <Button variant="outline" size="sm" onClick={handleSignOut} disabled={signingOut} aria-label="Sign out">
        <LogOut className="size-4" />
        <span className="hidden sm:inline">{signingOut ? "Signing out…" : "Sign out"}</span>
      </Button>
    </div>
  );
}
