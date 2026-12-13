-- Primer Vida · Gestão de frota e materiais · esquema inicial
-- Perfis: 'gestor' (tudo) e 'motorista' (checklist, avaria, abastecimento e o próprio histórico)

create type perfil_tipo as enum ('gestor','motorista');
create type viatura_status as enum ('operando','oficina','baixada');
create type viatura_tipo as enum ('basica','uti');
create type os_tipo as enum ('preventiva','corretiva');
create type os_status as enum ('aberta','concluida','cancelada');

create table perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text not null,
  perfil perfil_tipo not null default 'motorista',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table locais (
  id bigint generated always as identity primary key,
  nome text not null unique,
  tipo text not null default 'base' check (tipo in ('base','posto_fixo','evento'))
);

create table viaturas (
  id bigint generated always as identity primary key,
  prefixo text not null unique,            -- ex.: AMB-01
  placa text unique,
  tipo viatura_tipo not null default 'basica',
  status viatura_status not null default 'operando',
  local_id bigint references locais,
  km_atual integer not null default 0 check (km_atual >= 0),
  revisao_km integer,
  revisao_data date,
  criado_em timestamptz not null default now()
);

create table documentos (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas on delete cascade,
  tipo text not null,                      -- CRLV, Seguro, Vistoria, Extintor...
  vencimento date not null,
  arquivo_path text,
  unique (viatura_id, tipo)
);

-- modelos de checklist por tipo de viatura
create table checklist_modelo_itens (
  id bigint generated always as identity primary key,
  tipo viatura_tipo not null,
  descricao text not null,
  ordem integer not null default 0,
  ativo boolean not null default true
);

-- checklist enviado: imutável (trilha de auditoria)
create table checklists (
  id uuid primary key default gen_random_uuid(),
  viatura_id bigint not null references viaturas,
  motorista_id uuid not null references perfis default auth.uid(),
  turno text not null check (turno in ('dia','noite')),
  km integer,
  observacoes text,
  feito_em timestamptz not null,           -- hora no aparelho (pode ter sido offline)
  recebido_em timestamptz not null default now()
);
create table checklist_respostas (
  id bigint generated always as identity primary key,
  checklist_id uuid not null references checklists on delete cascade,
  item text not null,
  ok boolean not null,
  foto_path text
);

create table inventario_itens (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  item text not null,
  lote text,
  validade date,
  quantidade integer not null default 0 check (quantidade >= 0),
  minimo integer not null default 0
);
create table inventario_movimentos (
  id bigint generated always as identity primary key,
  item_id bigint not null references inventario_itens,
  tipo text not null check (tipo in ('entrada','saida','transferencia')),
  quantidade integer not null check (quantidade > 0),
  destino_viatura_id bigint references viaturas,
  feito_por uuid references perfis default auth.uid(),
  feito_em timestamptz not null default now()
);

create table avarias (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  motorista_id uuid not null references perfis default auth.uid(),
  descricao text not null,
  impede_uso boolean not null default false,
  foto_path text,
  status text not null default 'aberta' check (status in ('aberta','virou_os','descartada')),
  criado_em timestamptz not null default now()
);

create table ordens_servico (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  tipo os_tipo not null,
  descricao text not null,
  avaria_id bigint references avarias,
  aberta_em timestamptz not null default now(),
  retorno_previsto date,
  concluida_em timestamptz,
  custo numeric(12,2) not null default 0,
  status os_status not null default 'aberta',
  aberta_por uuid references perfis default auth.uid()
);

create table abastecimentos (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  litros numeric(8,2) not null check (litros > 0),
  valor numeric(10,2) not null check (valor >= 0),
  km integer not null,
  feito_por uuid references perfis default auth.uid(),
  feito_em timestamptz not null default now()
);

create table rotas (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references viaturas,
  trajeto text not null,
  data date not null default current_date,
  km_planejado numeric(8,1),
  min_planejado integer,
  km_realizado numeric(8,1),
  min_realizado integer,
  criado_por uuid references perfis default auth.uid()
);

create table alerta_destinatarios (
  id bigint generated always as identity primary key,
  email text not null unique,
  ativo boolean not null default true
);

-- ===== funções auxiliares =====
create or replace function eh_gestor() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and perfil = 'gestor' and ativo)
$$;

-- checklist imutável
create or replace function bloquear_alteracao() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'Registro de auditoria não pode ser alterado ou apagado'; end $$;
create trigger checklists_imutavel before update or delete on checklists for each row execute function bloquear_alteracao();
create trigger respostas_imutavel before update on checklist_respostas for each row execute function bloquear_alteracao();

-- km da viatura acompanha checklist e abastecimento
create or replace function atualizar_km() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.km is not null then update viaturas set km_atual = greatest(km_atual, new.km) where id = new.viatura_id; end if;
  return new;
end $$;
create trigger checklist_km after insert on checklists for each row execute function atualizar_km();
create trigger abastecimento_km after insert on abastecimentos for each row execute function atualizar_km();

