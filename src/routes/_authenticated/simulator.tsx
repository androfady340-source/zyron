import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BrainCircuit, Calculator, Clock3, RefreshCw, Save, Sparkles, TrendingUp, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ZyronShell } from "@/components/zyron-shell";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/simulator")({
  head: () => ({ meta: [
    { title: "Business Reality Simulator — ZYRON" },
    { name: "description", content: "Pressure-test business decisions with transparent, assumption-led scenarios." },
  ] }),
  component: SimulatorPage,
});

type SimulationInputs = {
  companyName: string;
  monthlyRevenue: number;
  monthlyCosts: number;
  cashReserve: number;
  revenueChangePct: number;
  costChangePct: number;
  horizonMonths: number;
};
type Scenario = {
  id: string;
  name: string;
  description: string;
  revenueChangePct: number;
  costChangePct: number;
  monthlyRevenue: number;
  monthlyCosts: number;
  monthlyProfit: number;
  marginPct: number;
  horizonProfit: number;
  cashRunwayMonths: number | null;
};
type SavedSimulation = { id: string; name: string; inputs: Json; results: Json; created_at: string };

const initialInputs: SimulationInputs = {
  companyName: "My Company",
  monthlyRevenue: 100000,
  monthlyCosts: 75000,
  cashReserve: 250000,
  revenueChangePct: 8,
  costChangePct: 5,
  horizonMonths: 12,
};

function buildScenarios(input: SimulationInputs): Scenario[] {
  const definitions = [
    { id: "downside", name: "Downside", description: "Revenue grows 5 points less; costs rise 5 points more.", revenueOffset: -5, costOffset: 5 },
    { id: "expected", name: "Expected", description: "Uses your exact assumptions without extra adjustments.", revenueOffset: 0, costOffset: 0 },
    { id: "upside", name: "Upside", description: "Revenue grows 5 points more; costs rise 2 points less.", revenueOffset: 5, costOffset: -2 },
  ];
  return definitions.map((definition) => {
    const revenueChangePct = input.revenueChangePct + definition.revenueOffset;
    const costChangePct = input.costChangePct + definition.costOffset;
    const monthlyRevenue = Math.max(0, input.monthlyRevenue * (1 + revenueChangePct / 100));
    const monthlyCosts = Math.max(0, input.monthlyCosts * (1 + costChangePct / 100));
    const monthlyProfit = monthlyRevenue - monthlyCosts;
    return {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      revenueChangePct,
      costChangePct,
      monthlyRevenue,
      monthlyCosts,
      monthlyProfit,
      marginPct: monthlyRevenue > 0 ? monthlyProfit / monthlyRevenue * 100 : 0,
      horizonProfit: monthlyProfit * input.horizonMonths,
      cashRunwayMonths: monthlyProfit < 0 ? input.cashReserve / Math.abs(monthlyProfit) : null,
    };
  });
}

const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(value);
const number = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);

