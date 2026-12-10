revoke execute on function public.handle_new_user_subscription() from public, anon, authenticated;
grant execute on function public.handle_new_user_subscription() to service_role;