import type { Database, Json } from './database.types'

type AuditArgs = Database['public']['Functions']['cai_registrar_auditoria']['Args']

type AuditClient = {
  rpc: (
    functionName: 'cai_registrar_auditoria',
    args: AuditArgs,
  ) => PromiseLike<{ error: { message: string } | null }>
  auth?: {
    getSession: () => PromiseLike<{
      data: { session: { user: { id: string } } | null }
      error: { message: string } | null
    }>
  }
}

export type AuditEvent = {
  actorTipo: 'admin' | 'operador'
  actorId?: string
  actorNombre: string
  accion: string
  modulo: string
  entidad: string
  entidadId: string
  descripcion: string
  datosAnteriores?: Json | null
  datosNuevos?: Json | null
  establecimientoId?: string | null
}

export async function registrarAuditoria(
  supabase: AuditClient,
  event: AuditEvent,
): Promise<void> {
  try {
    const actorId = event.actorId ?? (await supabase.auth?.getSession())?.data.session?.user.id
    if (!actorId) {
      throw new Error('No se pudo identificar al usuario que realiza la acción.')
    }

    const { error } = await supabase.rpc('cai_registrar_auditoria', {
      p_actor_tipo: event.actorTipo,
      p_actor_id: actorId,
      p_actor_nombre: event.actorNombre,
      p_accion: event.accion,
      p_modulo: event.modulo,
      p_entidad: event.entidad,
      p_entidad_id: event.entidadId,
      p_descripcion: event.descripcion,
      p_datos_anteriores: event.datosAnteriores ?? null,
      p_datos_nuevos: event.datosNuevos ?? null,
      p_establecimiento_id: event.establecimientoId ?? null,
    })
    if (error) throw error
  } catch (error) {
    console.error('No se pudo registrar el evento de auditoría:', error)
  }
}
