-- Motoristas, ordem de serviço detalhada, parceiros, demandas, turnos e sugestões (estudo de 28/12/2026)
alter table perfis add column if not exists telefone text, add column if not exists cnh_categoria text,
  add column if not exists vinculo text check (vinculo in ('clt','terceirizado','autonomo')), add column if not exists observacao text;

create table motorista_documentos (
  id bigint generated always as identity primary key,
  motorista_id uuid not null references perfis on delete cascade,
  tipo text not null, vencimento date not null, observacao text
);

create table parceiros (
  id bigint generated always as identity primary key,
  nome text not null,
  categoria text not null default 'oficina',
  contato_nome text, telefone text, email text,
  endereco text, cidade text, lat double precision, lng double precision,
  contrato_vence date, avaliacao smallint check (avaliacao between 1 and 5),
  observacao text, ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table ordens_servico add column if not exists custo_pecas numeric(12,2) not null default 0,
  add column if not exists custo_mao_obra numeric(12,2) not null default 0,
  add column if not exists parceiro_id bigint references parceiros,
  add column if not exists anexo_path text,
  add column if not exists km_na_os integer;
create or replace function public.os_custo_total() returns trigger language plpgsql set search_path = public as $$
begin
  if new.custo_pecas > 0 or new.custo_mao_obra > 0 then new.custo := new.custo_pecas + new.custo_mao_obra; end if;
  return new;
end $$;
create trigger os_custo before insert or update on ordens_servico for each row execute function public.os_custo_total();

create table demandas (
  id bigint generated always as identity primary key,
  titulo text not null,
  tipo text not null default 'outro',
  inicio date not null, fim date, hora time,
  viatura_id bigint references viaturas, motorista_id uuid references perfis, parceiro_id bigint references parceiros,
  status text not null default 'aberta' check (status in ('aberta','feita','cancelada')),
  descricao text,
  criado_por uuid references perfis default auth.uid(),
  criado_em timestamptz not null default now()
);

create table turnos (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  motorista_id uuid not null references perfis default auth.uid(),
  km_inicial integer not null, km_final integer,
  inicio timestamptz not null default now(), fim timestamptz
);
create or replace function public.turno_km() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update viaturas set km_atual = greatest(km_atual, coalesce(new.km_final, new.km_inicial)) where id = new.viatura_id;
  return new;
end $$;
revoke execute on function public.turno_km() from public, anon, authenticated;
create trigger turno_km after insert or update on turnos for each row execute function public.turno_km();

create table sugestoes (
  id bigint generated always as identity primary key,
  texto text not null, pagina text,
  autor uuid references perfis default auth.uid(),
  criado_em timestamptz not null default now()
);

alter table motorista_documentos enable row level security;
alter table parceiros enable row level security;
alter table demandas enable row level security;
alter table turnos enable row level security;
alter table sugestoes enable row level security;
create policy "gestor mot docs" on motorista_documentos for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor parceiros" on parceiros for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor demandas" on demandas for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "cria turno proprio" on turnos for insert to authenticated with check (motorista_id = auth.uid() and eu_ativo());
create policy "atualiza turno proprio" on turnos for update to authenticated using (motorista_id = auth.uid() and eu_ativo()) with check (motorista_id = auth.uid());
create policy "le turno" on turnos for select to authenticated using (motorista_id = auth.uid() or eh_gestor());
create policy "gestor turnos" on turnos for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "envia sugestao" on sugestoes for insert to authenticated with check (autor = auth.uid() and eu_ativo());
create policy "gestor le sugestoes" on sugestoes for select to authenticated using (eh_gestor());

create or replace view v_alertas with (security_invoker = true) as
select 'documento' as origem, v.prefixo,
  d.tipo || case when d.vencimento < current_date then ' venceu em ' else ' vence em ' end || to_char(d.vencimento,'DD/MM/YYYY') as texto,
  case when d.vencimento - current_date <= 7 then 3 when d.vencimento - current_date <= 30 then 2 else 1 end as nivel
from documentos d join viaturas v on v.id = d.viatura_id where d.vencimento - current_date <= 90
union all
select 'inventario', v.prefixo, i.item || coalesce(' (lote '||i.lote||')','') || ' vence em ' || to_char(i.validade,'DD/MM/YYYY'),
  case when i.validade - current_date <= 7 then 3 else 2 end
from inventario_itens i join viaturas v on v.id = i.viatura_id where i.validade - current_date <= 30
union all
select 'estoque', v.prefixo, i.item || ' abaixo do mínimo (' || i.quantidade || ' de ' || i.minimo || ')', 2
from inventario_itens i join viaturas v on v.id = i.viatura_id where i.quantidade < i.minimo
union all
select 'revisao', v.prefixo,
  case when v.revisao_km <= v.km_atual then 'revisão por km atrasada (' || (v.km_atual - v.revisao_km) || ' km)'
       else 'revisão em ' || (v.revisao_km - v.km_atual) || ' km' end,
  case when v.revisao_km <= v.km_atual then 3 else 2 end
from viaturas v where v.status = 'operando' and v.revisao_km - v.km_atual <= 1500
union all
select 'revisao', v.prefixo,
  case when v.revisao_data < current_date then 'revisão por data atrasada desde ' else 'revisão por data em ' end || to_char(v.revisao_data,'DD/MM/YYYY'),
  case when v.revisao_data < current_date then 3 else 2 end
from viaturas v where v.status = 'operando' and v.revisao_data - current_date <= 15
union all
select 'checklist', v.prefixo, 'checklist do dia pendente', 2
from viaturas v where v.status = 'operando'
  and not exists (select 1 from checklists c where c.viatura_id = v.id and c.feito_em::date = current_date)
union all
select 'falta', u.prefixo, 'faltou no checklist de ' || to_char(u.feito_em at time zone 'America/Sao_Paulo','DD/MM HH24:MI') || ': ' || r.item,
  case when exists (select 1 from checklist_modelo_itens m where m.tipo = u.tipo and m.descricao = r.item and m.essencial) then 3 else 2 end
from (select distinct on (c.viatura_id) c.id, c.feito_em, v.prefixo, v.tipo
        from checklists c join viaturas v on v.id = c.viatura_id
       where v.status = 'operando' and c.feito_em > now() - interval '24 hours'
       order by c.viatura_id, c.feito_em desc) u
join checklist_respostas r on r.checklist_id = u.id and not r.ok
union all
select 'avaria', v.prefixo, 'avaria: ' || a.descricao, case when a.impede_uso then 3 else 2 end
from avarias a join viaturas v on v.id = a.viatura_id where a.status = 'aberta'
union all
select 'motorista', p.nome, d.tipo || case when d.vencimento < current_date then ' venceu em ' else ' vence em ' end || to_char(d.vencimento,'DD/MM/YYYY'),
  case when d.vencimento - current_date <= 7 then 3 when d.vencimento - current_date <= 30 then 2 else 1 end
from motorista_documentos d join perfis p on p.id = d.motorista_id where p.ativo and d.vencimento - current_date <= 90
union all
select 'parceiro', pa.nome, 'contrato ' || case when pa.contrato_vence < current_date then 'venceu em ' else 'vence em ' end || to_char(pa.contrato_vence,'DD/MM/YYYY'),
  case when pa.contrato_vence - current_date <= 7 then 3 else 2 end
from parceiros pa where pa.ativo and pa.contrato_vence - current_date <= 30;


create or replace view v_calendario with (security_invoker = true) as
select 'demanda'::text as origem, d.id, d.inicio as data, d.titulo, d.tipo, v.prefixo, d.status
from demandas d left join viaturas v on v.id = d.viatura_id where d.status <> 'cancelada'
union all select 'documento', d.id, d.vencimento, d.tipo || ' vence', 'documento', v.prefixo, 'aberta' from documentos d join viaturas v on v.id = d.viatura_id
union all select 'revisao', v.id, v.revisao_data, 'revisão por data', 'manutencao', v.prefixo, 'aberta' from viaturas v where v.revisao_data is not null and v.status <> 'baixada'
union all select 'oficina', o.id, o.retorno_previsto, 'retorno da oficina: ' || o.descricao, 'manutencao', v.prefixo, 'aberta' from ordens_servico o join viaturas v on v.id = o.viatura_id where o.status = 'aberta' and o.retorno_previsto is not null
union all select 'motorista', d.id, d.vencimento, d.tipo || ' de ' || p.nome, 'motorista', null::text, 'aberta' from motorista_documentos d join perfis p on p.id = d.motorista_id where p.ativo
union all select 'parceiro', pa.id, pa.contrato_vence, 'contrato de ' || pa.nome, 'parceiro', null::text, 'aberta' from parceiros pa where pa.ativo and pa.contrato_vence is not null;
