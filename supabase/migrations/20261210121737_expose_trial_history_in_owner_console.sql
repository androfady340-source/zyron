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
