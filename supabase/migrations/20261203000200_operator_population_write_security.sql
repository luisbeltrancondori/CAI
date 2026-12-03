do $$
begin
  if not exists (
    select 1
      from pg_policies
     where schemaname = 'public'
       and tablename = 'cai_config_establecimiento'
       and policyname = 'cai_config_establecimiento_admin_access'
       and permissive = 'PERMISSIVE'
       and cmd = 'ALL'
       and roles @> array['authenticated']::name[]
       and coalesce(qual, '') ilike '%cai_admin_es_autorizado%'
       and coalesce(with_check, '') ilike '%cai_admin_es_autorizado%'
  ) then
    raise exception 'Missing admin-only cai_config_establecimiento policy; apply the existing operator security migration first.';
  end if;

  if not exists (
    select 1
      from pg_policies
     where schemaname = 'public'
       and tablename = 'cai_config_establecimiento'
       and policyname = 'cai_config_establecimiento_authenticated_admin_only'
       and permissive = 'RESTRICTIVE'
       and cmd = 'ALL'
       and roles @> array['authenticated']::name[]
       and coalesce(qual, '') ilike '%cai_admin_es_autorizado%'
       and coalesce(with_check, '') ilike '%cai_admin_es_autorizado%'
  ) then
    raise exception 'Missing restrictive cai_config_establecimiento admin guard; apply the existing operator security migration first.';
  end if;

  if not exists (
    select 1
      from pg_policies
     where schemaname = 'public'
       and tablename = 'cai_config_establecimiento'
       and policyname = 'cai_config_establecimiento_public_read'
       and permissive = 'PERMISSIVE'
       and cmd = 'SELECT'
       and roles @> array['anon']::name[]
       and coalesce(qual, '') in ('true', '(true)')
  ) then
    raise exception 'Missing existing public-read cai_config_establecimiento policy; refusing to enable RLS without preserving report reads.';
  end if;
end;
$$;

alter table public.cai_config_establecimiento enable row level security;

grant select on public.cai_config_establecimiento to service_role;
grant insert (establecimiento_id, indicador_id, gestion, compromiso_gestion, poblacion_programada)
  on public.cai_config_establecimiento
  to service_role;
grant update (compromiso_gestion, poblacion_programada)
  on public.cai_config_establecimiento
  to service_role;
