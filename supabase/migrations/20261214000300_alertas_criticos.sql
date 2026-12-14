-- Itens essenciais no checklist, alertas de revisão por data e de itens faltando,
-- e aviso imediato (a cada 10 min) dos alertas críticos novos.
alter table checklist_modelo_itens add column if not exists essencial boolean not null default false;
update checklist_modelo_itens set essencial = true
 where descricao in ('Maleta de urgência lacrada','Cilindro de oxigênio (pressão)','DEA (bateria e pás)','Monitor multiparâmetro','Ventilador mecânico');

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
from avarias a join viaturas v on v.id = a.viatura_id where a.status = 'aberta';

-- registro dos críticos já avisados, para não repetir o aviso
create table if not exists privado.alertas_avisados (chave text primary key, avisado_em timestamptz not null default now());
create or replace function public.registrar_avisos(chaves text[]) returns text[] language plpgsql security definer set search_path = '' as $$
declare novos text[];
begin
  delete from privado.alertas_avisados where not (chave = any(chaves));
  with ins as (insert into privado.alertas_avisados(chave) select unnest(chaves) on conflict do nothing returning chave)
  select coalesce(array_agg(chave), '{}') into novos from ins;
  return novos;
end $$;
revoke execute on function public.registrar_avisos(text[]) from public, anon, authenticated;
grant execute on function public.registrar_avisos(text[]) to service_role;

select cron.schedule('alertas-criticos', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://evrcphelosvqjhjmuhid.supabase.co/functions/v1/alertas-email',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret', privado.cron_secret()),
    body := '{"modo":"criticos"}'::jsonb)
$$);
