create or replace function public.start_pro_trial()
returns public.subscriptions
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_sub public.subscriptions;
  v_trial_days integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select trial_days into v_trial_days from public.plans where code = 'pro' and is_active = true;
  if not found or coalesce(v_trial_days, 0) < 1 then raise exception 'The Pro trial is currently unavailable'; end if;
  select * into v_sub from public.subscriptions where user_id = auth.uid() for update;
  if not found then raise exception 'Subscription not found'; end if;
  if v_sub.trial_used_at is not null then raise exception 'The trial has already been used'; end if;
  if v_sub.plan_code <> 'free' or v_sub.status <> 'active' then raise exception 'A trial is only available to active Free accounts'; end if;
  update public.subscriptions
  set plan_code = 'pro', status = 'trialing', trial_used_at = now(),
      trial_ends_at = now() + make_interval(days => v_trial_days), started_at = now(),
      current_period_start = now(), current_period_end = now() + make_interval(days => v_trial_days),
      updated_at = now()
  where user_id = auth.uid() returning * into v_sub;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'subscription.trial_started', 'subscription', auth.uid()::text,
          jsonb_build_object('plan', 'pro', 'trial_days', v_trial_days));
  return v_sub;
end;
$function$;

create or replace function public.review_payment_request(
  _request_id uuid, _approve boolean, _reason text default null
)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_request public.payment_requests;
  v_plan public.plans;
begin
  if auth.uid() is null or not public.is_platform_owner() then raise exception 'Platform owner access required'; end if;
  select * into v_request from public.payment_requests where id = _request_id for update;
  if not found then raise exception 'Payment request not found'; end if;
  if v_request.status <> 'pending' then raise exception 'Payment request has already been reviewed'; end if;
  if not _approve and coalesce(length(trim(_reason)), 0) < 3 then raise exception 'A rejection reason is required'; end if;
  if _approve then
    select * into v_plan from public.plans where code = v_request.plan_code and is_active = true;
    if not found then raise exception 'The requested plan is no longer available'; end if;
    if v_request.plan_code <> 'business' and v_request.amount_egp <> v_plan.price_egp then
      raise exception 'Payment amount no longer matches the plan price';
    end if;
  end if;
  update public.payment_requests
  set status = case when _approve then 'approved' else 'rejected' end,
      review_reason = case when _approve then null else trim(_reason) end,
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = _request_id returning * into v_request;
  if _approve then
    insert into public.subscriptions(user_id, plan_code, status, started_at, current_period_start, current_period_end, trial_ends_at)
    values (v_request.user_id, v_request.plan_code, 'active', now(), now(), now() + interval '1 month', null)
    on conflict (user_id) do update
    set plan_code = excluded.plan_code, status = 'active', started_at = now(),
        current_period_start = now(), current_period_end = now() + interval '1 month',
        trial_ends_at = null, updated_at = now();
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when _approve then 'payment.approved' else 'payment.rejected' end,
          'payment_request', v_request.id::text,
          jsonb_build_object('user_id', v_request.user_id, 'plan', v_request.plan_code,
                             'amount_egp', v_request.amount_egp, 'reason', v_request.review_reason));
  return v_request;
end;
$function$;