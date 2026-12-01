create table if not exists public.cai_operador_sesiones (
  token_hash text primary key,
  operador_id uuid not null references public.cai_operadores(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint cai_operador_sesiones_token_hash_check check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint cai_operador_sesiones_expiry_check check (expires_at > created_at)
);

create index if not exists cai_operador_sesiones_operador_id_idx
  on public.cai_operador_sesiones (operador_id);

create index if not exists cai_operador_sesiones_expires_at_idx
  on public.cai_operador_sesiones (expires_at);

create table if not exists public.cai_operador_login_intentos (
  scope_hash text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  constraint cai_operador_login_intentos_scope_hash_check check (scope_hash ~ '^[0-9a-f]{64}$'),
  constraint cai_operador_login_intentos_attempts_check check (attempts >= 0)
);

create index if not exists cai_operador_login_intentos_window_idx
  on public.cai_operador_login_intentos (window_started_at);

alter table public.cai_operador_sesiones enable row level security;
revoke all on table public.cai_operador_sesiones from public, anon, authenticated;
grant all on table public.cai_operador_sesiones to service_role;

alter table public.cai_operador_login_intentos enable row level security;
revoke all on table public.cai_operador_login_intentos from public, anon, authenticated;
grant all on table public.cai_operador_login_intentos to service_role;

revoke all on function public.cai_operador_login(text, text) from public, anon, authenticated;
grant execute on function public.cai_operador_login(text, text) to service_role;

create or replace function public.cai_operador_login_throttle(
  p_scope_hash text,
  p_reset boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  total_attempts integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'No tiene permisos para esta operación.' using errcode = '42501';
  end if;

  if p_scope_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'El identificador de acceso no es válido.' using errcode = '22023';
  end if;

  if p_reset then
    delete from public.cai_operador_login_intentos
     where scope_hash = p_scope_hash;
    return true;
  end if;

  delete from public.cai_operador_login_intentos
   where window_started_at < now() - interval '1 day';

  insert into public.cai_operador_login_intentos (scope_hash, attempts, window_started_at)
  values (p_scope_hash, 1, now())
  on conflict (scope_hash) do update
     set attempts = case
           when cai_operador_login_intentos.window_started_at <= now() - interval '15 minutes' then 1
           else cai_operador_login_intentos.attempts + 1
         end,
         window_started_at = case
           when cai_operador_login_intentos.window_started_at <= now() - interval '15 minutes' then now()
           else cai_operador_login_intentos.window_started_at
         end
  returning attempts into total_attempts;

  return total_attempts <= 10;
end;
$$;

revoke all on function public.cai_operador_login_throttle(text, boolean) from public, anon, authenticated;
grant execute on function public.cai_operador_login_throttle(text, boolean) to service_role;

revoke insert, update, delete on public.cai_config_establecimiento from public, anon;
revoke insert, update, delete on public.cai_registros_mensuales from public, anon;

grant select, insert, update on public.cai_config_establecimiento to authenticated;
grant select, insert, update, delete on public.cai_registros_mensuales to authenticated;

drop policy if exists cai_config_establecimiento_admin_access on public.cai_config_establecimiento;
create policy cai_config_establecimiento_admin_access
  on public.cai_config_establecimiento
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_config_establecimiento_authenticated_admin_only on public.cai_config_establecimiento;
create policy cai_config_establecimiento_authenticated_admin_only
  on public.cai_config_establecimiento
  as restrictive
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_registros_mensuales_admin_access on public.cai_registros_mensuales;
create policy cai_registros_mensuales_admin_access
  on public.cai_registros_mensuales
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_registros_mensuales_authenticated_admin_only on public.cai_registros_mensuales;
create policy cai_registros_mensuales_authenticated_admin_only
  on public.cai_registros_mensuales
  as restrictive
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

notify pgrst, 'reload schema';
