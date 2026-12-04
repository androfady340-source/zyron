import { ArrowDownRight, ArrowRight, ArrowUpRight, Orbit, Sparkles } from "lucide-react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RevenueTrend } from "@/components/zyron-charts";

const metrics = [
  { label: "Gross revenue", value: "$2.84M", change: "+18.4%" },
  { label: "Active customers", value: "42,891", change: "+8.2%" },
  { label: "Average order", value: "$116.40", change: "+3.1%" },
];

const ZyronGlobe = lazy(() => import("@/components/zyron/globe"));

const stats = [
  { value: "128", label: "Signals unified", suffix: "" },
  { value: "4.2", label: "Hours saved weekly", suffix: "h" },
  { value: "99.9", label: "Model confidence target", suffix: "%" },
];

export function ZyronLanding() {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cleanup = () => {};
    let cancelled = false;
    void (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const intro = gsap.timeline({ defaults: { ease: "expo.out", duration: 1.2 } });
        intro
          .from("[data-anim=hero-line]", { yPercent: 110, opacity: 0, stagger: 0.12 })
          .from("[data-anim=hero-fade]", { y: 24, opacity: 0, stagger: 0.08 }, "-=0.9")
          .from("[data-anim=globe]", { scale: 0.82, opacity: 0, duration: 1.8 }, 0.1);

        gsap.utils.toArray<HTMLElement>("[data-anim=reveal]").forEach((el) => {
          gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 85%" } });
        });

        gsap.from("[data-anim=preview]", {
          rotateX: 18, y: 80, scale: 0.94, opacity: 0.2, transformPerspective: 1400, ease: "none",
          scrollTrigger: { trigger: "[data-anim=preview]", start: "top 95%", end: "top 35%", scrub: 0.6 },
        });

        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el) => {
          const target = Number(el.dataset["count"] ?? 0);
          const decimals = (el.dataset["count"] ?? "").includes(".") ? 1 : 0;
          const obj = { v: 0 };
          gsap.to(obj, {
            v: target, duration: 1.6, ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 90%" },
            onUpdate: () => { el.textContent = obj.v.toFixed(decimals); },
          });
        });

        gsap.from("[data-anim=cap]", { y: 30, opacity: 0, stagger: 0.12, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: "[data-anim=caps]", start: "top 85%" } });
      }, root);
      cleanup = () => ctx.revert();
    })();
    return () => { cancelled = true; cleanup(); };
  }, []);

  const onTilt = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  return (
    <main ref={rootRef} className="min-h-screen overflow-hidden bg-background text-foreground">

      <header className="absolute inset-x-0 top-0 z-30 border-b border-border/40 bg-background/30 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="ZYRON home">
            <span className="grid size-9 place-items-center rounded-md border border-electric/40 bg-electric/10 text-electric">
              <Orbit className="size-5" strokeWidth={1.7} />
            </span>
            <span className="font-display text-sm font-bold tracking-[0.1em]">ZYRON</span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex">
            <a href="#platform" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Platform</a>
            <a href="#preview" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Preview</a>
            <span className="rounded-full border border-border/70 px-3 py-1 text-[11px] text-muted-foreground">DEMO ENVIRONMENT</span>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/auth">Sign in</Link>
            </Button>
            <Button size="sm" asChild className="bg-electric text-primary-foreground hover:bg-electric/90">
              <Link to="/dashboard">
                Explore workspace <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <section data-anim="hero" className="relative isolate flex min-h-[100svh] items-center pt-[72px]">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 bg-hero-glow" />
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-grid-fade opacity-40" />
        <div data-anim="globe" className="absolute inset-y-0 right-[-20%] -z-10 w-[120%] sm:right-[-12%] sm:w-[85%] lg:right-[-8%] lg:w-[72%]">
          <ClientOnly fallback={null}>
            <Suspense fallback={null}>
              <ZyronGlobe className="size-full" />
            </Suspense>
          </ClientOnly>
        </div>
        <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8">
          <div className="max-w-2xl">
            <div data-anim="hero-fade">
              <Badge variant="outline" className="mb-6 gap-2 border-electric/30 bg-electric/10 px-3 py-1.5 text-electric backdrop-blur">
                <Sparkles className="size-3.5" />
                Autonomous business intelligence
              </Badge>
            </div>
            <h1 className="font-display text-6xl font-semibold leading-[0.95] tracking-tight sm:text-7xl lg:text-8xl">
              <span className="block overflow-hidden"><span data-anim="hero-line" className="block">ZYRON</span></span>
              <span className="block overflow-hidden pb-2"><span data-anim="hero-line" className="block text-gradient-zyron">Intelligence</span></span>
              <span className="block overflow-hidden pb-2"><span data-anim="hero-line" className="block text-gradient-zyron">Beyond Data.</span></span>
            </h1>
            <p data-anim="hero-fade" className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              A clearer view of your business, from scattered signals to decisions you can stand behind.
            </p>
            <div data-anim="hero-fade" className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" asChild className="bg-electric text-primary-foreground shadow-glow hover:bg-electric/90">
                <Link to="/dashboard">
                  Explore the demo <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="bg-background/40 backdrop-blur">
                <Link to="/analyst">Meet the analyst <ArrowDownRight className="size-4" /></Link>
              </Button>
            </div>
            <p data-anim="hero-fade" className="mt-4 text-xs text-muted-foreground">No live data or AI connected</p>
          </div>
        </div>
        <div aria-hidden className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[10px] tracking-[0.3em] text-muted-foreground sm:flex">
          SCROLL
          <span className="h-10 w-px animate-scroll-cue bg-linear-to-b from-cyan to-transparent" />
        </div>
      </section>

      <section id="platform" className="mx-auto max-w-[1440px] px-5 pb-10 pt-16 sm:px-8 sm:pb-14 sm:pt-24">
        <div data-anim="reveal" className="grid gap-8 border-b border-border/60 pb-12 sm:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label}>
              <p className="font-display text-5xl font-semibold tabular-nums text-gradient-zyron">
                <span data-count={s.value}>{s.value}</span>{s.suffix}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{s.label} · illustrative</p>
            </div>
          ))}
        </div>
        <div data-anim="reveal" className="mt-14 max-w-2xl">
          <p className="font-mono text-xs tracking-[0.2em] text-cyan">THE WORKSPACE</p>
          <h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Every signal, one orbit.</h2>
          <p className="mt-3 text-muted-foreground">Dashboards, reports and an analyst interface, previewed here with clearly labeled sample data.</p>
        </div>

        <div id="preview" data-anim="preview" onPointerMove={onTilt} className="spotlight-card relative mt-12 overflow-hidden rounded-lg border border-border/80 bg-surface shadow-panel sm:mt-16">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-md border border-cyan/25 bg-cyan/10 text-cyan">
                <Orbit className="size-4" />
              </span>
              <div>
                <p className="text-sm font-medium">Executive overview</p>
                <p className="text-xs text-muted-foreground">Northstar sample workspace</p>
              </div>
            </div>
            <Badge variant="outline" className="border-cyan/30 bg-cyan/10 text-cyan">Illustrative data</Badge>
          </div>

          <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(220px,0.8fr)]">
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-xs text-muted-foreground">Gross revenue · sample values</p>
                  <p className="mt-1 font-display text-3xl font-semibold">$2.84M <span className="font-sans text-sm font-medium text-positive">+18.4%</span></p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-electric" />Revenue</span>
                  <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-violet" />Forecast</span>
                </div>
              </div>
              <RevenueTrend months={8} />
            </div>

            <div className="flex flex-col justify-between gap-3 border-t border-border/70 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Sample metrics</p>
                <div className="mt-3 divide-y divide-border/70">
                  {metrics.map((metric) => (
                    <div key={metric.label} className="flex items-center justify-between gap-3 py-3 first:pt-1">
                      <div>
                        <p className="text-xs text-muted-foreground">{metric.label}</p>
                        <p className="mt-1 text-lg font-semibold tabular-nums">{metric.value}</p>
                      </div>
                      <span className="flex items-center gap-1 text-xs font-medium text-positive">
                        <ArrowUpRight className="size-3.5" />{metric.change}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-electric hover:text-cyan">
                Open sample dashboard <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section data-anim="caps" className="border-y border-border/70 bg-sidebar/60">
        <div className="mx-auto grid max-w-[1440px] gap-px px-5 sm:grid-cols-3 sm:px-8">
          <Capability title="A unified view" detail="Bring business signals into one readable workspace." index="01" />
          <Capability title="Questions to clarity" detail="Explore the analyst interface without simulated answers." index="02" />
          <Capability title="Decisions in context" detail="Review dashboards and report layouts with sample data." index="03" />
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-muted-foreground sm:px-8">
        <p>ZYRON · Intelligence Beyond Data</p>
        <p>Preview experience · Sample data only</p>
      </footer>
    </main>
  );
}

function Capability({ title, detail, index }: { title: string; detail: string; index: string }) {
  return (
    <div data-anim="cap" className="flex gap-4 py-6 sm:px-5 sm:py-7 first:sm:pl-0 last:sm:pr-0">
      <span className="pt-0.5 font-mono text-xs text-cyan">{index}</span>
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1.5 max-w-xs text-sm leading-6 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}