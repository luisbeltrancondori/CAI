-- =========================================================================
-- SCRIPT MAESTRO UNIFICADO - SISTEMA CAI (COMPROMISOS DE GESTIÓN)
-- =========================================================================

-- 1. CREACIÓN DE TABLAS BASE
CREATE TABLE public.cai_grupos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  orden integer DEFAULT 0,
  CONSTRAINT cai_grupos_pkey PRIMARY KEY (id)
);

CREATE TABLE public.cai_establecimientos (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  nivel character varying DEFAULT '1ER NIVEL'::character varying,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT cai_establecimientos_pkey PRIMARY KEY (id)
);

CREATE TABLE public.cai_indicadores (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  grupo_id uuid NOT NULL,
  numero_indicador character varying,
  descripcion text NOT NULL,
  numerador_explicacion text NOT NULL,
  denominador_explicacion text NOT NULL,
  CONSTRAINT cai_indicadores_pkey PRIMARY KEY (id),
  CONSTRAINT cai_indicadores_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES public.cai_grupos(id)
);

CREATE TABLE public.cai_config_establecimiento (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  establecimiento_id uuid NOT NULL,
  indicador_id uuid NOT NULL,
  gestion integer NOT NULL DEFAULT 2026,
  compromiso_gestion numeric NOT NULL,
  poblacion_programada numeric NOT NULL DEFAULT 0,
  CONSTRAINT cai_config_establecimiento_pkey PRIMARY KEY (id),
  CONSTRAINT cai_config_establecimiento_indicador_id_fkey FOREIGN KEY (indicador_id) REFERENCES public.cai_indicadores(id)
);

CREATE TABLE public.cai_registros_mensuales (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  establecimiento_id uuid NOT NULL,
  indicador_id uuid NOT NULL,
  gestion integer NOT NULL DEFAULT 2026,
  mes integer NOT NULL CHECK (mes >= 1 AND mes <= 12),
  valor_numerador numeric NOT NULL DEFAULT 0,
  valor_denominador numeric,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT cai_registros_mensuales_pkey PRIMARY KEY (id),
  CONSTRAINT cai_registros_mensuales_indicador_id_fkey FOREIGN KEY (indicador_id) REFERENCES public.cai_indicadores(id)
);

CREATE TABLE public.cai_operadores (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  usuario text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  contrasena_hash text,
  nombre_completo text NOT NULL,
  telefono text,
  establecimiento_id uuid,
  cedula text,
  estado text NOT NULL DEFAULT 'pendiente'::text CHECK (estado = ANY (ARRAY['pendiente'::text, 'activo'::text, 'rechazado'::text])),
  ultimo_acceso timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT cai_operadores_pkey PRIMARY KEY (id),
  CONSTRAINT cai_operadores_establecimiento_id_fkey FOREIGN KEY (establecimiento_id) REFERENCES public.cai_establecimientos(id)
);

CREATE TABLE public.cai_administradores (
  auth_user_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT cai_administradores_pkey PRIMARY KEY (auth_user_id),
  CONSTRAINT cai_administradores_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id)
);

-- 2. HABILITAR ROW LEVEL SECURITY (RLS)
ALTER TABLE public.cai_operadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cai_config_establecimiento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cai_registros_mensuales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cai_administradores ENABLE ROW LEVEL SECURITY;

-- 3. PERMISOS Y AUTORIZACIONES (GRANTS)
GRANT SELECT ON public.cai_grupos TO anon, authenticated;
GRANT SELECT ON public.cai_establecimientos TO anon, authenticated;
GRANT SELECT ON public.cai_indicadores TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON public.cai_config_establecimiento TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cai_registros_mensuales TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cai_operadores TO anon, authenticated;




-------------------20261023000000_cai_operadores_auth---------------------
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.cai_operadores (
  id uuid primary key default gen_random_uuid(),
  nombre_completo text not null,
  telefono text,
  establecimiento_id uuid not null references public.cai_establecimientos (id),
  usuario text not null,
  contrasena_hash text not null,
  created_at timestamptz not null default now(),
  constraint cai_operadores_nombre_completo_check
    check (length(trim(nombre_completo)) > 0),
  constraint cai_operadores_usuario_check
    check (length(trim(usuario)) > 0)
);

