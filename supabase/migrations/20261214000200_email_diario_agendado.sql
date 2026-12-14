-- E-mail diário de alertas às 7h (horário de Brasília = 10h UTC), autenticado por um segredo que só existe no banco.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
create table if not exists privado.config (chave text primary key, valor text not null);
insert into privado.config values ('cron_secret', encode(gen_random_bytes(24),'hex')) on conflict do nothing;
create or replace function privado.cron_secret() returns text language sql stable security definer set search_path = '' as $$
  select valor from privado.config where chave = 'cron_secret'
$$;
grant usage on schema privado to service_role;
grant select on privado.config to service_role;
create or replace function public.confere_cron(segredo text) returns boolean language sql stable security definer set search_path = '' as $$
  select segredo is not null and segredo = privado.cron_secret()
$$;
revoke execute on function public.confere_cron(text) from public, anon, authenticated;
grant execute on function public.confere_cron(text) to service_role;
-- troque a URL abaixo se o projeto mudar
select cron.schedule('alertas-email-diario', '0 10 * * *', $$
  select net.http_post(
    url := 'https://evrcphelosvqjhjmuhid.supabase.co/functions/v1/alertas-email',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret', privado.cron_secret()),
    body := '{}'::jsonb)
$$);
