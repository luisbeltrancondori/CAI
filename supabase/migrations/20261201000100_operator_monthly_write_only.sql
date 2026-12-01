alter table public.cai_config_establecimiento enable row level security;
alter table public.cai_registros_mensuales enable row level security;

-- Public reads remain global as requested; public and anonymous writes are revoked.
revoke insert, update, delete on public.cai_config_establecimiento from public, anon;
revoke insert, update, delete on public.cai_registros_mensuales from public, anon;

grant select on public.cai_config_establecimiento to anon;
grant select on public.cai_registros_mensuales to anon;
grant select, insert, update on public.cai_config_establecimiento to authenticated;
grant select, insert, update, delete on public.cai_registros_mensuales to authenticated;
grant all on public.cai_config_establecimiento to service_role;
grant all on public.cai_registros_mensuales to service_role;

-- Operators use cai-access, which validates their opaque session and scopes service-role writes.
-- Do not grant direct table writes to anon or authenticated operator accounts.
drop policy if exists cai_config_establecimiento_admin_access
  on public.cai_config_establecimiento;
create policy cai_config_establecimiento_admin_access
  on public.cai_config_establecimiento
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_config_establecimiento_authenticated_admin_only
  on public.cai_config_establecimiento;
create policy cai_config_establecimiento_authenticated_admin_only
  on public.cai_config_establecimiento
  as restrictive
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_config_establecimiento_public_read
  on public.cai_config_establecimiento;
create policy cai_config_establecimiento_public_read
  on public.cai_config_establecimiento
  for select
  to anon
  using (true);

drop policy if exists cai_registros_mensuales_admin_access
  on public.cai_registros_mensuales;
create policy cai_registros_mensuales_admin_access
  on public.cai_registros_mensuales
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_registros_mensuales_authenticated_admin_only
  on public.cai_registros_mensuales;
create policy cai_registros_mensuales_authenticated_admin_only
  on public.cai_registros_mensuales
  as restrictive
  for all
  to authenticated
  using (public.cai_admin_es_autorizado())
  with check (public.cai_admin_es_autorizado());

drop policy if exists cai_registros_mensuales_public_read
  on public.cai_registros_mensuales;
create policy cai_registros_mensuales_public_read
  on public.cai_registros_mensuales
  for select
  to anon
  using (true);

notify pgrst, 'reload schema';
