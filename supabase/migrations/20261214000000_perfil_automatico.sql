-- Cria o perfil automaticamente quando um usuário é criado no Supabase Auth.
-- O primeiro usuário vira gestor; os demais entram como motorista (o gestor muda depois).
create or replace function public.criar_perfil() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, perfil)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)),
          case when exists (select 1 from public.perfis) then 'motorista'::perfil_tipo else 'gestor'::perfil_tipo end);
  return new;
end $$;
revoke execute on function public.criar_perfil() from public, anon, authenticated;
create trigger ao_criar_usuario after insert on auth.users for each row execute function public.criar_perfil();
