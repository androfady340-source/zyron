insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('payment-receipts','payment-receipts',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];

drop policy if exists "Users upload own payment receipts" on storage.objects;
create policy "Users upload own payment receipts" on storage.objects for insert to authenticated
with check (bucket_id='payment-receipts' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users read own payment receipts" on storage.objects;
create policy "Users read own payment receipts" on storage.objects for select to authenticated
using (bucket_id='payment-receipts' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Platform owners read payment receipts" on storage.objects;
create policy "Platform owners read payment receipts" on storage.objects for select to authenticated
using (bucket_id='payment-receipts' and public.is_platform_owner());

create or replace function public.submit_payment_request(
 _plan_code text,_amount_egp numeric,_transaction_reference text,_idempotency_key uuid,_receipt_path text default null
)
returns public.payment_requests language plpgsql security definer set search_path=public
as $function$
declare v_request public.payment_requests; v_plan public.plans; v_reference text; v_receipt text;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 v_reference := trim(coalesce(_transaction_reference,''));
 v_receipt := nullif(trim(coalesce(_receipt_path,'')),'');
 if length(v_reference)<4 or length(v_reference)>120 then raise exception 'Enter a valid transaction reference'; end if;
 if v_receipt is null or split_part(v_receipt,'/',1) <> auth.uid()::text or split_part(v_receipt,'/',2) = '' then
   raise exception 'A valid receipt upload is required';
 end if;
 if not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=v_receipt and owner_id=auth.uid()::text) then
   raise exception 'Receipt file was not found in your private uploads';
 end if;
 select * into v_plan from public.plans where code=_plan_code and is_active;
 if not found or _plan_code='free' then raise exception 'Invalid subscription plan'; end if;
 if _amount_egp is null or _amount_egp<=0 then raise exception 'Invalid payment amount'; end if;
 if _plan_code<>'business' and _amount_egp<>v_plan.price_egp then raise exception 'Payment amount does not match the selected plan'; end if;
 if exists(select 1 from public.payment_requests where transaction_reference=v_reference and status in ('pending','approved')) then
   raise exception 'This transaction reference has already been submitted';
 end if;
 insert into public.payment_requests(user_id,plan_code,amount_egp,transaction_reference,idempotency_key,receipt_path)
 values(auth.uid(),_plan_code,_amount_egp,v_reference,_idempotency_key,v_receipt)
 on conflict(user_id,idempotency_key) do update set idempotency_key=excluded.idempotency_key
 returning * into v_request;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'payment.submitted','payment_request',v_request.id::text,jsonb_build_object('plan',_plan_code,'amount_egp',_amount_egp));
 return v_request;
end;
$function$;

create or replace function public.get_owner_console_data()
returns jsonb language plpgsql security definer set search_path=public
as $function$
declare v_result jsonb;
begin
 if auth.uid() is null or not public.is_platform_owner() then raise exception 'Platform owner access required'; end if;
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