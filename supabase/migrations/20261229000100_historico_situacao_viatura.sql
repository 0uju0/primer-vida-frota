-- Histórico da situação de cada viatura: base do cálculo de disponibilidade.
create table viatura_situacoes (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas on delete cascade,
  status viatura_status not null,
  desde timestamptz not null default now()
);
create index viatura_situacoes_viatura on viatura_situacoes (viatura_id, desde);
insert into viatura_situacoes (viatura_id, status) select id, status from viaturas;
create or replace function public.registrar_situacao() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into viatura_situacoes (viatura_id, status) values (new.id, new.status);
  end if;
  return new;
end $$;
revoke execute on function public.registrar_situacao() from public, anon, authenticated;
create trigger registrar_situacao after insert or update of status on viaturas for each row execute function public.registrar_situacao();
alter table viatura_situacoes enable row level security;
create policy "gestor le situacoes" on viatura_situacoes for select to authenticated using (eh_gestor());

-- Um motorista só pode ter um turno aberto; o km final não pode ser menor que o inicial.
create unique index turno_aberto_por_motorista on turnos (motorista_id) where fim is null;
alter table turnos add constraint turno_km_valido check (km_final is null or km_final >= km_inicial);
alter table demandas add constraint demanda_periodo_valido check (fim is null or fim >= inicio);
