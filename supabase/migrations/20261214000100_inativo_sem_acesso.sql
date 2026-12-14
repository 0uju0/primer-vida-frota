-- Usuário desativado perde o acesso: as permissões de motorista passam a exigir perfil ativo.
create or replace function public.eu_ativo() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo)
$$;
revoke execute on function public.eu_ativo() from public, anon;
grant execute on function public.eu_ativo() to authenticated;

drop policy "logado le locais" on locais;        create policy "logado le locais" on locais for select to authenticated using (eu_ativo());
drop policy "logado le viaturas" on viaturas;    create policy "logado le viaturas" on viaturas for select to authenticated using (eu_ativo());
drop policy "logado le modelos" on checklist_modelo_itens; create policy "logado le modelos" on checklist_modelo_itens for select to authenticated using (eu_ativo());
drop policy "cria checklist proprio" on checklists; create policy "cria checklist proprio" on checklists for insert to authenticated with check (motorista_id = auth.uid() and eu_ativo());
drop policy "cria avaria propria" on avarias;    create policy "cria avaria propria" on avarias for insert to authenticated with check (motorista_id = auth.uid() and eu_ativo());
drop policy "cria abastecimento" on abastecimentos; create policy "cria abastecimento" on abastecimentos for insert to authenticated with check (feito_por = auth.uid() and eu_ativo());
