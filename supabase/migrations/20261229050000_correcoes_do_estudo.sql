-- Correções achadas ao escrever os POPs: dia no horário de Brasília, diesel sem repetição,
-- CNH vencida não inicia turno e motorista vê as próprias demandas.

-- O banco roda em UTC; o "hoje" da empresa é o de Brasília.
create or replace function public.hoje_br() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;
alter table rotas alter column data set default public.hoje_br();

-- Checklist vale para o dia em Brasília e por 12 h, para não cobrar de novo quem virou a noite no turno.
do $$
declare v text := pg_get_viewdef('public.v_alertas'::regclass); antes text := '((c.feito_em)::date = CURRENT_DATE)';
begin
  if position(antes in v) = 0 then raise exception 'v_alertas mudou: revise a regra do checklist'; end if;
  v := replace(v, antes, '(((c.feito_em at time zone ''America/Sao_Paulo'')::date = CURRENT_DATE) or c.feito_em > now() - interval ''12 hours'')');
  execute 'create or replace view public.v_alertas with (security_invoker = true) as ' || replace(v, 'CURRENT_DATE', 'public.hoje_br()');
end $$;

-- A mesma compra pode vir do motorista e do relatório do posto: fica um registro só, com os dados dos dois.
-- Mesma compra = mesma viatura, até 36 h de diferença, até R$ 1,00 e meio litro de diferença.
create or replace function public.juntar_abastecimento() returns trigger language plpgsql security definer set search_path = public as $$
declare par bigint; outra text;
begin
  if new.importado and not coalesce(eh_gestor(), false) and auth.uid() is not null then new.importado := false; end if; -- só o gestor importa
  if new.importado then
    if exists (select 1 from abastecimentos a where a.posto = new.posto and a.documento = new.documento and a.feito_em = new.feito_em) then return new; end if;
    select a.id into par from abastecimentos a
     where not a.importado and a.viatura_id = new.viatura_id and abs(a.valor - new.valor) <= 1
       and (a.litros is null or new.litros is null or abs(a.litros - new.litros) <= 0.5)
       and a.feito_em between new.feito_em - interval '36 hours' and new.feito_em + interval '36 hours'
     order by abs(extract(epoch from a.feito_em - new.feito_em)) limit 1 for update;
    if par is null then
      -- Mesmo valor e litros em outra viatura: provável placa trocada no posto. Entra, mas pede conferência.
      select v.prefixo into outra from abastecimentos a join viaturas v on v.id = a.viatura_id
       where not a.importado and a.viatura_id <> new.viatura_id and abs(a.valor - new.valor) <= 0.05 and abs(a.litros - new.litros) <= 0.1
         and a.feito_em between new.feito_em - interval '36 hours' and new.feito_em + interval '36 hours' limit 1;
      if outra is not null then new.conferir := concat_ws('; ', new.conferir, 'motorista lançou compra igual em ' || outra); end if;
      return new;
    end if;
    update abastecimentos a set posto = new.posto, documento = new.documento, feito_em = new.feito_em, produto = new.produto,
      motorista_nome = coalesce(new.motorista_nome, a.motorista_nome), valor = new.valor, litros = coalesce(new.litros, a.litros),
      km = coalesce(a.km, new.km), importado = true,
      conferir = case when a.km is null then new.conferir else nullif(regexp_replace(coalesce(new.conferir, ''), '(; )?km ausente ou fora do padrão', ''), '') end
     where a.id = par;
    return null;
  end if;

  if new.feito_por is distinct from auth.uid() or not eu_ativo() then return new; end if;
  select a.id into par from abastecimentos a
   where a.importado and a.feito_por is null and a.viatura_id = new.viatura_id and abs(a.valor - new.valor) <= 1
     and (a.litros is null or new.litros is null or abs(a.litros - new.litros) <= 0.5)
     and a.feito_em between new.feito_em - interval '36 hours' and new.feito_em + interval '36 hours'
   order by abs(extract(epoch from a.feito_em - new.feito_em)) limit 1 for update;
  if par is null then return new; end if;
  update abastecimentos a set feito_por = new.feito_por, km = coalesce(new.km, a.km),
    conferir = case when new.km is null then a.conferir else nullif(regexp_replace(coalesce(a.conferir, ''), '(; )?km ausente ou fora do padrão', ''), '') end
   where a.id = par;
  if new.km is not null then update viaturas set km_atual = greatest(km_atual, new.km) where id = new.viatura_id; end if;
  return null;
end $$;
revoke execute on function public.juntar_abastecimento() from public, anon, authenticated;
create trigger abastecimento_juntar before insert on abastecimentos for each row execute function public.juntar_abastecimento();

-- CNH vencida no cadastro impede iniciar turno. Vale o vencimento mais recente, caso a antiga ainda esteja lá.
create or replace function public.turno_exige_cnh() returns trigger language plpgsql security definer set search_path = public as $$
declare venc date;
begin
  select max(vencimento) into venc from motorista_documentos where motorista_id = new.motorista_id and tipo = 'CNH';
  if venc < hoje_br() then
    raise exception 'Sua CNH consta como vencida desde %. Fale com o gestor antes de dirigir.', to_char(venc, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.turno_exige_cnh() from public, anon, authenticated;
create trigger turno_cnh before insert on turnos for each row execute function public.turno_exige_cnh();

-- O motorista vê só as demandas em que ele é o responsável.
create policy "motorista le demandas proprias" on demandas for select to authenticated using (motorista_id = auth.uid() and eu_ativo());
