-- Ejecutar en SQL Editor de Supabase para habilitar la administración de usuarios.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.cai_operadores
  drop constraint if exists cai_operadores_estado_check;

alter table public.cai_operadores
  add constraint cai_operadores_estado_check
  check (estado in ('pendiente', 'activo', 'rechazado', 'inactivo'));

create or replace function public.cai_admin_listar_operadores()
returns table (
  id uuid,
  nombre_completo text,
  usuario text,
  telefono text,
  establecimiento_id uuid,
  establecimiento_nombre text,
  estado text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar usuarios.' using errcode = '42501';
  end if;

  return query
    select operador.id,
           operador.nombre_completo,
           operador.usuario,
           operador.telefono,
           operador.establecimiento_id,
           coalesce(establecimiento.nombre, 'Sin establecimiento'),
           operador.estado,
           operador.created_at
      from public.cai_operadores as operador
      left join public.cai_establecimientos as establecimiento
        on establecimiento.id = operador.establecimiento_id
     order by operador.nombre_completo, operador.usuario;
end;
$$;

create or replace function public.cai_admin_listar_administradores()
returns table (
  auth_user_id uuid,
  email text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar usuarios.' using errcode = '42501';
  end if;

  return query
    select administrador.auth_user_id,
           usuario_auth.email::text,
           administrador.created_at
      from public.cai_administradores as administrador
      left join auth.users as usuario_auth
        on usuario_auth.id = administrador.auth_user_id
     order by administrador.created_at desc;
end;
$$;

create or replace function public.cai_admin_cambiar_establecimiento_operador(
  p_operador_id uuid,
  p_establecimiento_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar usuarios.' using errcode = '42501';
  end if;

  if p_operador_id is null or p_establecimiento_id is null then
    raise exception 'Debe seleccionar operador y establecimiento.' using errcode = '22023';
  end if;

  if not exists (
    select 1
      from public.cai_establecimientos as establecimiento
     where establecimiento.id = p_establecimiento_id
       and establecimiento.mostrar_en_cai = true
  ) then
    raise exception 'El establecimiento no está habilitado para CAI.' using errcode = '22023';
  end if;

  update public.cai_operadores
     set establecimiento_id = p_establecimiento_id
   where id = p_operador_id;

  if not found then
    raise exception 'El operador no existe.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.cai_admin_resetear_password_operador(
  p_operador_id uuid,
  p_nueva_password text
)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  nuevo_hash text;
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar usuarios.' using errcode = '42501';
  end if;

  if p_operador_id is null or p_nueva_password is null or length(p_nueva_password) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.' using errcode = '22023';
  end if;

  nuevo_hash := extensions.crypt(p_nueva_password, extensions.gen_salt('bf', 12));

  update public.cai_operadores
     set password_hash = nuevo_hash,
         contrasena_hash = nuevo_hash
   where id = p_operador_id;

  if not found then
    raise exception 'El operador no existe.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.cai_admin_cambiar_estado_operador(
  p_operador_id uuid,
  p_nuevo_estado text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.cai_admin_es_autorizado() then
    raise exception 'No tiene permisos para administrar usuarios.' using errcode = '42501';
  end if;

  if p_nuevo_estado is null or p_nuevo_estado not in ('activo', 'inactivo') then
    raise exception 'El estado solicitado no es válido.' using errcode = '22023';
  end if;

  update public.cai_operadores
     set estado = p_nuevo_estado
   where id = p_operador_id
     and estado in ('activo', 'inactivo');

  if not found then
    raise exception 'El operador no existe o no tiene un estado activable.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.cai_admin_listar_operadores() from public, anon;
revoke all on function public.cai_admin_listar_administradores() from public, anon;
revoke all on function public.cai_admin_cambiar_establecimiento_operador(uuid, uuid) from public, anon;
revoke all on function public.cai_admin_resetear_password_operador(uuid, text) from public, anon;
revoke all on function public.cai_admin_cambiar_estado_operador(uuid, text) from public, anon;

grant execute on function public.cai_admin_listar_operadores() to authenticated;
grant execute on function public.cai_admin_listar_administradores() to authenticated;
grant execute on function public.cai_admin_cambiar_establecimiento_operador(uuid, uuid) to authenticated;
grant execute on function public.cai_admin_resetear_password_operador(uuid, text) to authenticated;
grant execute on function public.cai_admin_cambiar_estado_operador(uuid, text) to authenticated;

notify pgrst, 'reload schema';
