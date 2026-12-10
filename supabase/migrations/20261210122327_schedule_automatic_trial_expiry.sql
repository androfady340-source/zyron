create extension if not exists pg_cron;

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
        status = 'expired',
        updated_at = now()
    where status = 'trialing'
      and trial_ends_at is not null
      and trial_ends_at <= now()
    returning user_id
  ),
  logged as (
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
    select null, 'subscription.trial_expired', 'subscription', user_id::text,
           jsonb_build_object('plan', 'pro', 'expired_at', now())
    from expired
    returning id
  )
  select count(*)::integer into v_expired from logged;
  return v_expired;
end;
$function$;

revoke all on function public.expire_due_trials() from public, anon, authenticated;

do $schedule$
begin
  if not exists (select 1 from cron.job where jobname = 'zyron-expire-due-trials') then
    perform cron.schedule(
      'zyron-expire-due-trials',
      '*/15 * * * *',
      'select public.expire_due_trials();'
    );
  end if;
end;
$schedule$;
