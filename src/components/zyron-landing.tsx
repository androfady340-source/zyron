import { ArrowRight, Orbit, Sparkles } from "lucide-react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
const ZyronGlobe = lazy(() => import("@/components/zyron/globe"));
export function ZyronLanding() {
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cleanup = () => {}, cancelled = false;
    void (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        gsap.from("[data-hero]", { y: 28, opacity: 0, duration: 1, stagger: 0.12, ease: "power3.out" });
        gsap.from("[data-feature]", { y: 32, opacity: 0, duration: 0.8, stagger: 0.12, ease: "power3.out", scrollTrigger: { trigger: "[data-features]", start: "top 82%" } });
      }, root);
      cleanup = () => ctx.revert();
    })();
    return () => { cancelled = true; cleanup(); };
  }, []);
  return <main ref={rootRef} className="min-h-screen overflow-hidden bg-background text-foreground">
    <header className="absolute inset-x-0 top-0 z-30 border-b border-border/40 bg-background/30 backdrop-blur-md"><div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:px-8">
      <Link to="/" className="flex items-center gap-3" aria-label="ZYRON home"><span className="grid size-9 place-items-center rounded-md border border-electric/40 bg-electric/10 text-electric"><Orbit className="size-5" strokeWidth={1.7} /></span><span className="font-display text-sm font-bold tracking-[0.1em]">ZYRON</span></Link>
      <nav className="hidden items-center gap-7 md:flex"><a href="#platform" className="text-sm text-muted-foreground hover:text-foreground">Platform</a><a href="#how-it-works" className="text-sm text-muted-foreground hover:text-foreground">How it works</a></nav>
      <div className="flex items-center gap-2"><Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex"><Link to="/auth">Sign in</Link></Button><Button size="sm" asChild className="bg-electric text-primary-foreground hover:bg-electric/90"><Link to="/auth">Get started <ArrowRight className="size-4" /></Link></Button></div>
    </div></header>
    <section className="relative isolate flex min-h-[92svh] items-center pt-24"><div aria-hidden className="pointer-events-none absolute inset-0 -z-20 bg-hero-glow" /><div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-grid-fade opacity-40" />
      <div data-hero className="absolute inset-y-0 right-[-20%] -z-10 w-[120%] sm:right-[-12%] sm:w-[85%] lg:right-[-8%] lg:w-[72%]"><ClientOnly fallback={null}><Suspense fallback={null}><ZyronGlobe className="size-full" /></Suspense></ClientOnly></div>
      <div className="mx-auto w-full max-w-[1440px] px-5 py-20 sm:px-8"><div className="max-w-2xl">
        <div data-hero><Badge variant="outline" className="mb-6 gap-2 border-electric/30 bg-electric/10 px-3 py-1.5 text-electric"><Sparkles className="size-3.5" /> Business decision platform</Badge></div>
        <h1 data-hero className="font-display text-6xl font-semibold leading-[0.98] tracking-tight sm:text-7xl lg:text-8xl">Make your next move <span className="text-gradient-zyron">with clarity.</span></h1>
        <p data-hero className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Build a practical picture of your business, test different operating scenarios, and understand the trade-offs before making a decision.</p>
        <div data-hero className="mt-8 flex flex-wrap items-center gap-3"><Button size="lg" asChild className="bg-electric text-primary-foreground shadow-glow hover:bg-electric/90"><Link to="/auth">Open ZYRON <ArrowRight className="size-4" /></Link></Button><Button size="lg" variant="outline" asChild className="bg-background/40 backdrop-blur"><a href="#platform">Explore the platform</a></Button></div>
        <p data-hero className="mt-4 text-xs text-muted-foreground">No sample accounts or pre-filled business figures.</p>
      </div></div>
    </section>
    <section id="platform" data-features className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 sm:py-28"><div className="max-w-2xl"><p className="font-mono text-xs tracking-[0.2em] text-cyan">THE PLATFORM</p><h2 className="mt-3 font-display text-3xl font-semibold sm:text-5xl">A focused space for better business decisions.</h2><p className="mt-4 text-muted-foreground">Only the tools you need to model your business and keep your decisions organized.</p></div>
      <div className="mt-12 grid gap-4 md:grid-cols-3"><Feature title="Model your baseline" detail="Enter your own revenue, operating costs, and available cash. Nothing is pre-filled." index="01" /><Feature title="Compare scenarios" detail="See how different assumptions can change your operating position over time." index="02" /><Feature title="Keep your work" detail="Save your scenarios privately and return to them whenever you need." index="03" /></div>
    </section>
    <section id="how-it-works" className="border-y border-border/70 bg-sidebar/50"><div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-16 sm:px-8 md:grid-cols-[1fr_auto] md:items-center"><div><p className="font-mono text-xs tracking-[0.2em] text-cyan">GET STARTED</p><h2 className="mt-3 font-display text-3xl font-semibold">Your business. Your numbers. Your decisions.</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Create an account, choose a plan, and start building scenarios with your own figures.</p></div><Button size="lg" asChild className="bg-electric text-primary-foreground hover:bg-electric/90"><Link to="/auth">Create your account <ArrowRight className="size-4" /></Link></Button></div></section>
    <footer className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-muted-foreground sm:px-8"><p>ZYRON · Business Decision Platform</p><p>Built for clearer decisions.</p></footer>
  </main>;
}
function Feature({ title, detail, index }: { title: string; detail: string; index: string }) { return <article data-feature className="rounded-lg border border-border/70 bg-card/70 p-6"><p className="font-mono text-xs text-cyan">{index}</p><h3 className="mt-5 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p></article>; }
