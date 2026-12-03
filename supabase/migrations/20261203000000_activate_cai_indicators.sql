alter table public.cai_indicadores
  add column if not exists activo boolean not null default true;

create index if not exists cai_indicadores_activo_idx
  on public.cai_indicadores (activo);

do $$
declare
  rls_was_enabled boolean;
begin
  select relrowsecurity
    into rls_was_enabled
    from pg_class
   where oid = 'public.cai_indicadores'::regclass;

  if not rls_was_enabled then
    alter table public.cai_indicadores enable row level security;

    if not exists (
      select 1
        from pg_policies
       where schemaname = 'public'
         and tablename = 'cai_indicadores'
         and policyname = 'cai_indicadores_legacy_read'
    ) then
      execute 'create policy cai_indicadores_legacy_read
        on public.cai_indicadores
        for select
        to anon, authenticated
        using (true)';
    end if;
  end if;

  if not exists (
    select 1
      from pg_policies
     where schemaname = 'public'
       and tablename = 'cai_indicadores'
       and policyname = 'cai_indicadores_admin_update'
  ) then
    execute 'create policy cai_indicadores_admin_update
      on public.cai_indicadores
      for update
      to authenticated
      using (public.cai_admin_es_autorizado())
      with check (public.cai_admin_es_autorizado())';
  end if;

  if not exists (
    select 1
      from pg_policies
     where schemaname = 'public'
       and tablename = 'cai_indicadores'
       and policyname = 'cai_indicadores_admin_update_guard'
  ) then
    execute 'create policy cai_indicadores_admin_update_guard
      on public.cai_indicadores
      as restrictive
      for update
      to authenticated
      using (public.cai_admin_es_autorizado())
      with check (public.cai_admin_es_autorizado())';
  end if;
end;
$$;

grant update (activo) on public.cai_indicadores to authenticated;

notify pgrst, 'reload schema';