alter table public.cai_operadores
  add column if not exists contrasena_hash text,
  add column if not exists password_hash text;

create unique index if not exists cai_operadores_usuario_lower_uidx
  on public.cai_operadores (lower(usuario));

alter table public.cai_operadores enable row level security;
revoke all on table public.cai_operadores from anon, authenticated;

create or replace function public.cai_operador_login(
  p_usuario text,
  p_contrasena text
)
returns table (
  id uuid,
  nombre_completo text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  usuario text
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if coalesce(trim(p_usuario), '') = '' or coalesce(p_contrasena, '') = '' then
    raise exception 'Usuario o contraseña incorrectos.' using errcode = '28000';
  end if;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.telefono,
           operador.establecimiento_id,
           establecimiento.nombre,
           operador.usuario
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where lower(operador.usuario) = lower(trim(p_usuario))
       and coalesce(nullif(operador.password_hash, ''), operador.contrasena_hash) =
           extensions.crypt(
             p_contrasena,
             coalesce(nullif(operador.password_hash, ''), operador.contrasena_hash)
           );

  if not found then
    raise exception 'Usuario o contraseña incorrectos.' using errcode = '28000';
  end if;
end;
$$;

create or replace function public.cai_operador_registrar(
  p_nombre_completo text,
  p_telefono text,
  p_establecimiento_id uuid,
  p_usuario text,
  p_contrasena text
)
returns table (
  id uuid,
  nombre_completo text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  usuario text
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  operador_id uuid;
  password_digest text;
begin
  if coalesce(length(trim(p_nombre_completo)), 0) = 0 then
    raise exception 'Ingrese el nombre completo del operador.' using errcode = '22023';
  end if;

  if coalesce(length(trim(p_usuario)), 0) = 0 then
    raise exception 'Ingrese un nombre de usuario.' using errcode = '22023';
  end if;

  if p_contrasena is null or length(p_contrasena) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.' using errcode = '22023';
  end if;

  password_digest := extensions.crypt(p_contrasena, extensions.gen_salt('bf', 12));

  insert into public.cai_operadores (
    nombre_completo,
    telefono,
    establecimiento_id,
    usuario,
    contrasena_hash,
    password_hash
  )
  values (
    trim(p_nombre_completo),
    nullif(trim(coalesce(p_telefono, '')), ''),
    p_establecimiento_id,
    trim(p_usuario),
    password_digest,
    password_digest
  )
  returning cai_operadores.id into operador_id;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.telefono,
           operador.establecimiento_id,
           establecimiento.nombre,
           operador.usuario
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where operador.id = operador_id;
end;
$$;

revoke all on function public.cai_operador_login(text, text) from public;
revoke all on function public.cai_operador_registrar(text, text, uuid, text, text) from public;
grant execute on function public.cai_operador_login(text, text) to anon, authenticated;
grant execute on function public.cai_operador_registrar(text, text, uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';




-------------------20261023000100_add_operator_password_hash-------------------
alter table public.cai_operadores
  add column if not exists contrasena_hash text,
  add column if not exists password_hash text;

notify pgrst, 'reload schema';




-----------------------20261023000200_sync_operator_password_hashes--------------------
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.cai_operadores
  add column if not exists contrasena_hash text,
  add column if not exists password_hash text;

update public.cai_operadores
   set password_hash = coalesce(nullif(password_hash, ''), contrasena_hash),
       contrasena_hash = coalesce(nullif(contrasena_hash, ''), password_hash)
 where password_hash is null
    or contrasena_hash is null;

create or replace function public.cai_operador_login(
  p_usuario text,
  p_contrasena text
)
returns table (
  id uuid,
  nombre_completo text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  usuario text
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if coalesce(trim(p_usuario), '') = '' or coalesce(p_contrasena, '') = '' then
    raise exception 'Usuario o contraseña incorrectos.' using errcode = '28000';
  end if;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.telefono,
           operador.establecimiento_id,
           establecimiento.nombre,
           operador.usuario
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where lower(operador.usuario) = lower(trim(p_usuario))
       and coalesce(nullif(operador.password_hash, ''), operador.contrasena_hash) =
           extensions.crypt(
             p_contrasena,
             coalesce(nullif(operador.password_hash, ''), operador.contrasena_hash)
           );

  if not found then
    raise exception 'Usuario o contraseña incorrectos.' using errcode = '28000';
  end if;
end;
$$;

create or replace function public.cai_operador_registrar(
  p_nombre_completo text,
  p_telefono text,
  p_establecimiento_id uuid,
  p_usuario text,
  p_contrasena text
)
returns table (
  id uuid,
  nombre_completo text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  usuario text
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  operador_id uuid;
  password_digest text;
begin
  if coalesce(length(trim(p_nombre_completo)), 0) = 0 then
    raise exception 'Ingrese el nombre completo del operador.' using errcode = '22023';
  end if;

  if coalesce(length(trim(p_usuario)), 0) = 0 then
    raise exception 'Ingrese un nombre de usuario.' using errcode = '22023';
  end if;

  if p_contrasena is null or length(p_contrasena) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.' using errcode = '22023';
  end if;

  password_digest := extensions.crypt(p_contrasena, extensions.gen_salt('bf', 12));

  insert into public.cai_operadores (
    nombre_completo,
    telefono,
    establecimiento_id,
    usuario,
    contrasena_hash,
    password_hash
  )
  values (
    trim(p_nombre_completo),
    nullif(trim(coalesce(p_telefono, '')), ''),
    p_establecimiento_id,
    trim(p_usuario),
    password_digest,
    password_digest
  )
  returning cai_operadores.id into operador_id;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.telefono,
           operador.establecimiento_id,
           establecimiento.nombre,
           operador.usuario
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where operador.id = operador_id;
end;
$$;

notify pgrst, 'reload schema';



------------------------20261026000000_add_monthly_denominator---------------------
alter table public.cai_registros_mensuales
  add column if not exists valor_denominador numeric;

notify pgrst, 'reload schema';




----------------------20261027000000_manual_operator_approval----------------

alter table public.cai_operadores
  add column if not exists cedula text,
  add column if not exists estado text;

update public.cai_operadores
   set estado = 'activo'
 where estado is null;

alter table public.cai_operadores
  alter column estado set default 'pendiente',
  alter column estado set not null;

alter table public.cai_operadores
  drop constraint if exists cai_operadores_estado_check;

alter table public.cai_operadores
  add constraint cai_operadores_estado_check
  check (estado in ('pendiente', 'activo', 'rechazado'));

create unique index if not exists cai_operadores_cedula_lower_uidx
  on public.cai_operadores (lower(trim(cedula)))
  where cedula is not null and length(trim(cedula)) > 0;

alter table public.cai_operadores enable row level security;
revoke all on table public.cai_operadores from anon, authenticated;

drop function if exists public.cai_operador_login(text, text);
create function public.cai_operador_login(
  p_usuario text,
  p_contrasena text
)
returns table (
  id uuid,
  nombre_completo text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  usuario text,
  estado text
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if coalesce(trim(p_usuario), '') = '' or coalesce(p_contrasena, '') = '' then
    raise exception 'Usuario o contraseña incorrectos.' using errcode = '28000';
  end if;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.telefono,
           operador.establecimiento_id,
           establecimiento.nombre,
           operador.usuario,
           operador.estado
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where lower(operador.usuario) = lower(trim(p_usuario))
       and coalesce(nullif(operador.password_hash, ''), operador.contrasena_hash) =
           extensions.crypt(
             p_contrasena,
             coalesce(nullif(operador.password_hash, ''), operador.contrasena_hash)
           );

  if not found then
    raise exception 'Usuario o contraseña incorrectos.' using errcode = '28000';
  end if;
end;
$$;

drop function if exists public.cai_operador_registrar(text, text, uuid, text, text);
create function public.cai_operador_registrar(
  p_nombre_completo text,
  p_cedula text,
  p_telefono text,
  p_establecimiento_id uuid,
  p_usuario text,
  p_contrasena text
)
returns table (
  id uuid,
  nombre_completo text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  usuario text,
  estado text
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  operador_id uuid;
  password_digest text;
begin
  if coalesce(length(trim(p_nombre_completo)), 0) = 0 then
    raise exception 'Ingrese el nombre completo del operador.' using errcode = '22023';
  end if;

  if coalesce(length(trim(p_cedula)), 0) = 0 then
    raise exception 'Ingrese el número de cédula.' using errcode = '22023';
  end if;

  if coalesce(length(trim(p_usuario)), 0) = 0 then
    raise exception 'Ingrese un nombre de usuario.' using errcode = '22023';
  end if;

  if p_contrasena is null or length(p_contrasena) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.' using errcode = '22023';
  end if;

  password_digest := extensions.crypt(p_contrasena, extensions.gen_salt('bf', 12));

  insert into public.cai_operadores (
    nombre_completo,
    cedula,
    telefono,
    establecimiento_id,
    usuario,
    contrasena_hash,
    password_hash,
    estado
  )
  values (
    trim(p_nombre_completo),
    trim(p_cedula),
    nullif(trim(coalesce(p_telefono, '')), ''),
    p_establecimiento_id,
    trim(p_usuario),
    password_digest,
    password_digest,
    'pendiente'
  )
  returning cai_operadores.id into operador_id;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.telefono,
           operador.establecimiento_id,
           establecimiento.nombre,
           operador.usuario,
           operador.estado
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where operador.id = operador_id;
end;
$$;

create table if not exists public.cai_administradores (
  auth_user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cai_administradores enable row level security;
revoke all on table public.cai_administradores from anon, authenticated;

create or replace function public.cai_admin_es_autorizado()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.cai_administradores as administrador
     where administrador.auth_user_id = auth.uid()
  );
$$;

create or replace function public.cai_admin_solicitudes_pendientes()
returns table (
  id uuid,
  nombre_completo text,
  cedula text,
  telefono text,
  establecimiento_nombre text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar las solicitudes.' using errcode = '42501';
  end if;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.cedula,
           operador.telefono,
           establecimiento.nombre,
           operador.created_at
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where operador.estado = 'pendiente'
     order by operador.created_at asc;
end;
$$;

create or replace function public.cai_admin_resolver_solicitud(
  p_operador_id uuid,
  p_aprobar boolean
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  nuevo_estado text;
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar las solicitudes.' using errcode = '42501';
  end if;

  if p_aprobar is null then
    raise exception 'Debe indicar si la solicitud se aprueba o se rechaza.' using errcode = '22023';
  end if;

  nuevo_estado := case when p_aprobar then 'activo' else 'rechazado' end;

  update public.cai_operadores
     set estado = nuevo_estado
   where id = p_operador_id
     and estado = 'pendiente';

  if not found then
    raise exception 'La solicitud ya fue procesada o no existe.' using errcode = 'P0002';
  end if;

  return nuevo_estado;
end;
$$;

revoke all on function public.cai_operador_login(text, text) from public;
revoke all on function public.cai_operador_registrar(text, text, text, uuid, text, text) from public;
revoke all on function public.cai_admin_es_autorizado() from public, anon;
revoke all on function public.cai_admin_solicitudes_pendientes() from public, anon;
revoke all on function public.cai_admin_resolver_solicitud(uuid, boolean) from public, anon;

grant execute on function public.cai_operador_login(text, text) to anon, authenticated;
grant execute on function public.cai_operador_registrar(text, text, text, uuid, text, text) to anon, authenticated;
grant execute on function public.cai_admin_es_autorizado() to authenticated;
grant execute on function public.cai_admin_solicitudes_pendientes() to authenticated;
grant execute on function public.cai_admin_resolver_solicitud(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';



--------------------------20261110000000_include_operator_username_in_admin_requests----------------------------

drop function if exists public.cai_admin_solicitudes_pendientes();

create function public.cai_admin_solicitudes_pendientes()
returns table (
  id uuid,
  nombre_completo text,
  cedula text,
  usuario text,
  telefono text,
  establecimiento_nombre text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar las solicitudes.' using errcode = '42501';
  end if;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.cedula,
           operador.usuario,
           operador.telefono,
           establecimiento.nombre,
           operador.created_at
      from public.cai_operadores as operador
      join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     where operador.estado = 'pendiente'
     order by operador.created_at asc;
end;
$$;

revoke all on function public.cai_admin_solicitudes_pendientes() from public, anon;
grant execute on function public.cai_admin_solicitudes_pendientes() to authenticated;

notify pgrst, 'reload schema';



