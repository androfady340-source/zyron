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
      status = 'expired',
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
