drop policy if exists "Authenticated users read active plans" on public.plans;
create policy "Platform owners read plans"
on public.plans for select to authenticated
using ((select public.is_platform_owner()));
