create table if not exists public.business_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null check (char_length(trim(company_name)) between 1 and 120),
  industry text not null default '',
  period_month date not null,
  monthly_revenue numeric(14,2) not null default 0 check (monthly_revenue >= 0),
  monthly_costs numeric(14,2) not null default 0 check (monthly_costs >= 0),
  cash_balance numeric(14,2) not null default 0 check (cash_balance >= 0),
  customers_count integer not null default 0 check (customers_count >= 0),
  employees_count integer not null default 0 check (employees_count >= 0),
  orders_count integer not null default 0 check (orders_count >= 0),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_metrics_user_period_unique unique (user_id, period_month)
);

alter table public.business_metrics enable row level security;
grant select, insert, update, delete on public.business_metrics to authenticated;
create policy "Users read own business metrics" on public.business_metrics
for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own business metrics" on public.business_metrics
for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own business metrics" on public.business_metrics
for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own business metrics" on public.business_metrics
for delete to authenticated using ((select auth.uid()) = user_id);

create index if not exists business_metrics_user_period_idx
on public.business_metrics (user_id, period_month desc);

create or replace function public.set_business_metrics_updated_at()
returns trigger language plpgsql set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger business_metrics_updated_at
before update on public.business_metrics
for each row execute function public.set_business_metrics_updated_at();

create or replace function public.owner_grant_pro_trial(_user_id uuid, _trial_days integer)
returns public.subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.subscriptions;
begin
  if auth.uid() is null or not public.is_platform_owner() then
    raise exception 'Platform owner access required';
  end if;
  if _trial_days is null or _trial_days < 1 or _trial_days > 90 then
    raise exception 'Trial duration must be between 1 and 90 days';
  end if;
  if not exists (select 1 from public.plans where code = 'pro' and is_active) then
    raise exception 'Pro plan is not active';
  end if;
  select * into v_sub
  from public.subscriptions
  where user_id = _user_id
  for update;
  if not found then raise exception 'Subscription not found'; end if;
  if v_sub.trial_used_at is not null then raise exception 'This account has already used a trial'; end if;
  if v_sub.plan_code <> 'free' or v_sub.status <> 'active' then
    raise exception 'A trial can only be granted to an active Free account';
  end if;

  update public.subscriptions
  set plan_code = 'pro',
      status = 'trialing',
      trial_used_at = now(),
      trial_ends_at = now() + make_interval(days => _trial_days),
      started_at = now(),
      current_period_start = now(),
      current_period_end = now() + make_interval(days => _trial_days),
      updated_at = now()
  where user_id = _user_id
  returning * into v_sub;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'subscription.trial_granted_by_owner', 'subscription', _user_id::text,
          jsonb_build_object('plan', 'pro', 'trial_days', _trial_days));
  return v_sub;
end;
$$;

revoke all on function public.start_pro_trial() from public, anon, authenticated;
grant execute on function public.owner_grant_pro_trial(uuid, integer) to authenticated;
