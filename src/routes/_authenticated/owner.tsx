import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Loader2, RefreshCw, ShieldCheck, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ZyronShell } from "@/components/zyron-shell";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

type OwnerData = {
  metrics: { users: number; workspaces: number; active_subscriptions: number; pending_payments: number; collected_egp: number };
  payment_phone: string | null;
  users: { id: string; email: string | null; display_name: string; created_at: string; plan_code: string | null; subscription_status: string | null; trial_ends_at: string | null; trial_used_at: string | null; workspace_count: number }[];
  payments: { id: string; user_id: string; email: string; plan_code: string; amount_egp: number; transaction_reference: string; status: string; review_reason: string | null; created_at: string }[];
  audit: { id: number; action: string; entity_type: string; entity_id: string | null; details: Json; created_at: string }[];
  plans: { code: string; name: string; price_egp: number; monthly_analysis_limit: number; max_file_size_bytes: number; trial_days: number; is_active: boolean }[];
};

export const Route = createFileRoute("/_authenticated/owner")({ component: OwnerPage });

function OwnerPage() {
  const [data, setData] = useState<OwnerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [phone, setPhone] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [subscriptionChoices, setSubscriptionChoices] = useState<Record<string, string>>({});
  const [trialDaysByUser, setTrialDaysByUser] = useState<Record<string, string>>({});
  const [planEdits, setPlanEdits] = useState<Record<string, { price: string; limit: string; size: string; trial: string; active: boolean }>>({});
  const [newPlan, setNewPlan] = useState({ code: "", name: "", price: "500", limit: "100", size: "50", trial: "0", active: true });

  async function load() {
    setLoading(true); setError("");
    const { data: result, error: loadError } = await supabase.rpc("get_owner_console_data");
    if (loadError) {
      setError(loadError.message);
      setData(null);
    } else {
      const parsed = result as unknown as OwnerData;
      setData(parsed);
      setPhone(parsed.payment_phone ?? "");
      setPlanEdits(Object.fromEntries(parsed.plans.map((plan) => [plan.code, {
        price: String(plan.price_egp), limit: String(plan.monthly_analysis_limit),
        size: String(Math.round(plan.max_file_size_bytes / 1024 / 1024)), trial: String(plan.trial_days), active: plan.is_active,
      }])));
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function review(id: string, approve: boolean) {
    setBusyId(id); setError(""); setNotice("");
    const reason = rejectReasons[id] ?? "";
    const { error: actionError } = await supabase.rpc("review_payment_request", {
      _request_id: id,
      _approve: approve,
      ...(!approve ? { _reason: reason } : {}),
    });
    if (actionError) setError(actionError.message);
    else { setNotice(approve ? "Payment approved and subscription activated." : "Payment request rejected."); await load(); }
    setBusyId("");
  }

  async function savePhone() {
    setBusyId("phone"); setError(""); setNotice("");
    const { error: saveError } = await supabase.rpc("set_payment_phone", { _phone: phone });
    if (saveError) setError(saveError.message);
    else { setNotice("Payment destination updated."); await load(); }
    setBusyId("");
  }

  async function updatePlan(code: string) {
    const values = planEdits[code];
    if (!values) return;
    setBusyId("plan:" + code); setError(""); setNotice("");
    const { error: updateError } = await supabase.rpc("owner_update_plan", {
      _plan_code: code, _price_egp: Number(values.price), _monthly_limit: Number(values.limit),
      _max_file_size_bytes: Number(values.size) * 1024 * 1024, _trial_days: Number(values.trial), _is_active: values.active,
    });
    if (updateError) setError(updateError.message);
    else { setNotice(code.toUpperCase() + " plan configuration saved."); await load(); }
    setBusyId("");
  }

  async function createPlan() {
    setBusyId("create-plan"); setError(""); setNotice("");
    const { error: createError } = await supabase.rpc("owner_create_plan", {
      _code: newPlan.code.trim().toLowerCase().replace(/\s+/g, "-"), _name: newPlan.name.trim(),
      _price_egp: Number(newPlan.price), _monthly_limit: Number(newPlan.limit),
      _max_file_size_bytes: Number(newPlan.size) * 1024 * 1024, _trial_days: Number(newPlan.trial), _is_active: newPlan.active,
    });
    if (createError) setError(createError.message);
    else { setNotice("New subscription plan created and published."); setNewPlan({ code: "", name: "", price: "500", limit: "100", size: "50", trial: "0", active: true }); await load(); }
    setBusyId("");
  }

  async function grantProTrial(userId: string) {
    const days = Number(trialDaysByUser[userId] ?? "");
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setError("Enter a trial duration between 1 and 90 days.");
      return;
    }
    setBusyId("trial:" + userId); setError(""); setNotice("");
    const { error: trialError } = await supabase.rpc("owner_grant_pro_trial", {
      _user_id: userId,
      _trial_days: days,
    });
    if (trialError) setError(trialError.message);
    else { setNotice("Pro trial granted for " + days + " days."); await load(); }
    setBusyId("");
  }

  async function updateSubscription(userId: string) {
    const value = subscriptionChoices[userId] ?? "free:active";
    const [plan = "free", status = "active"] = value.split(":");
    setBusyId(userId); setError(""); setNotice("");
    const { error: updateError } = await supabase.rpc("owner_update_subscription", {
      _user_id: userId, _plan_code: plan, _status: status,
    });
    if (updateError) setError(updateError.message);
    else { setNotice("Subscription updated and audit event recorded."); await load(); }
    setBusyId("");
  }

  return (
    <ZyronShell>
      <div className="mx-auto max-w-6xl space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><div className="flex items-center gap-2"><ShieldCheck className="size-5 text-electric" /><h2 className="font-display text-2xl font-semibold sm:text-3xl">Platform owner</h2></div><p className="mt-1 text-sm text-muted-foreground">Live account, subscription and payment operations.</p></div>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 size-4" /> Refresh</Button>
        </div>
        {loading && <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading secure owner data…</div>}
        {error && <p role="alert" className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="rounded-md border border-positive/30 p-3 text-sm text-positive">{notice}</p>}
        {data && <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["Registered users", data.metrics.users.toLocaleString()],
              ["Workspaces", data.metrics.workspaces.toLocaleString()],
              ["Active subscriptions", data.metrics.active_subscriptions.toLocaleString()],
              ["Pending payments", data.metrics.pending_payments.toLocaleString()],
              ["Approved payments", `EGP ${Number(data.metrics.collected_egp).toLocaleString()}`],
            ].map(([label,value]) => <Card key={label} className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p></Card>)}
          </div>

          <Card className="space-y-3 p-5">
            <h3 className="font-semibold">Payment destination</h3>
            <p className="text-sm text-muted-foreground">Keep this destination ready for future payment setup.</p>
            <div className="flex flex-wrap gap-2"><input className="h-10 min-w-[220px] flex-1 rounded-md border border-input bg-background px-3" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={24} /><Button onClick={() => void savePhone()} disabled={busyId === "phone"}>{busyId === "phone" ? <Loader2 className="size-4 animate-spin" /> : "Save destination"}</Button></div>
          </Card>

          <section className="space-y-3">
            <h3 className="text-lg font-semibold">Payment requests</h3>
            {data.payments.length === 0 ? <Card className="p-5 text-sm text-muted-foreground">No payment requests have been submitted.</Card> : data.payments.map((payment) => <Card key={payment.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{payment.email}</p><p className="text-xs text-muted-foreground">{payment.plan_code.toUpperCase()} · {new Date(payment.created_at).toLocaleString()}</p></div><Badge variant={payment.status === "approved" ? "default" : payment.status === "rejected" ? "destructive" : "outline"}>{payment.status}</Badge></div>
              <div className="grid gap-2 text-sm sm:grid-cols-3"><p>Amount: <strong>EGP {Number(payment.amount_egp).toLocaleString()}</strong></p><p>Reference: <strong>{payment.transaction_reference}</strong></p><p>User: <span className="font-mono text-xs">{payment.user_id.slice(0,8)}…</span></p></div>
              {payment.review_reason && <p className="text-xs text-muted-foreground">Review note: {payment.review_reason}</p>}
              {payment.status === "pending" && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => void review(payment.id,true)} disabled={!!busyId}><Check className="mr-1 size-4" /> Approve & activate</Button><input className="h-9 min-w-[180px] flex-1 rounded-md border border-input bg-background px-3 text-sm" placeholder="Reason required to reject" value={rejectReasons[payment.id] ?? ""} onChange={(e) => setRejectReasons((current) => ({...current,[payment.id]:e.target.value}))} /><Button size="sm" variant="destructive" onClick={() => void review(payment.id,false)} disabled={!!busyId || (rejectReasons[payment.id] ?? "").trim().length < 3}><X className="mr-1 size-4" /> Reject</Button></div>}
            </Card>)}
          </section>

          <section className="space-y-3">
            <h3 className="text-lg font-semibold">Accounts & subscriptions</h3>
            {data.users.map((user) => <Card key={user.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-[200px] flex-1"><p className="font-medium">{user.display_name || "Unnamed account"}</p><p className="text-xs text-muted-foreground">{user.email} · {user.workspace_count} workspaces</p><p className="mt-1 text-xs text-muted-foreground">Joined {new Date(user.created_at).toLocaleDateString()} · {user.plan_code ?? "No plan"} / {user.subscription_status ?? "—"}{user.trial_ends_at ? " · Trial ends " + new Date(user.trial_ends_at).toLocaleDateString() : user.trial_used_at ? " · Trial already used" : ""}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={subscriptionChoices[user.id] ?? `${user.plan_code ?? "free"}:${user.subscription_status === "canceled" ? "canceled" : user.subscription_status === "expired" ? "expired" : "active"}`} onChange={(e) => setSubscriptionChoices((current) => ({...current,[user.id]:e.target.value}))}>{data.plans.map((plan) => <option key={plan.code} value={`${plan.code}:active`}>{plan.name} · Active</option>)}<option value="free:canceled">Canceled</option><option value="free:expired">Expired</option></select>
                <Button size="sm" variant="outline" onClick={() => void updateSubscription(user.id)} disabled={!!busyId}>Update plan</Button>
                <input aria-label={`Trial duration in days for ${user.email ?? user.id}`} type="number" min="1" max="90" placeholder="Trial days" value={trialDaysByUser[user.id] ?? ""} onChange={(e) => setTrialDaysByUser((current) => ({...current,[user.id]:e.target.value}))} className="h-9 w-24 rounded-md border border-input bg-background px-2 text-sm" />
                <Button size="sm" onClick={() => void grantProTrial(user.id)} disabled={!!busyId || user.plan_code !== "free" || user.subscription_status !== "active" || !!user.trial_used_at || !Number.isInteger(Number(trialDaysByUser[user.id])) || Number(trialDaysByUser[user.id]) < 1 || Number(trialDaysByUser[user.id]) > 90}>
                  {busyId === "trial:" + user.id ? <Loader2 className="size-4 animate-spin" /> : "Grant Pro trial"}
                </Button>
              </div>
            </Card>)}
          </section>

          <Card className="space-y-4 p-5">
            <div><h3 className="font-semibold">Create a subscription plan</h3><p className="mt-1 text-xs text-muted-foreground">New plans appear automatically on the customer billing page when active.</p></div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1 text-xs text-muted-foreground">Plan name<input value={newPlan.name} onChange={(e) => setNewPlan((v) => ({...v,name:e.target.value}))} maxLength={60} placeholder="e.g. Starter Plus" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
              <label className="space-y-1 text-xs text-muted-foreground">Plan code<input value={newPlan.code} onChange={(e) => setNewPlan((v) => ({...v,code:e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,"-")}))} maxLength={32} placeholder="starter-plus" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
              <label className="space-y-1 text-xs text-muted-foreground">Monthly price (EGP)<input type="number" min="0" value={newPlan.price} onChange={(e) => setNewPlan((v) => ({...v,price:e.target.value}))} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
                                          <label className="space-y-1 text-xs text-muted-foreground">Trial days<input type="number" min="0" value={newPlan.trial} onChange={(e) => setNewPlan((v) => ({...v,trial:e.target.value}))} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={newPlan.active} onChange={(e) => setNewPlan((v) => ({...v,active:e.target.checked}))} /> Publish immediately</label>
            <Button onClick={() => void createPlan()} disabled={!!busyId || newPlan.name.trim().length < 2 || newPlan.code.trim().length < 2 || !Number.isFinite(Number(newPlan.price)) || Number(newPlan.price) < 0 || Number(newPlan.limit) < 1 || Number(newPlan.size) < 1 || Number(newPlan.trial) < 0}>{busyId === "create-plan" ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Create plan</Button>
          </Card>

          <section className="space-y-3">
            <h3 className="text-lg font-semibold">Plan configuration</h3>
            <div className="grid gap-3 md:grid-cols-3">{data.plans.map((plan) => {
              const edit = planEdits[plan.code] ?? { price: String(plan.price_egp), limit: String(plan.monthly_analysis_limit), size: String(Math.round(plan.max_file_size_bytes/1024/1024)), trial: String(plan.trial_days), active: plan.is_active };
              return <Card key={plan.code} className="space-y-3 p-4">
                <div className="flex justify-between"><p className="font-semibold">{plan.name}</p><Badge variant={edit.active ? "default" : "outline"}>{edit.active ? "Active" : "Inactive"}</Badge></div>
                <label className="block space-y-1 text-xs text-muted-foreground">Monthly price (EGP)<input type="number" min="0" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground" value={edit.price} onChange={(e) => setPlanEdits((v) => ({...v,[plan.code]:{...edit,price:e.target.value}}))} /></label>
                                                <label className="block space-y-1 text-xs text-muted-foreground">Trial days<input type="number" min="0" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground" value={edit.trial} onChange={(e) => setPlanEdits((v) => ({...v,[plan.code]:{...edit,trial:e.target.value}}))} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setPlanEdits((v) => ({...v,[plan.code]:{...edit,active:e.target.checked}}))} /> Plan available</label>
                <Button size="sm" className="w-full" onClick={() => void updatePlan(plan.code)} disabled={!!busyId || (plan.code === "free" && (Number(edit.price) !== 0 || Number(edit.trial) !== 0))}>Save plan</Button>
              </Card>;
            })}</div>
          </section>

          <section className="space-y-3">
            <h3 className="text-lg font-semibold">Recent audit trail</h3>
            <Card className="divide-y divide-border px-4">{data.audit.length === 0 ? <p className="py-4 text-sm text-muted-foreground">No administrative actions recorded yet.</p> : data.audit.map((event) => <div key={event.id} className="py-3"><p className="text-sm font-medium">{event.action}</p><p className="mt-1 text-xs text-muted-foreground">{event.entity_type} · {event.entity_id ?? "—"} · {new Date(event.created_at).toLocaleString()}</p></div>)}</Card>
          </section>
        </>}
      </div>
    </ZyronShell>
  );
}
