-- The project-created RLS event trigger remains enabled; it is not a client RPC.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
