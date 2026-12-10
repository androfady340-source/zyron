drop policy if exists "Users delete own payment receipts" on storage.objects;
create policy "Users delete own payment receipts" on storage.objects for delete to authenticated
using (bucket_id='payment-receipts' and (storage.foldername(name))[1]=(select auth.uid())::text);

create unique index if not exists payment_requests_unique_active_reference
on public.payment_requests (lower(trim(transaction_reference)))
where status in ('pending','approved');