function SimulatorPage() {
  const [inputs, setInputs] = useState<SimulationInputs>(initialInputs);
  const [saved, setSaved] = useState<SavedSimulation[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [saving, setSaving] = useState(false);
  const [askingAI, setAskingAI] = useState(false);
  const [aiAnswer, setAiAnswer] = useState("");
  const [question, setQuestion] = useState("Which scenario is most resilient, and what assumptions should I validate before making this decision?");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const scenarios = useMemo(() => buildScenarios(inputs), [inputs]);
  const chartData = scenarios.map((scenario) => ({
    scenario: scenario.name,
    Revenue: Math.round(scenario.monthlyRevenue),
    Costs: Math.round(scenario.monthlyCosts),
  }));
  const expected = scenarios.find((scenario) => scenario.id === "expected")!;

  async function loadSaved() {
    setLoadingSaved(true);
    const { data, error: loadError } = await supabase.from("simulations").select("id,name,inputs,results,created_at").order("created_at", { ascending: false }).limit(8);
    if (loadError) setError(loadError.message);
    else setSaved((data ?? []) as SavedSimulation[]);
    setLoadingSaved(false);
  }

  useEffect(() => { void loadSaved(); }, []);

  function update<K extends keyof SimulationInputs>(key: K, value: SimulationInputs[K]) {
    setInputs((current) => ({ ...current, [key]: value }));
    setNotice("");
  }

  async function saveSimulation() {
    setSaving(true); setError(""); setNotice("");
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) {
      setError("Your session could not be verified. Sign in again.");
      setSaving(false);
      return;
    }
    const name = (inputs.companyName.trim() || "Company") + " — " + new Date().toLocaleDateString();
    const { error: saveError } = await supabase.from("simulations").insert({
      user_id: auth.user.id,
      name,
      inputs: inputs as unknown as Json,
      results: scenarios as unknown as Json,
    });
    if (saveError) setError(saveError.message);
    else { setNotice("Scenario saved privately to your account."); await loadSaved(); }
    setSaving(false);
  }

  async function askAI() {
    if (!question.trim() || askingAI) return;
    setAskingAI(true); setError(""); setAiAnswer("");
    const { data, error: aiError } = await supabase.functions.invoke("zyron-ai-analyst", {
      body: {
        question: question.trim(),
        dataset: {
          purpose: "Business scenario simulation",
          warning: "All scenarios are hypothetical calculations based only on user-entered assumptions. They are not forecasts or guarantees.",
          baseline: inputs,
          scenarios,
          methodology: "Monthly revenue and costs are adjusted by the scenario percentages. Monthly operating result equals adjusted revenue minus adjusted costs. Horizon result assumes the same monthly run-rate throughout the selected horizon. No seasonality, tax, debt, working capital, or market feedback is modeled.",
        },
      },
    });
    if (aiError || typeof data?.answer !== "string") setError(data?.error || aiError?.message || "AI analysis is unavailable. Check the AI provider configuration.");
    else setAiAnswer(data.answer);
    setAskingAI(false);
  }

  function openSaved(record: SavedSimulation) {
    if (record.inputs && typeof record.inputs === "object" && !Array.isArray(record.inputs)) {
      setInputs({ ...initialInputs, ...(record.inputs as unknown as Partial<SimulationInputs>) });
      setAiAnswer("");
      setNotice("Loaded saved scenario: " + record.name);
    }
  }

  return (
    <ZyronShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Badge variant="outline" className="border-electric/40 bg-electric/10 text-electric">SCENARIO LAB</Badge>
              <span className="text-xs text-muted-foreground">Decision intelligence</span>
            </div>
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">Business Reality Simulator</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Build a simple model of your business. Change assumptions, pressure-test decisions, and compare possible outcomes before you commit.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => { setInputs(initialInputs); setAiAnswer(""); setNotice("Model reset to sample assumptions."); }}>
            <RefreshCw className="mr-2 size-4" /> Reset model
          </Button>
        </div>

        <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <Card className="border-border/80 bg-card p-5 shadow-none sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-md border border-electric/30 bg-electric/10 text-electric"><Calculator className="size-5" /></span>
              <div><h3 className="font-semibold">Company baseline</h3><p className="text-xs text-muted-foreground">Enter your current monthly operating picture.</p></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company name"><Input value={inputs.companyName} onChange={(event) => update("companyName", event.target.value)} maxLength={80} /></Field>
              <Field label="Projection horizon (months)"><Input type="number" min="1" max="36" value={inputs.horizonMonths} onChange={(event) => update("horizonMonths", Math.min(36, Math.max(1, Number(event.target.value) || 1)))} /></Field>
              <Field label="Monthly revenue (EGP)"><Input type="number" min="0" value={inputs.monthlyRevenue} onChange={(event) => update("monthlyRevenue", Math.max(0, Number(event.target.value) || 0))} /></Field>
              <Field label="Monthly operating costs (EGP)"><Input type="number" min="0" value={inputs.monthlyCosts} onChange={(event) => update("monthlyCosts", Math.max(0, Number(event.target.value) || 0))} /></Field>
              <Field label="Available cash reserve (EGP)"><Input type="number" min="0" value={inputs.cashReserve} onChange={(event) => update("cashReserve", Math.max(0, Number(event.target.value) || 0))} /></Field>
            </div>
            <div className="my-5 border-t border-border/70" />
            <div className="mb-4 flex items-center gap-2"><TrendingUp className="size-4 text-electric" /><h3 className="text-sm font-semibold">Decision assumptions</h3></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Expected revenue change (%)"><Input type="number" min="-100" max="500" value={inputs.revenueChangePct} onChange={(event) => update("revenueChangePct", Math.min(500, Math.max(-100, Number(event.target.value) || 0)))} /></Field>
              <Field label="Expected cost change (%)"><Input type="number" min="-100" max="500" value={inputs.costChangePct} onChange={(event) => update("costChangePct", Math.min(500, Math.max(-100, Number(event.target.value) || 0)))} /></Field>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">These percentages are assumptions you control, not predictions. The downside and upside cases add explicit stress adjustments around your expected case.</p>
          </Card>

          <div className="space-y-5">
            <Card className="border-electric/25 bg-card p-5 shadow-none sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-md border border-violet/30 bg-violet/10 text-violet"><Wallet className="size-5" /></span>
                  <div><h3 className="font-semibold">Expected case</h3><p className="text-xs text-muted-foreground">Your assumptions, applied transparently.</p></div>
                </div>
                <Badge variant={expected.monthlyProfit >= 0 ? "default" : "destructive"}>{expected.monthlyProfit >= 0 ? "Operating surplus" : "Operating deficit"}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Metric label="Monthly revenue" value={money(expected.monthlyRevenue)} />
                <Metric label="Monthly costs" value={money(expected.monthlyCosts)} />
                <Metric label="Monthly result" value={money(expected.monthlyProfit)} />
                <Metric label="Operating margin" value={number(expected.marginPct) + "%"} />
                <Metric label="Horizon result" value={money(expected.horizonProfit)} />
                <Metric label="Cash runway" value={expected.cashRunwayMonths === null ? "Cash-positive" : number(expected.cashRunwayMonths) + " months"} />
              </div>
            </Card>

            <Card className="border-border/80 bg-card p-5 shadow-none sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Scenario comparison</h3><p className="text-xs text-muted-foreground">Monthly revenue versus operating costs.</p></div><Badge variant="outline">3 modeled cases</Badge></div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="scenario" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(value) => number(Number(value) / 1000) + "k"} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                    <Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                    <Bar dataKey="Revenue" fill="hsl(var(--electric))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Costs" fill="hsl(var(--violet))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>

        <Card className="border-border/80 bg-card p-5 shadow-none sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Three possible realities</h3><p className="text-xs text-muted-foreground">Same baseline, different stress assumptions.</p></div><Clock3 className="size-5 text-muted-foreground" /></div>
          <div className="grid gap-3 md:grid-cols-3">
            {scenarios.map((scenario) => (
              <div key={scenario.id} className={"rounded-lg border p-4 " + (scenario.id === "expected" ? "border-electric/40 bg-electric/5" : "border-border/70 bg-background/40")}>
                <div className="flex items-center justify-between gap-2"><h4 className="font-semibold">{scenario.name}</h4>{scenario.id === "expected" && <Badge variant="outline" className="border-electric/40 text-electric">Your model</Badge>}</div>
                <p className="mt-2 min-h-10 text-xs leading-relaxed text-muted-foreground">{scenario.description}</p>
                <p className={"mt-4 text-xl font-semibold tabular-nums " + (scenario.monthlyProfit >= 0 ? "text-emerald-500" : "text-destructive")}>{money(scenario.monthlyProfit)}<span className="ml-1 text-xs font-normal text-muted-foreground">/ month</span></p>
                <div className="mt-3 space-y-2 border-t border-border/70 pt-3 text-xs">
                  <div className="flex justify-between gap-2"><span className="text-muted-foreground">Revenue change</span><strong>{number(scenario.revenueChangePct)}%</strong></div>
                  <div className="flex justify-between gap-2"><span className="text-muted-foreground">Cost change</span><strong>{number(scenario.costChangePct)}%</strong></div>
                  <div className="flex justify-between gap-2"><span className="text-muted-foreground">Operating margin</span><strong>{number(scenario.marginPct)}%</strong></div>
                  <div className="flex justify-between gap-2"><span className="text-muted-foreground">Result over horizon</span><strong>{money(scenario.horizonProfit)}</strong></div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="border-violet/25 bg-card p-5 shadow-none sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md border border-violet/30 bg-violet/10 text-violet"><BrainCircuit className="size-5" /></span><div><h3 className="font-semibold">ZYRON Decision Intelligence</h3><p className="text-xs text-muted-foreground">Ask AI to challenge your assumptions and explain trade-offs.</p></div></div>
            <Badge variant="outline" className="border-violet/40 text-violet">AI insight</Badge>
          </div>
          <Textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={2} maxLength={1000} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button onClick={() => void askAI()} disabled={askingAI || !question.trim()}><Sparkles className="mr-2 size-4" />{askingAI ? "Thinking…" : "Generate decision insight"}</Button>
            <Button variant="outline" onClick={() => void saveSimulation()} disabled={saving}><Save className="mr-2 size-4" />{saving ? "Saving…" : "Save scenario"}</Button>
          </div>
          {aiAnswer && <div className="mt-4 whitespace-pre-wrap rounded-lg border border-violet/25 bg-violet/5 p-4 text-sm leading-relaxed">{aiAnswer}</div>}
          {notice && <p className="mt-3 text-xs text-emerald-500" role="status">{notice}</p>}
          {error && <p className="mt-3 text-xs text-destructive" role="alert">{error}</p>}
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">AI receives the assumptions and calculated scenario summaries shown here, not uploaded source files. Treat recommendations as decision support, not financial guarantees.</p>
        </Card>

        <Card className="border-border/80 bg-card p-5 shadow-none sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Saved scenarios</h3><p className="text-xs text-muted-foreground">Private to your account.</p></div><Button size="sm" variant="ghost" onClick={() => void loadSaved()} disabled={loadingSaved}><RefreshCw className="mr-2 size-4" />Refresh</Button></div>
          {loadingSaved ? <p className="text-sm text-muted-foreground">Loading saved scenarios…</p> : saved.length === 0 ? <p className="text-sm text-muted-foreground">No saved scenarios yet.</p> : <div className="divide-y divide-border/70">{saved.map((record) => <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate text-sm font-medium">{record.name}</p><p className="text-xs text-muted-foreground">{new Date(record.created_at).toLocaleString()}</p></div><Button size="sm" variant="outline" onClick={() => openSaved(record)}>Load scenario</Button></div>)}</div>}
        </Card>
      </div>
    </ZyronShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-[11px] text-muted-foreground">{label}</p><p className="mt-1 break-words text-lg font-semibold tabular-nums">{value}</p></div>;
}
