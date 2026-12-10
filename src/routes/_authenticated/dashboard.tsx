import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, ArrowDownRight, ArrowUpRight, Building2, CalendarDays, CircleDollarSign, Loader2, Play, RefreshCw, Users, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ZyronShell } from "@/components/zyron-shell";
import { supabase } from "@/integrations/supabase/client";
import { calculateBusinessMetrics } from "@/lib/business-metrics";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "Company Dashboard — ZYRON" },
    { name: "description", content: "Enter your company figures and execute a clear business performance report." },
  ] }),
  component: CompanyDashboard,
});

type Snapshot = Tables<"business_metrics">;
type CompanyForm = {
  companyName: string;
  industry: string;
  periodMonth: string;
  revenue: string;
  costs: string;
  cash: string;
  customers: string;
  employees: string;
  orders: string;
  notes: string;
};
const blankForm = (): CompanyForm => ({
  companyName: "", industry: "", periodMonth: new Date().toISOString().slice(0, 7),
  revenue: "", costs: "", cash: "", customers: "", employees: "", orders: "", notes: "",
});
const money = (value: number) => new Intl.NumberFormat("en-EG", {
  style: "currency", currency: "EGP", maximumFractionDigits: 0,
}).format(value);
const count = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

function CompanyDashboard() {
  const [form, setForm] = useState<CompanyForm>(blankForm);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [current, setCurrent] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadHistory() {
    setLoading(true);
    setError("");
    const { error: subscriptionError } = await supabase.rpc("get_my_plan_usage");
    if (subscriptionError) setError(subscriptionError.message);
    const { data, error: loadError } = await supabase
      .from("business_metrics")
      .select("*")
      .order("period_month", { ascending: false })
      .limit(12);
    if (loadError) {
      setError(loadError.message);
    } else {
      const rows = (data ?? []) as Snapshot[];
      setHistory(rows);
      const latest = rows[0];
      if (latest) {
        setCurrent(latest);
        setFormFromSnapshot(latest);
      }
    }
    setLoading(false);
  }

  function setFormFromSnapshot(row: Snapshot) {
    setForm({
      companyName: row.company_name,
      industry: row.industry,
      periodMonth: row.period_month.slice(0, 7),
      revenue: String(row.monthly_revenue),
      costs: String(row.monthly_costs),
      cash: String(row.cash_balance),
      customers: String(row.customers_count),
      employees: String(row.employees_count),
      orders: String(row.orders_count),
      notes: row.notes,
    });
  }

  useEffect(() => { void loadHistory(); }, []);

  function update<K extends keyof CompanyForm>(key: K, value: CompanyForm[K]) {
    setForm((old) => ({ ...old, [key]: value }));
    setNotice("");
  }

  const chartData = useMemo(() => [...history].reverse().map((row) => ({
    month: new Date(row.period_month + "T00:00:00").toLocaleDateString("en", { month: "short", year: "2-digit" }),
    Revenue: Number(row.monthly_revenue),
    Costs: Number(row.monthly_costs),
  })), [history]);

  const metrics = current ? {
    revenue: Number(current.monthly_revenue),
    costs: Number(current.monthly_costs),
    cash: Number(current.cash_balance),
    customers: Number(current.customers_count),
    employees: Number(current.employees_count),
    orders: Number(current.orders_count),
    ...calculateBusinessMetrics({
      monthlyRevenue: Number(current.monthly_revenue),
      monthlyCosts: Number(current.monthly_costs),
      cashBalance: Number(current.cash_balance),
      customersCount: Number(current.customers_count),
      ordersCount: Number(current.orders_count),
    }),
  } : null;

  async function executeReport() {
    setError("");
    setNotice("");
    if (form.companyName.trim().length < 2) {
      setError("Enter your company name before executing the report.");
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(form.periodMonth)) {
      setError("Choose a valid reporting month.");
      return;
    }
    const numeric = [form.revenue, form.costs, form.cash, form.customers, form.employees, form.orders];
    if (numeric.some((value) => value.trim() !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
      setError("All numeric fields must be zero or greater.");
      return;
    }
    const wholeNumbers = [form.customers, form.employees, form.orders];
    if (wholeNumbers.some((value) => value.trim() !== "" && !Number.isSafeInteger(Number(value)))) {
      setError("Customers, employees, and orders must be whole numbers.");
      return;
    }
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) {
      setError("Your session expired. Sign in again.");
      return;
    }
    setExecuting(true);
    const payload = {
      user_id: auth.user.id,
      company_name: form.companyName.trim(),
      industry: form.industry.trim(),
      period_month: form.periodMonth + "-01",
      monthly_revenue: Number(form.revenue || 0),
      monthly_costs: Number(form.costs || 0),
      cash_balance: Number(form.cash || 0),
      customers_count: Math.floor(Number(form.customers || 0)),
      employees_count: Math.floor(Number(form.employees || 0)),
      orders_count: Math.floor(Number(form.orders || 0)),
      notes: form.notes.trim(),
    };
    const { data, error: saveError } = await supabase
      .from("business_metrics")
      .upsert(payload, { onConflict: "user_id,period_month" })
      .select("*")
      .single();
    if (saveError) {
      setError(saveError.message);
    } else {
      const saved = data as Snapshot;
      setCurrent(saved);
      setHistory((old) => [saved, ...old.filter((row) => row.period_month !== saved.period_month)]
        .sort((a, b) => b.period_month.localeCompare(a.period_month)).slice(0, 12));
      setNotice("Report executed and company figures saved successfully.");
    }
    setExecuting(false);
  }

  return (
    <ZyronShell>
      <div className="mx-auto max-w-7xl space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-2"><Badge variant="outline" className="border-electric/40 bg-electric/10 text-electric">COMPANY OVERVIEW</Badge><span className="text-xs text-muted-foreground">Your private workspace</span></div>
            <h2 className="font-display text-3xl font-semibold sm:text-4xl">Company dashboard</h2>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Enter your actual company figures, then execute to calculate your business performance.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadHistory()} disabled={loading}><RefreshCw className="mr-2 size-4" />Refresh data</Button>
        </div>

        <Card className="border-border/80 p-5 shadow-none sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md border border-electric/30 bg-electric/10 text-electric"><Building2 className="size-5" /></span><div><h3 className="font-semibold">Company information</h3><p className="text-xs text-muted-foreground">No example figures are preloaded. Use your own records.</p></div></div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="size-4" />Reporting period</div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Company name"><Input value={form.companyName} onChange={(e) => update("companyName", e.target.value)} placeholder="Enter company name" maxLength={120} /></Field>
            <Field label="Industry"><Input value={form.industry} onChange={(e) => update("industry", e.target.value)} placeholder="e.g. Retail, Services" maxLength={80} /></Field>
            <Field label="Month"><Input type="month" value={form.periodMonth} onChange={(e) => update("periodMonth", e.target.value)} /></Field>
            <Field label="Monthly revenue (EGP)"><Input type="number" min="0" value={form.revenue} onChange={(e) => update("revenue", e.target.value)} placeholder="0" /></Field>
            <Field label="Monthly expenses (EGP)"><Input type="number" min="0" value={form.costs} onChange={(e) => update("costs", e.target.value)} placeholder="0" /></Field>
            <Field label="Available cash (EGP)"><Input type="number" min="0" value={form.cash} onChange={(e) => update("cash", e.target.value)} placeholder="0" /></Field>
            <Field label="Customers"><Input type="number" min="0" step="1" value={form.customers} onChange={(e) => update("customers", e.target.value)} placeholder="0" /></Field>
            <Field label="Employees"><Input type="number" min="0" step="1" value={form.employees} onChange={(e) => update("employees", e.target.value)} placeholder="0" /></Field>
            <Field label="Orders / transactions"><Input type="number" min="0" step="1" value={form.orders} onChange={(e) => update("orders", e.target.value)} placeholder="0" /></Field>
          </div>
          <div className="mt-4"><Field label="Notes (optional)"><Input value={form.notes} onChange={(e) => update("notes", e.target.value)} placeholder="Add context for this reporting period" maxLength={2000} /></Field></div>
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border/70 pt-5">
            <Button size="lg" onClick={() => void executeReport()} disabled={executing || loading} className="bg-electric text-primary-foreground hover:bg-electric/90"><Play className="mr-2 size-4" />{executing ? "Executing…" : "Execute report"}</Button>
            <span className="text-xs text-muted-foreground">Calculates and saves this month's company report.</span>
          </div>
          {notice && <p className="mt-4 text-sm text-emerald-500" role="status">{notice}</p>}
          {error && <p className="mt-4 text-sm text-destructive" role="alert">{error}</p>}
        </Card>

        {loading ? <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading your company records…</div> : !current ? (
          <Card className="flex flex-col items-center justify-center border-dashed px-6 py-14 text-center shadow-none">
            <span className="grid size-12 place-items-center rounded-full border border-border bg-muted/40 text-muted-foreground"><Activity className="size-5" /></span>
            <h3 className="mt-4 text-lg font-semibold">Your dashboard is ready</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">There are no company records yet. Enter your company's figures above and select Execute report to generate your first statistics.</p>
          </Card>
        ) : metrics && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-semibold">{current.company_name}</h3><p className="text-xs text-muted-foreground">{current.industry || "Industry not specified"} · {new Date(current.period_month + "T00:00:00").toLocaleDateString("en", { month: "long", year: "numeric" })}</p></div><Badge variant={metrics.netOperatingResult >= 0 ? "default" : "destructive"}>{metrics.netOperatingResult >= 0 ? "Positive result" : "Operating loss"}</Badge></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric icon={CircleDollarSign} label="Monthly revenue" value={money(metrics.revenue)} />
              <Metric icon={Wallet} label="Monthly expenses" value={money(metrics.costs)} />
              <Metric icon={metrics.netOperatingResult >= 0 ? ArrowUpRight : ArrowDownRight} label="Net operating result" value={money(metrics.netOperatingResult)} />
              <Metric icon={Activity} label="Profit margin" value={metrics.profitMarginPct.toFixed(1) + "%"} />
              <Metric icon={Wallet} label="Cash available" value={money(metrics.cash)} />
              <Metric icon={Users} label="Customers" value={count(metrics.customers)} />
              <Metric icon={Building2} label="Employees" value={count(metrics.employees)} />
              <Metric icon={CircleDollarSign} label="Average order value" value={money((metrics.averageOrderValue ?? 0))} />
            </div>
            <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
              <Card className="p-5 shadow-none sm:p-6">
                <div className="mb-4"><h3 className="font-semibold">Revenue and expenses</h3><p className="text-xs text-muted-foreground">Saved monthly figures · up to 12 periods</p></div>
                {chartData.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">No reporting history yet.</p> : <div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="month" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tickFormatter={(v) => (Number(v) / 1000).toFixed(0) + "k"} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} width={48} /><Tooltip formatter={(v) => money(Number(v))} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} /><Legend /><Bar dataKey="Revenue" fill="hsl(var(--electric))" radius={[4,4,0,0]} /><Bar dataKey="Costs" fill="hsl(var(--violet))" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div>}
              </Card>
              <Card className="space-y-4 p-5 shadow-none sm:p-6">
                <div><h3 className="font-semibold">Operating indicators</h3><p className="text-xs text-muted-foreground">Calculated from the figures you entered.</p></div>
                <Indicator label="Cash coverage" value={metrics.cashCoverageMonths === null ? "Not available" : metrics.cashCoverageMonths.toFixed(1) + " months"} />
                <Indicator label="Orders / transactions" value={count(metrics.orders)} />
                <Indicator label="Revenue per customer" value={metrics.customers > 0 ? money(metrics.revenue / metrics.customers) : "Not available"} />
                <Indicator label="Expense ratio" value={metrics.revenue > 0 ? (metrics.costs / metrics.revenue * 100).toFixed(1) + "%" : "Not available"} />
                <div className="rounded-md border border-border bg-muted/20 p-3"><p className="text-xs leading-5 text-muted-foreground">{metrics.netOperatingResult >= 0 ? "Your entered revenue is higher than your recorded operating expenses for this period." : "Your recorded operating expenses are higher than revenue for this period. Review costs, pricing, and sales."}</p></div>
              </Card>
            </div>
          </>
        )}
      </div>
    </ZyronShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0 space-y-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>;
}
function Metric({ icon: Icon, label, value }: { icon: typeof Activity; label: string; value: string }) {
  return <Card className="flex min-w-0 items-start gap-3 p-4 shadow-none"><span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-muted/30 text-muted-foreground"><Icon className="size-4" /></span><div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-lg font-semibold tabular-nums">{value}</p></div></Card>;
}
function Indicator({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3 last:border-0 last:pb-0"><span className="text-sm text-muted-foreground">{label}</span><strong className="text-sm tabular-nums">{value}</strong></div>;
}