-- avaria que impede uso tira a viatura de operação
create or replace function avaria_grave() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.impede_uso then update viaturas set status = 'oficina' where id = new.viatura_id; end if;
  return new;
end $$;
create trigger avarias_grave after insert on avarias for each row execute function avaria_grave();

-- ===== visão de alertas (usada pelo painel e pelo e-mail diário) =====
create or replace view v_alertas with (security_invoker = true) as
select 'documento' as origem, v.prefixo, d.tipo || ' vence em ' || to_char(d.vencimento,'DD/MM/YYYY') as texto,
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
select 'revisao', v.prefixo, 'revisão em ' || (v.revisao_km - v.km_atual) || ' km', 2
from viaturas v where v.status = 'operando' and v.revisao_km - v.km_atual <= 1500
union all
select 'checklist', v.prefixo, 'checklist do dia pendente', 2
from viaturas v where v.status = 'operando'
  and not exists (select 1 from checklists c where c.viatura_id = v.id and c.feito_em::date = current_date)
union all
select 'avaria', v.prefixo, 'avaria: ' || a.descricao, case when a.impede_uso then 3 else 2 end
from avarias a join viaturas v on v.id = a.viatura_id where a.status = 'aberta';

-- ===== segurança por linha (RLS) =====
alter table perfis enable row level security;
alter table locais enable row level security;
alter table viaturas enable row level security;
alter table documentos enable row level security;
alter table checklist_modelo_itens enable row level security;
alter table checklists enable row level security;
alter table checklist_respostas enable row level security;
alter table inventario_itens enable row level security;
alter table inventario_movimentos enable row level security;
alter table avarias enable row level security;
alter table ordens_servico enable row level security;
alter table abastecimentos enable row level security;
alter table rotas enable row level security;
alter table alerta_destinatarios enable row level security;

-- leitura comum a quem está logado (motorista precisa ver viaturas, locais e modelos)
create policy "logado le perfil proprio" on perfis for select to authenticated using (id = auth.uid() or eh_gestor());
create policy "gestor gerencia perfis" on perfis for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "logado le locais" on locais for select to authenticated using (true);
create policy "logado le viaturas" on viaturas for select to authenticated using (true);
create policy "logado le modelos" on checklist_modelo_itens for select to authenticated using (true);

-- gestor gerencia cadastros e operação
create policy "gestor locais" on locais for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor viaturas" on viaturas for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor documentos" on documentos for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor modelos" on checklist_modelo_itens for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor inventario" on inventario_itens for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor movimentos" on inventario_movimentos for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor os" on ordens_servico for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor rotas" on rotas for all to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "gestor destinatarios" on alerta_destinatarios for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- checklist: motorista cria e vê os seus; gestor vê todos. Ninguém altera (trigger).
create policy "cria checklist proprio" on checklists for insert to authenticated with check (motorista_id = auth.uid());
create policy "le checklist" on checklists for select to authenticated using (motorista_id = auth.uid() or eh_gestor());
create policy "cria respostas do proprio checklist" on checklist_respostas for insert to authenticated
  with check (exists (select 1 from checklists c where c.id = checklist_id and c.motorista_id = auth.uid()));
create policy "le respostas" on checklist_respostas for select to authenticated
  using (exists (select 1 from checklists c where c.id = checklist_id and (c.motorista_id = auth.uid() or eh_gestor())));

-- avaria e abastecimento: motorista registra; gestor gerencia
create policy "cria avaria propria" on avarias for insert to authenticated with check (motorista_id = auth.uid());
create policy "le avaria" on avarias for select to authenticated using (motorista_id = auth.uid() or eh_gestor());
create policy "gestor avaria" on avarias for update to authenticated using (eh_gestor()) with check (eh_gestor());
create policy "cria abastecimento" on abastecimentos for insert to authenticated with check (feito_por = auth.uid());
create policy "le abastecimento" on abastecimentos for select to authenticated using (feito_por = auth.uid() or eh_gestor());
create policy "gestor abastecimento" on abastecimentos for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- ===== armazenamento de fotos =====
insert into storage.buckets (id, name, public) values ('fotos','fotos', false) on conflict do nothing;
create policy "logado envia foto" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "le foto propria ou gestor" on storage.objects for select to authenticated using (bucket_id = 'fotos' and ((storage.foldername(name))[1] = auth.uid()::text or eh_gestor()));

-- ===== modelos iniciais de checklist =====
insert into checklist_modelo_itens (tipo, descricao, ordem)
select t.tipo::viatura_tipo, i.d, i.o from (values ('basica'),('uti')) t(tipo),
 (values ('Maleta de urgência lacrada',1),('Cilindro de oxigênio (pressão)',2),('DEA (bateria e pás)',3),('Prancha e colar cervical',4),
         ('Medicamentos dentro da validade',5),('Maca e cintos',6),('Luzes e sirene',7),('Pneus e estepe',8),('Combustível acima de 1/4',9)) i(d,o);
insert into checklist_modelo_itens (tipo, descricao, ordem) values
 ('uti','Monitor multiparâmetro',10),('uti','Ventilador mecânico',11),('uti','Bomba de infusão',12);
