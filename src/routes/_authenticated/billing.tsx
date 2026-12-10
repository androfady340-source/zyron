import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, CreditCard, Loader2, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ZyronShell } from "@/components/zyron-shell";
import { supabase } from "@/integrations/supabase/client";

type Usage = {
  plan_code: string;
  subscription_status: string;
  monthly_limit: number;
  analyses_used: number;
  max_file_size_bytes: number;
  period_start: string;
  period_end: string;
  trial_ends_at: string | null;
};

export const Route = createFileRoute("/_authenticated/billing")({
  component: BillingPage,
});

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function BillingPage() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [paymentPhone, setPaymentPhone] = useState("");
  const [transactionReference, setTransactionReference] = useState("");
  const [businessAmount, setBusinessAmount] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "business">("pro");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const [usageResult, phoneResult] = await Promise.all([
      supabase.rpc("get_my_plan_usage"),
      supabase.rpc("get_payment_phone"),
    ]);
    if (usageResult.error) setError(usageResult.error.message);
    else setUsage(usageResult.data?.[0] ?? null);
    if (phoneResult.error) setError((current) => current || phoneResult.error.message);
    else setPaymentPhone(phoneResult.data ?? "");
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function startTrial() {
    setBusy(true); setError(""); setMessage("");
    const { error: trialError } = await supabase.rpc("start_pro_trial");
    if (trialError) setError(trialError.message);
    else { setMessage("Your 14-day Pro trial is now active."); await load(); }
    setBusy(false);
  }

  async function submitPayment() {
    setBusy(true); setError(""); setMessage("");
    const amount = selectedPlan === "pro" ? 500 : Number(businessAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount.");
      setBusy(false);
      return;
    }
    const { error: paymentError } = await supabase.rpc("submit_payment_request", {
      _plan_code: selectedPlan,
      _amount_egp: amount,
      _transaction_reference: transactionReference.trim(),
      _idempotency_key: crypto.randomUUID(),
      _receipt_path: null,
    });
    if (paymentError) setError(paymentError.message);
    else {
      setMessage("Payment request submitted. Your plan changes only after the platform owner verifies and approves the transfer.");
      setTransactionReference("");
      setBusinessAmount("");
    }
    setBusy(false);
  }

  const remaining = usage ? Math.max(0, usage.monthly_limit - usage.analyses_used) : 0;

  return (
    <ZyronShell>
      <div className="mx-auto max-w-5xl space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">Plans & billing</h2>
            <p className="mt-1 text-sm text-muted-foreground">Manage your plan, usage allowance and manual payments.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="mr-2 size-4" /> Refresh
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading subscription…</div>
        ) : !usage ? (
          <Card className="p-5"><p className="text-sm text-muted-foreground">No subscription record was found for this account. Refresh or contact support.</p></Card>
        ) : (
          <>
            <Card className="border-electric/30 bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-widest text-muted-foreground">Current plan</p>
                  <h3 className="mt-1 font-display text-2xl font-semibold capitalize">{usage.plan_code}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Status: {usage.subscription_status}</p>
                </div>
                <Badge variant={usage.subscription_status === "active" || usage.subscription_status === "trialing" ? "default" : "destructive"}>{usage.subscription_status}</Badge>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div><p className="text-xs text-muted-foreground">Analyses used</p><p className="mt-1 text-xl font-semibold tabular-nums">{usage.analyses_used} / {usage.monthly_limit}</p></div>
                <div><p className="text-xs text-muted-foreground">Remaining this month</p><p className="mt-1 text-xl font-semibold tabular-nums">{remaining}</p></div>
                <div><p className="text-xs text-muted-foreground">Maximum file size</p><p className="mt-1 text-xl font-semibold">{formatSize(usage.max_file_size_bytes)}</p></div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-electric transition-all" style={{ width: `${Math.min(100, usage.analyses_used / usage.monthly_limit * 100)}%` }} />
              </div>
              {usage.trial_ends_at && <p className="mt-3 text-xs text-muted-foreground">Trial ends: {new Date(usage.trial_ends_at).toLocaleString()}</p>}
            </Card>

            <section className="space-y-3">
              <h3 className="text-lg font-semibold">Available plans</h3>
              <div className="grid gap-4 md:grid-cols-3">
                <Card className="p-5">
                  <p className="text-sm font-medium">Free</p><p className="mt-2 text-2xl font-semibold">EGP 0</p>
                  <ul className="mt-4 space-y-2 text-sm text-muted-foreground"><li>10 analyses / month</li><li>10 MB per file</li></ul>
                  {usage.plan_code === "free" && <Badge className="mt-4">Current plan</Badge>}
                </Card>
                <Card className="border-electric/40 p-5">
                  <p className="text-sm font-medium">Pro</p><p className="mt-2 text-2xl font-semibold">EGP 500 <span className="text-xs font-normal text-muted-foreground">/ month</span></p>
                  <ul className="mt-4 space-y-2 text-sm text-muted-foreground"><li>150 analyses / month</li><li>50 MB per file</li><li>14-day trial (once per account)</li></ul>
                  {usage.plan_code === "pro" ? <Badge className="mt-4">Current plan</Badge> : <Button className="mt-4 w-full" variant="outline" onClick={() => { setSelectedPlan("pro"); document.getElementById("payment-request")?.scrollIntoView({ behavior: "smooth" }); }}>Choose Pro</Button>}
                  {usage.plan_code === "free" && !usage.trial_ends_at && <Button className="mt-2 w-full" onClick={() => void startTrial()} disabled={busy}>Start 14-day trial</Button>}
                </Card>
                <Card className="p-5">
                  <p className="text-sm font-medium">Business</p><p className="mt-2 text-2xl font-semibold">Custom</p>
                  <ul className="mt-4 space-y-2 text-sm text-muted-foreground"><li>500 analyses / month</li><li>200 MB per file</li><li>Custom commercial pricing</li></ul>
                  {usage.plan_code === "business" && <Badge className="mt-4">Current plan</Badge>}
                  <Button className="mt-4 w-full" variant="outline" onClick={() => { setSelectedPlan("business"); document.getElementById("payment-request")?.scrollIntoView({ behavior: "smooth" }); }}>Choose Business</Button>
                </Card>
              </div>
            </section>

            <Card id="payment-request" className="space-y-4 p-5 sm:p-6">
              <div className="flex items-center gap-2"><CreditCard className="size-5 text-electric" /><h3 className="text-lg font-semibold">Manual payment request</h3></div>
              <p className="text-sm text-muted-foreground">Transfer the exact amount, then submit the transaction reference. Your subscription will not activate until the owner verifies the payment.</p>
              <div className="rounded-md border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">Transfer destination</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{paymentPhone || "Not configured"}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm"><span className="text-muted-foreground">Plan</span>
                  <select className="h-10 w-full rounded-md border border-input bg-background px-3" value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value as "pro" | "business")}>
                    <option value="pro">Pro — EGP 500</option><option value="business">Business — custom amount</option>
                  </select>
                </label>
                {selectedPlan === "business" && <label className="space-y-1 text-sm"><span className="text-muted-foreground">Agreed amount (EGP)</span><input className="h-10 w-full rounded-md border border-input bg-background px-3" type="number" min="1" value={businessAmount} onChange={(e) => setBusinessAmount(e.target.value)} placeholder="Enter agreed amount" /></label>}
                <label className="space-y-1 text-sm sm:col-span-2"><span className="text-muted-foreground">Transaction reference</span><input className="h-10 w-full rounded-md border border-input bg-background px-3" value={transactionReference} onChange={(e) => setTransactionReference(e.target.value)} minLength={4} maxLength={120} placeholder="Enter the transfer reference" /></label>
              </div>
              <Button onClick={() => void submitPayment()} disabled={busy || transactionReference.trim().length < 4 || (selectedPlan === "business" && !businessAmount)}>
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CreditCard className="mr-2 size-4" />} Submit payment request
              </Button>
              {message && <p role="status" className="flex items-start gap-2 text-sm text-positive"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{message}</p>}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </Card>
          </>
        )}
      </div>
    </ZyronShell>
  );
}
