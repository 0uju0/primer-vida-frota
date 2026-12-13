revoke execute on function public.atualizar_km() from public, anon, authenticated;
revoke execute on function public.avaria_grave() from public, anon, authenticated;
revoke execute on function public.bloquear_alteracao() from public, anon, authenticated;
revoke execute on function public.eh_gestor() from public, anon;
grant execute on function public.eh_gestor() to authenticated;
