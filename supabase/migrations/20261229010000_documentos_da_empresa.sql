-- Ajustes a partir das planilhas de 2026 e do modelo de instrução de trabalho da empresa.

-- Conta criada fora do cadastro feito pelo gestor nasce sem acesso.
create or replace function public.criar_perfil() returns trigger language plpgsql security definer set search_path = public as $$
declare primeiro boolean := not exists (select 1 from public.perfis);
begin
  insert into public.perfis (id, nome, perfil, ativo)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)),
          case when primeiro then 'gestor'::perfil_tipo else 'motorista'::perfil_tipo end, primeiro);
  return new;
end $$;

alter table viaturas add column modelo text, add column revisao_intervalo_km integer check (revisao_intervalo_km > 0);

-- Abastecimento: dados do relatório do posto. Km e litros podem faltar (leitura errada no posto; compra só de Arla).
alter table abastecimentos alter column km drop not null, alter column litros drop not null,
  add column posto text, add column produto text, add column documento text, add column motorista_nome text,
  add column importado boolean not null default false, add column conferir text;
alter table abastecimentos add constraint abastecimento_sem_repeticao unique (posto, documento, feito_em);

-- Manutenção: tipo de serviço, execução interna, cotações e autorização.
alter table ordens_servico add column categoria text, add column interno boolean not null default false,
  add column profissional text, add column horas numeric(6,2) check (horas >= 0), add column valor_economizado numeric(12,2) check (valor_economizado >= 0),
  add column autorizada_por uuid references perfis, add column autorizada_em timestamptz;
create table os_cotacoes (
  id bigint generated always as identity primary key,
  os_id bigint not null references ordens_servico on delete cascade,
  fornecedor text not null, valor numeric(12,2) not null check (valor >= 0),
  escolhida boolean not null default false,
  criado_em timestamptz not null default now()
);
create index os_cotacoes_os on os_cotacoes (os_id);
alter table os_cotacoes enable row level security;
create policy "gestor cotacoes" on os_cotacoes for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- Ocorrências: avaria, pane ou acidente. Nenhum dado que identifique paciente.
alter table avarias add column tipo text not null default 'avaria' check (tipo in ('avaria','pane','acidente')),
  add column local text, add column paciente_a_bordo boolean not null default false, add column providencias text;

-- Multas: o prazo entra no calendário e nos alertas.
create table multas (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  ocorrida_em timestamptz not null,
  descricao text not null, auto text, valor numeric(10,2) check (valor >= 0),
  motorista_id uuid references perfis,
  prazo date,
  status text not null default 'aberta' check (status in ('aberta','encaminhada','resolvida')),
  criado_em timestamptz not null default now()
);
alter table multas enable row level security;
create policy "gestor multas" on multas for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- Checklist em dois grupos: inspeção do veículo e materiais.
alter table checklist_modelo_itens add column grupo text not null default 'Materiais' check (grupo in ('Veículo','Materiais'));
update checklist_modelo_itens set grupo = 'Veículo' where descricao in ('Luzes e sirene','Pneus e estepe','Combustível acima de 1/4');
insert into checklist_modelo_itens (tipo, descricao, ordem, essencial, grupo)
select t.tipo, i.descricao, i.ordem, i.essencial, 'Veículo'
from (values ('basica'::viatura_tipo), ('uti'::viatura_tipo)) t(tipo)
cross join (values ('Freios', 101, true), ('Painel sem avisos acesos', 102, false), ('Carroceria, vidros, retrovisores e portas', 103, false),
  ('Cabine e compartimento limpos', 104, false), ('Documento do veículo e itens de segurança', 105, false)) i(descricao, ordem, essencial)
where not exists (select 1 from checklist_modelo_itens m where m.tipo = t.tipo and m.descricao = i.descricao);

do $$ begin
  execute 'create or replace view v_alertas with (security_invoker = true) as ' || rtrim(pg_get_viewdef('v_alertas'::regclass), '; ') || $v$
    union all select 'multa', v.prefixo, 'multa: prazo ' || case when m.prazo < current_date then 'venceu em ' else 'até ' end || to_char(m.prazo,'DD/MM/YYYY'),
      case when m.prazo - current_date <= 7 then 3 else 2 end
    from multas m join viaturas v on v.id = m.viatura_id where m.status = 'aberta' and m.prazo - current_date <= 30 $v$;
  execute 'create or replace view v_calendario with (security_invoker = true) as ' || rtrim(pg_get_viewdef('v_calendario'::regclass), '; ') || $v$
    union all select 'multa', m.id, m.prazo, 'prazo da multa: ' || m.descricao, 'documento', v.prefixo, 'aberta'
    from multas m join viaturas v on v.id = m.viatura_id where m.status = 'aberta' and m.prazo is not null $v$;
end $$;
