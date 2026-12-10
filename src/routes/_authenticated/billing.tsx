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

type Plan = {
  code: "free" | "pro" | "business";
  name: string;
  price_egp: number;
  monthly_analysis_limit: number;
  max_file_size_bytes: number;
  trial_days: number;
  is_active: boolean;
};

export const Route = createFileRoute("/_authenticated/billing")({
  component: BillingPage,
});

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function BillingPage() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [paymentPhone, setPaymentPhone] = useState("");
  const [transactionReference, setTransactionReference] = useState("");
  const [businessAmount, setBusinessAmount] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "business">("pro");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const [usageResult, phoneResult, plansResult] = await Promise.all([
      supabase.rpc("get_my_plan_usage"),
      supabase.rpc("get_payment_phone"),
      supabase.from("plans").select("code,name,price_egp,monthly_analysis_limit,max_file_size_bytes,trial_days,is_active").eq("is_active", true).order("price_egp"),
    ]);
    if (usageResult.error) setError(usageResult.error.message);
    else setUsage(usageResult.data?.[0] ?? null);
    if (phoneResult.error) setError((current) => current || phoneResult.error.message);
    else setPaymentPhone(phoneResult.data ?? "");
    if (plansResult.error) setError((current) => current || plansResult.error.message);
    else setPlans((plansResult.data ?? []) as Plan[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function startTrial() {
    setBusy(true); setError(""); setMessage("");
    const { error: trialError } = await supabase.rpc("start_pro_trial");
    if (trialError) setError(trialError.message);
    else { setMessage("Your Pro trial is now active."); await load(); }
    setBusy(false);
  }

  async function submitPayment() {
    setBusy(true); setError(""); setMessage("");
    const chosenPlan = plans.find((plan) => plan.code === selectedPlan);
    const amount = selectedPlan === "business" && (!chosenPlan || Number(chosenPlan.price_egp) === 0)
      ? Number(businessAmount)
      : Number(chosenPlan?.price_egp);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount.");
      setBusy(false);
      return;
    }
    if (!receiptFile) {
      setError("Upload your transfer receipt before submitting.");
      setBusy(false);
      return;
    }
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!allowedTypes.includes(receiptFile.type) || receiptFile.size > 5 * 1024 * 1024) {
      setError("Receipt must be JPG, PNG, WEBP or PDF and no larger than 5 MB.");
      setBusy(false);
      return;
    }
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      setError("Your session expired. Sign in again.");
      setBusy(false);
      return;
    }
    const extension = receiptFile.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const receiptPath = `${authData.user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("payment-receipts").upload(receiptPath, receiptFile, {
      contentType: receiptFile.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) {
      setError("Receipt upload failed: " + uploadError.message);
      setBusy(false);
      return;
    }
    const { error: paymentError } = await supabase.rpc("submit_payment_request", {
      _plan_code: selectedPlan,
      _amount_egp: amount,
      _transaction_reference: transactionReference.trim(),
      _idempotency_key: crypto.randomUUID(),
      _receipt_path: receiptPath,
    });
    if (paymentError) {
      await supabase.storage.from("payment-receipts").remove([receiptPath]);
      setError(paymentError.message);
    } else {
      setMessage("Payment request and receipt submitted. Your plan changes only after the platform owner verifies and approves the transfer.");
      setTransactionReference("");
      setBusinessAmount("");
      setReceiptFile(null);
    }
    setBusy(false);
  }

  const remaining = usage ? Math.max(0, usage.monthly_limit - usage.analyses_used) : 0;
  const proPlan = plans.find((plan) => plan.code === "pro");
  const businessPlan = plans.find((plan) => plan.code === "business");
  const selectedPlanDetails = plans.find((plan) => plan.code === selectedPlan);
  const formatPrice = (price: number) => Number(price) > 0 ? `EGP ${Number(price).toLocaleString()}` : "Custom";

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
                {plans.map((plan) => (
                  <Card key={plan.code} className={plan.code === "pro" ? "border-electric/40 p-5" : "p-5"}>
                    <p className="text-sm font-medium">{plan.name}</p>
                    <p className="mt-2 text-2xl font-semibold">{formatPrice(plan.price_egp)}{Number(plan.price_egp) > 0 && <span className="text-xs font-normal text-muted-foreground"> / month</span>}</p>
                    <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                      <li>{plan.monthly_analysis_limit.toLocaleString()} analyses / month</li>
                      <li>{formatSize(plan.max_file_size_bytes)} per file</li>
                      {plan.trial_days > 0 && <li>{plan.trial_days}-day trial (once per account)</li>}
                    </ul>
                    {usage.plan_code === plan.code ? <Badge className="mt-4">Current plan</Badge> : plan.code !== "free" && <Button className="mt-4 w-full" variant="outline" onClick={() => { setSelectedPlan(plan.code as "pro" | "business"); document.getElementById("payment-request")?.scrollIntoView({ behavior: "smooth" }); }}>Choose {plan.name}</Button>}
                    {plan.code === "pro" && usage.plan_code === "free" && !usage.trial_ends_at && plan.trial_days > 0 && <Button className="mt-2 w-full" onClick={() => void startTrial()} disabled={busy}>Start {plan.trial_days}-day trial</Button>}
                  </Card>
                ))}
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
                    {plans.filter((plan) => plan.code !== "free").map((plan) => <option key={plan.code} value={plan.code}>{plan.name} — {formatPrice(plan.price_egp)}</option>)}
                  </select>
                </label>
                {selectedPlanDetails && Number(selectedPlanDetails.price_egp) === 0 && <label className="space-y-1 text-sm"><span className="text-muted-foreground">Agreed amount (EGP)</span><input className="h-10 w-full rounded-md border border-input bg-background px-3" type="number" min="1" value={businessAmount} onChange={(e) => setBusinessAmount(e.target.value)} placeholder="Enter agreed amount" /></label>}
                <label className="space-y-1 text-sm sm:col-span-2"><span className="text-muted-foreground">Transaction reference</span><input className="h-10 w-full rounded-md border border-input bg-background px-3" value={transactionReference} onChange={(e) => setTransactionReference(e.target.value)} minLength={4} maxLength={120} placeholder="Enter the transfer reference" /></label>
                <label className="space-y-1 text-sm sm:col-span-2"><span className="text-muted-foreground">Transfer receipt (JPG, PNG, WEBP or PDF · max 5 MB)</span><input className="block w-full rounded-md border border-input bg-background p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-muted file:px-3 file:py-2" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)} /><span className="text-xs text-muted-foreground">{receiptFile ? receiptFile.name : "Your receipt is stored privately and visible only to you and the platform owner."}</span></label>
              </div>
              <Button onClick={() => void submitPayment()} disabled={busy || !selectedPlanDetails || !receiptFile || transactionReference.trim().length < 4 || (Number(selectedPlanDetails.price_egp) === 0 && !businessAmount)}>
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
