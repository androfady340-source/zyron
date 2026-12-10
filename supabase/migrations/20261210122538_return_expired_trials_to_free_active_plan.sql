create or replace function public.get_my_plan_usage()
returns table(
  plan_code text,
  subscription_status text,
  monthly_limit integer,
  analyses_used bigint,
  max_file_size_bytes bigint,
  period_start timestamptz,
  period_end timestamptz,
  trial_ends_at timestamptz
)
language plpgsql
volatile
security definer
set search_path to 'public'
as $function$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.subscriptions as sub
  set plan_code = 'free',
      status = 'active',
      updated_at = now()
  where sub.user_id = (select auth.uid())
    and sub.status = 'trialing'
    and sub.trial_ends_at is not null
    and sub.trial_ends_at <= now();

  return query
  select s.plan_code, s.status, p.monthly_analysis_limit,
    (select count(*) from public.analyses a
      where a.user_id = (select auth.uid())
        and a.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
        and a.created_at < (date_trunc('month', now() at time zone 'utc') + interval '1 month') at time zone 'utc'),
    p.max_file_size_bytes, s.current_period_start, s.current_period_end, s.trial_ends_at
  from public.subscriptions s
  join public.plans p on p.code = s.plan_code
  where s.user_id = (select auth.uid());
end;
$function$;

create or replace function public.get_owner_console_data()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_result jsonb;
begin
 if auth.uid() is null or not public.is_platform_owner() then
   raise exception 'Platform owner access required';
 end if;

 update public.subscriptions
 set plan_code='free', status='active', updated_at=now()
 where status='trialing' and trial_ends_at is not null and trial_ends_at <= now();

 select jsonb_build_object(
  'metrics',jsonb_build_object(
   'users',(select count(*) from auth.users),
   'workspaces',(select count(*) from public.workspaces),
   'active_subscriptions',(select count(*) from public.subscriptions where status in ('active','trialing')),
   'pending_payments',(select count(*) from public.payment_requests where status='pending'),
   'collected_egp',coalesce((select sum(amount_egp) from public.payment_requests where status='approved'),0)
  ),
  'plans',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,'price_egp',price_egp,'monthly_analysis_limit',monthly_analysis_limit,'max_file_size_bytes',max_file_size_bytes,'trial_days',trial_days,'is_active',is_active) order by code) from public.plans),'[]'::jsonb),
  'users',coalesce((select jsonb_agg(jsonb_build_object(
    'id',u.id,'email',u.email,'display_name',coalesce(p.display_name,''),'created_at',u.created_at,
    'plan_code',s.plan_code,'subscription_status',s.status,
    'trial_ends_at',s.trial_ends_at,'trial_used_at',s.trial_used_at,
    'workspace_count',(select count(*) from public.workspaces w where w.owner_id=u.id)
  ) order by u.created_at desc) from auth.users u left join public.profiles p on p.id=u.id left join public.subscriptions s on s.user_id=u.id),'[]'::jsonb),
  'payments',coalesce((select jsonb_agg(jsonb_build_object(
    'id',pr.id,'user_id',pr.user_id,'email',u.email,'plan_code',pr.plan_code,'amount_egp',pr.amount_egp,
    'transaction_reference',pr.transaction_reference,'receipt_path',pr.receipt_path,
    'status',pr.status,'review_reason',pr.review_reason,'created_at',pr.created_at
  ) order by pr.created_at desc) from public.payment_requests pr join auth.users u on u.id=pr.user_id),'[]'::jsonb),
  'audit',coalesce((select jsonb_agg(jsonb_build_object('id',id,'action',action,'entity_type',entity_type,'entity_id',entity_id,'details',details,'created_at',created_at) order by created_at desc) from (select * from public.audit_logs order by created_at desc limit 30) recent),'[]'::jsonb),
  'payment_phone',(select value from public.app_settings where key='payment_phone')
 ) into v_result;
 return v_result;
end;
$function$;

create or replace function public.expire_due_trials()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_expired integer := 0;
begin
  with expired as (
    update public.subscriptions
    set plan_code = 'free',
        status = 'active',
        updated_at = now()
    where status = 'trialing'
      and trial_ends_at is not null
      and trial_ends_at <= now()
    returning user_id
  ),
  logged as (
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
    select null, 'subscription.trial_expired', 'subscription', user_id::text,
           jsonb_build_object('plan', 'free', 'expired_at', now())
    from expired
    returning id
  )
  select count(*)::integer into v_expired from logged;
  return v_expired;
end;
$function$;
