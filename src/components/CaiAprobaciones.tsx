import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  Check,
  Copy,
  History,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserRound,
  UserX,
  Users,
  X,
} from 'lucide-react'
import logoGam from '../assets/logo gam.png'
import logoSus from '../assets/logo_SUS.png'
import { getSupabaseClient } from '../lib/supabaseClient'
import type { Database } from '../lib/database.types'
import { registrarAuditoria } from '../lib/auditoria'

type Solicitud = Database['public']['Functions']['cai_admin_solicitudes_pendientes']['Returns'][number]
type Operador = Database['public']['Functions']['cai_admin_listar_operadores']['Returns'][number]
type Administrador = Database['public']['Functions']['cai_admin_listar_administradores']['Returns'][number]
type RegistroAuditoria = Database['public']['Tables']['cai_auditoria']['Row']
type Establecimiento = Pick<
  Database['public']['Tables']['cai_establecimientos']['Row'],
  'id' | 'nombre'
>
type Pestaña = 'pendientes' | 'operadores' | 'administradores' | 'auditoria'
type Modal = 'password' | 'establecimiento' | null

type CaiAprobacionesProps = {
  adminEmail: string
  error?: string
  onSignOut: () => void
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message
    if (typeof message === 'string') return message
  }
  return 'Ocurrió un error inesperado.'
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium' }).format(new Date(date))
}

function formatDateTime(date: string): string {
  return new Intl.DateTimeFormat('es-BO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(date))
}

function generateTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*'
  const randomValues = new Uint32Array(16)
  window.crypto.getRandomValues(randomValues)
  return Array.from(randomValues, (value) => alphabet[value % alphabet.length]).join('')
}

const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'

export function CaiAprobaciones({
  adminEmail,
  error: authError = '',
  onSignOut,
}: CaiAprobacionesProps) {
  const [pestaña, setPestaña] = useState<Pestaña>('pendientes')
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [operadores, setOperadores] = useState<Operador[]>([])
  const [administradores, setAdministradores] = useState<Administrador[]>([])
  const [auditoria, setAuditoria] = useState<RegistroAuditoria[]>([])
  const [establecimientos, setEstablecimientos] = useState<Establecimiento[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeSolicitudId, setActiveSolicitudId] = useState('')
  const [activeOperatorId, setActiveOperatorId] = useState('')
  const [search, setSearch] = useState('')
  const [establishmentFilter, setEstablishmentFilter] = useState('')
  const [auditModuleFilter, setAuditModuleFilter] = useState('')
  const [auditSearch, setAuditSearch] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [modalOperator, setModalOperator] = useState<Operador | null>(null)
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [newEstablishmentId, setNewEstablishmentId] = useState('')

  const loadSolicitudes = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const { data, error: loadError } = await getSupabaseClient().rpc(
        'cai_admin_solicitudes_pendientes',
      )
      if (loadError) throw loadError
      setSolicitudes(data ?? [])
    } catch (loadError) {
      setError(`No se pudieron cargar las solicitudes pendientes: ${errorMessage(loadError)}`)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const loadOperadores = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const { data, error: loadError } = await getSupabaseClient().rpc(
        'cai_admin_listar_operadores',
      )
      if (loadError) throw loadError
      setOperadores(data ?? [])
    } catch (loadError) {
      setError(`No se pudieron cargar los operadores: ${errorMessage(loadError)}`)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const loadAdministradores = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const { data, error: loadError } = await getSupabaseClient().rpc(
        'cai_admin_listar_administradores',
      )
      if (loadError) throw loadError
      setAdministradores(data ?? [])
    } catch (loadError) {
      setError(`No se pudieron cargar los administradores: ${errorMessage(loadError)}`)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const loadAuditoria = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const { data, error: loadError } = await getSupabaseClient()
        .from('cai_auditoria')
        .select(
          'actor_tipo, actor_id, actor_nombre, accion, modulo, entidad, entidad_id, descripcion, datos_anteriores, datos_nuevos, establecimiento_id, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(250)
      if (loadError) throw loadError
      setAuditoria(data ?? [])
    } catch (loadError) {
      setError(`No se pudo cargar la auditoría: ${errorMessage(loadError)}`)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    async function loadEstablecimientos() {
      try {
        const { data, error: loadError } = await getSupabaseClient()
          .from('cai_establecimientos')
          .select('id, nombre')
          .eq('mostrar_en_cai', true)
          .order('nombre')
        if (loadError) throw loadError
        if (isMounted) setEstablecimientos(data ?? [])
      } catch (loadError) {
        if (isMounted) {
          setError(`No se pudieron cargar los establecimientos CAI: ${errorMessage(loadError)}`)
        }
      }
    }
    void loadEstablecimientos()
    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    if (pestaña === 'pendientes') void loadSolicitudes()
    if (pestaña === 'operadores') void loadOperadores()
    if (pestaña === 'administradores') void loadAdministradores()
    if (pestaña === 'auditoria') void loadAuditoria()
  }, [pestaña, loadSolicitudes, loadOperadores, loadAdministradores, loadAuditoria])

  async function resolveSolicitud(solicitud: Solicitud, aprobar: boolean) {
    setActiveSolicitudId(solicitud.id)
    setError('')
    setNotice('')
    try {
      const { error: resolveError } = await getSupabaseClient().rpc(
        'cai_admin_resolver_solicitud',
        {
          p_operador_id: solicitud.id,
          p_aprobar: aprobar,
        },
      )
      if (resolveError) throw resolveError
      const establecimientoId = establecimientos.find(
        (establecimiento) => establecimiento.nombre === solicitud.establecimiento_nombre,
      )?.id
      await registrarAuditoria(getSupabaseClient(), {
        actorTipo: 'admin',
        actorNombre: adminEmail,
        accion: aprobar ? 'solicitud_aprobada' : 'solicitud_rechazada',
        modulo: 'Usuarios',
        entidad: 'cai_operadores',
        entidadId: solicitud.id,
        descripcion: aprobar
          ? `Se aprobó la solicitud de ${solicitud.nombre_completo}.`
          : `Se rechazó la solicitud de ${solicitud.nombre_completo}.`,
        datosAnteriores: { estado: 'pendiente' },
        datosNuevos: { estado: aprobar ? 'activo' : 'rechazado' },
        establecimientoId: establecimientoId,
      })
      setNotice(
        aprobar
          ? `La cuenta de ${solicitud.nombre_completo} fue aprobada.`
          : `La solicitud de ${solicitud.nombre_completo} fue rechazada.`,
      )
      await loadSolicitudes()
    } catch (resolveError) {
      setError(`No se pudo procesar la solicitud: ${errorMessage(resolveError)}`)
    } finally {
      setActiveSolicitudId('')
    }
  }

  function openModal(nextModal: Exclude<Modal, null>, operador: Operador) {
    setModalOperator(operador)
    setModal(nextModal)
    setTemporaryPassword('')
    setNewEstablishmentId(operador.establecimiento_id)
    setError('')
    setNotice('')
  }

  function closeModal() {
    setModal(null)
    setModalOperator(null)
    setTemporaryPassword('')
    setNewEstablishmentId('')
  }

  async function savePassword() {
    if (!modalOperator || temporaryPassword.length < 8) {
      setError('La contraseña temporal debe tener al menos 8 caracteres.')
      return
    }
    setActiveOperatorId(modalOperator.id)
    setError('')
    setNotice('')
    try {
      const { error: resetError } = await getSupabaseClient().rpc(
        'cai_admin_resetear_password_operador',
        {
          p_operador_id: modalOperator.id,
          p_nueva_password: temporaryPassword,
        },
      )
      if (resetError) throw resetError
      await registrarAuditoria(getSupabaseClient(), {
        actorTipo: 'admin',
        actorNombre: adminEmail,
        accion: 'password_reseteada',
        modulo: 'Usuarios',
        entidad: 'cai_operadores',
        entidadId: modalOperator.id,
        descripcion: `Se reseteó la contraseña de ${modalOperator.nombre_completo}.`,
        datosNuevos: { password_reseteada: true },
        establecimientoId: modalOperator.establecimiento_id,
      })
      setNotice(`Se actualizó la contraseña de ${modalOperator.nombre_completo}.`)
      closeModal()
    } catch (resetError) {
      setError(`No se pudo resetear la contraseña: ${errorMessage(resetError)}`)
    } finally {
      setActiveOperatorId('')
    }
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(temporaryPassword)
      setNotice('La contraseña temporal se copió al portapapeles.')
      setError('')
    } catch (copyError) {
      setError(`No se pudo copiar la contraseña: ${errorMessage(copyError)}`)
    }
  }

  async function saveEstablishment() {
    if (!modalOperator || !newEstablishmentId) {
      setError('Seleccione un establecimiento.')
      return
    }
    setActiveOperatorId(modalOperator.id)
    setError('')
    setNotice('')
    try {
      const { error: updateError } = await getSupabaseClient().rpc(
        'cai_admin_cambiar_establecimiento_operador',
        {
          p_operador_id: modalOperator.id,
          p_establecimiento_id: newEstablishmentId,
        },
      )
      if (updateError) throw updateError
      const selectedEstablishment = establecimientos.find(
        (establecimiento) => establecimiento.id === newEstablishmentId,
      )
      await registrarAuditoria(getSupabaseClient(), {
        actorTipo: 'admin',
        actorNombre: adminEmail,
        accion: 'establecimiento_cambiado',
        modulo: 'Usuarios',
        entidad: 'cai_operadores',
        entidadId: modalOperator.id,
        descripcion: `Se cambió el establecimiento de ${modalOperator.nombre_completo} a ${selectedEstablishment?.nombre ?? 'el establecimiento seleccionado'}.`,
        datosAnteriores: {
          establecimiento_id: modalOperator.establecimiento_id,
        },
        datosNuevos: {
          establecimiento_id: newEstablishmentId,
        },
        establecimientoId: newEstablishmentId,
      })
      setNotice(
        `Se asignó ${modalOperator.nombre_completo} a ${selectedEstablishment?.nombre ?? 'el establecimiento seleccionado'}.`,
      )
      closeModal()
      await loadOperadores()
    } catch (updateError) {
      setError(`No se pudo cambiar el establecimiento: ${errorMessage(updateError)}`)
    } finally {
      setActiveOperatorId('')
    }
  }

  async function toggleOperatorStatus(operador: Operador) {
    if (operador.estado !== 'activo' && operador.estado !== 'inactivo') return
    const newStatus = operador.estado === 'activo' ? 'inactivo' : 'activo'
    setActiveOperatorId(operador.id)
    setError('')
    setNotice('')
    try {
      const { error: updateError } = await getSupabaseClient().rpc(
        'cai_admin_cambiar_estado_operador',
        {
          p_operador_id: operador.id,
          p_nuevo_estado: newStatus,
        },
      )
      if (updateError) throw updateError
      await registrarAuditoria(getSupabaseClient(), {
        actorTipo: 'admin',
        actorNombre: adminEmail,
        accion: newStatus === 'activo' ? 'operador_activado' : 'operador_desactivado',
        modulo: 'Usuarios',
        entidad: 'cai_operadores',
        entidadId: operador.id,
        descripcion: `Se ${newStatus === 'activo' ? 'activó' : 'desactivó'} la cuenta de ${operador.nombre_completo}.`,
        datosAnteriores: { estado: operador.estado },
        datosNuevos: { estado: newStatus },
        establecimientoId: operador.establecimiento_id,
      })
      setNotice(
        newStatus === 'activo'
          ? `Se activó la cuenta de ${operador.nombre_completo}.`
          : `Se desactivó la cuenta de ${operador.nombre_completo}.`,
      )
      await loadOperadores()
    } catch (updateError) {
      setError(`No se pudo cambiar el estado de la cuenta: ${errorMessage(updateError)}`)
    } finally {
      setActiveOperatorId('')
    }
  }

  const filteredOperators = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es')
    return operadores.filter((operador) => {
      const matchesSearch =
        !normalizedSearch ||
        operador.nombre_completo.toLocaleLowerCase('es').includes(normalizedSearch) ||
        operador.usuario.toLocaleLowerCase('es').includes(normalizedSearch)
      const matchesEstablishment =
        !establishmentFilter || operador.establecimiento_id === establishmentFilter
      return matchesSearch && matchesEstablishment
    })
  }, [operadores, search, establishmentFilter])

  const filteredAuditEntries = useMemo(() => {
    const normalizedSearch = auditSearch.trim().toLocaleLowerCase('es')
    return auditoria.filter((entry) => {
      const matchesModule = !auditModuleFilter || entry.modulo === auditModuleFilter
      const searchableText = [
        entry.actor_nombre,
        entry.actor_tipo,
        entry.accion,
        entry.modulo,
        entry.entidad,
        entry.entidad_id,
        entry.descripcion,
        JSON.stringify(entry.datos_anteriores ?? {}),
        JSON.stringify(entry.datos_nuevos ?? {}),
      ]
        .join(' ')
        .toLocaleLowerCase('es')
      return matchesModule && (!normalizedSearch || searchableText.includes(normalizedSearch))
    })
  }, [auditoria, auditModuleFilter, auditSearch])

  function refreshCurrentTab() {
    if (pestaña === 'pendientes') void loadSolicitudes()
    if (pestaña === 'operadores') void loadOperadores()
    if (pestaña === 'administradores') void loadAdministradores()
    if (pestaña === 'auditoria') void loadAuditoria()
  }

  const tabs: { id: Pestaña; label: string; icon: typeof Users }[] = [
    { id: 'pendientes', label: 'Solicitudes pendientes', icon: UserRound },
    { id: 'operadores', label: 'Operadores', icon: Users },
    { id: 'administradores', label: 'Administradores', icon: ShieldCheck },
    { id: 'auditoria', label: 'Auditoría', icon: History },
  ]

  return (
    <main className="min-h-screen bg-[#f8fafc] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 border-t-4 border-t-[#b91c1c] bg-white px-5 py-5 shadow-sm sm:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <img src={logoGam} alt="" className="h-12 w-12 shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b91c1c]">
                Administración de acceso
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">Usuarios</h1>
              <p className="mt-1 truncate text-sm text-slate-500">{adminEmail}</p>
            </div>
          </div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <div className="flex items-center rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200">
              <img src={logoSus} alt="Sistema Único de Salud" className="h-8 w-auto object-contain" />
            </div>
            <button
              type="button"
              onClick={refreshCurrentTab}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={16} aria-hidden="true" />
              Actualizar
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-xl bg-[#b91c1c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-[#b91c1c] focus:ring-offset-2"
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        {authError && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {authError}
          </div>
        )}
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-3 sm:px-6">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={pestaña === id}
                onClick={() => {
                  setError('')
                  setNotice('')
                  setPestaña(id)
                }}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition ${
                  pestaña === id
                    ? 'border-[#b91c1c] text-[#b91c1c]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {pestaña === 'pendientes' && (
            <>
              <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
                <h2 className="text-lg font-bold text-slate-900">Cuentas pendientes de aprobación</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Verifique la identidad y el centro de salud antes de aprobar el acceso.
                </p>
              </div>
              {isLoading ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">Cargando solicitudes…</p>
              ) : solicitudes.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">
                  No hay solicitudes pendientes de aprobación.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">Nombre completo</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Usuario / Cédula</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Teléfono</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Establecimiento</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Fecha</th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {solicitudes.map((solicitud) => (
                        <tr key={solicitud.id}>
                          <th scope="row" className="px-5 py-4 text-left font-semibold text-slate-800">
                            {solicitud.nombre_completo}
                          </th>
                          <td className="px-5 py-4 text-slate-700">
                            <span className="block">{solicitud.usuario}</span>
                            <span className="mt-1 block text-xs text-slate-500">
                              C.I. {solicitud.cedula || '—'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                            {solicitud.telefono || '—'}
                          </td>
                          <td className="px-5 py-4 text-slate-700">
                            {solicitud.establecimiento_nombre}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                            {formatDate(solicitud.created_at)}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => void resolveSolicitud(solicitud, true)}
                                disabled={Boolean(activeSolicitudId)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <Check size={15} aria-hidden="true" />
                                {activeSolicitudId === solicitud.id ? 'Procesando…' : 'Aprobar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void resolveSolicitud(solicitud, false)}
                                disabled={Boolean(activeSolicitudId)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <X size={15} aria-hidden="true" />
                                Rechazar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {pestaña === 'operadores' && (
            <>
              <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 sm:px-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Operadores</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Cuentas de centros de salud asociadas a establecimientos CAI.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <label className="relative block flex-1">
                    <Search
                      size={17}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <span className="sr-only">Buscar por nombre o usuario</span>
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Buscar por nombre o usuario"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <Building2 size={17} aria-hidden="true" className="shrink-0 text-slate-400" />
                    <span className="sr-only">Filtrar por establecimiento</span>
                    <select
                      value={establishmentFilter}
                      onChange={(event) => setEstablishmentFilter(event.target.value)}
                      className="min-w-56 rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20"
                    >
                      <option value="">Todos los establecimientos CAI</option>
                      {establecimientos.map((establecimiento) => (
                        <option key={establecimiento.id} value={establecimiento.id}>
                          {establecimiento.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              {isLoading ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">Cargando operadores…</p>
              ) : filteredOperators.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">
                  No se encontraron operadores con esos criterios.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1050px] divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">Operador</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Teléfono</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Establecimiento</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Estado</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Registro</th>
                        <th scope="col" className="px-5 py-3 text-right font-semibold">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOperators.map((operador) => (
                        <tr key={operador.id}>
                          <th scope="row" className="px-5 py-4 text-left font-semibold text-slate-800">
                            <span className="block">{operador.nombre_completo}</span>
                            <span className="mt-1 block text-xs font-normal text-slate-500">
                              {operador.usuario}
                            </span>
                          </th>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                            {operador.telefono || '—'}
                          </td>
                          <td className="px-5 py-4 text-slate-700">
                            {operador.establecimiento_nombre}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                operador.estado === 'activo'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : operador.estado === 'pendiente'
                                    ? 'bg-amber-50 text-amber-700'
                                    : operador.estado === 'rechazado'
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {operador.estado === 'activo'
                                ? 'Activo'
                                : operador.estado === 'inactivo'
                                  ? 'Desactivado'
                                  : operador.estado === 'rechazado'
                                    ? 'Rechazado'
                                    : 'Pendiente'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                            {formatDate(operador.created_at)}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openModal('establecimiento', operador)}
                                disabled={Boolean(activeOperatorId)}
                                className={buttonClass}
                                title="Cambiar establecimiento"
                              >
                                <Building2 size={15} aria-hidden="true" />
                                Establecimiento
                              </button>
                              <button
                                type="button"
                                onClick={() => openModal('password', operador)}
                                disabled={Boolean(activeOperatorId)}
                                className={buttonClass}
                                title="Resetear contraseña"
                              >
                                <KeyRound size={15} aria-hidden="true" />
                                Contraseña
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleOperatorStatus(operador)}
                                disabled={
                                  Boolean(activeOperatorId) ||
                                  (operador.estado !== 'activo' && operador.estado !== 'inactivo')
                                }
                                className={`${buttonClass} ${
                                  operador.estado === 'activo'
                                    ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                    : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                }`}
                                title={
                                  operador.estado !== 'activo' && operador.estado !== 'inactivo'
                                    ? operador.estado === 'pendiente'
                                      ? 'Procese la solicitud pendiente en la primera pestaña'
                                      : 'Una cuenta rechazada no se activa desde esta acción'
                                    : operador.estado === 'activo'
                                      ? 'Desactivar cuenta'
                                      : 'Activar cuenta'
                                }
                              >
                                {operador.estado === 'activo' || operador.estado === 'rechazado' ? (
                                  <UserX size={15} aria-hidden="true" />
                                ) : (
                                  <UserCheck size={15} aria-hidden="true" />
                                )}
                                {operador.estado === 'activo'
                                  ? 'Desactivar'
                                  : operador.estado === 'inactivo'
                                    ? 'Activar'
                                    : operador.estado === 'rechazado'
                                      ? 'Rechazado'
                                      : 'Pendiente'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {pestaña === 'administradores' && (
            <>
              <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
                <h2 className="text-lg font-bold text-slate-900">Administradores</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Cuentas administrativas vinculadas a Supabase Auth. Los operadores no se promueven desde esta lista.
                </p>
              </div>
              {isLoading ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">
                  Cargando administradores…
                </p>
              ) : administradores.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">
                  No hay administradores registrados.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">Auth User ID</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Correo</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Creado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {administradores.map((administrador) => (
                        <tr key={administrador.auth_user_id}>
                          <th
                            scope="row"
                            className="break-all px-5 py-4 text-left font-mono text-xs font-medium text-slate-700"
                          >
                            {administrador.auth_user_id}
                          </th>
                          <td className="px-5 py-4 text-slate-700">{administrador.email || '—'}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                            {formatDate(administrador.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {pestaña === 'auditoria' && (
            <>
              <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 sm:px-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Auditoría</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Últimos 250 movimientos registrados en el sistema.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <label>
                    <span className="sr-only">Filtrar por módulo</span>
                    <select
                      value={auditModuleFilter}
                      onChange={(event) => setAuditModuleFilter(event.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20 sm:w-56"
                    >
                      <option value="">Todos los módulos</option>
                      <option value="Usuarios">Usuarios</option>
                      <option value="Registro de Datos">Registro de Datos</option>
                    </select>
                  </label>
                  <label className="relative block flex-1">
                    <Search
                      size={17}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <span className="sr-only">Buscar en auditoría</span>
                    <input
                      value={auditSearch}
                      onChange={(event) => setAuditSearch(event.target.value)}
                      placeholder="Buscar usuario, acción o descripción"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20"
                    />
                  </label>
                </div>
              </div>
              {isLoading ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">
                  Cargando auditoría…
                </p>
              ) : filteredAuditEntries.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">
                  No hay movimientos que coincidan con los filtros.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[950px] divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">Fecha y hora</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Usuario</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Módulo / Acción</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Descripción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAuditEntries.map((entry, index) => (
                        <tr key={`${entry.created_at}-${entry.actor_id}-${entry.entidad_id}-${index}`}>
                          <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                            {formatDateTime(entry.created_at)}
                          </td>
                          <td className="px-5 py-4">
                            <span className="block font-semibold text-slate-800">
                              {entry.actor_nombre}
                            </span>
                            <span
                              className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                entry.actor_tipo === 'admin'
                                  ? 'bg-violet-50 text-violet-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {entry.actor_tipo === 'admin' ? 'Admin' : 'Operador'}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span className="block font-semibold text-slate-800">{entry.modulo}</span>
                            <span className="mt-1 block text-xs text-slate-500">{entry.accion}</span>
                          </td>
                          <td className="whitespace-normal px-5 py-4 text-slate-700">
                            {entry.descripcion}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>

        <footer className="mt-8 border-t border-slate-200 py-6 text-center">
          <p className="text-sm font-semibold text-slate-700">Gobierno Autónomo Municipal de Montero</p>
          <p className="mt-1 text-xs text-slate-500">
            Montero · Santa Cruz · Bolivia · Secretaría Municipal de Salud
          </p>
          <p className="mt-2 text-xs font-medium italic text-slate-600">Juntos por una mejor ciudad.</p>
          <p className="mt-2 text-[11px] text-slate-400">
            © 2026 Soluciones Informáticas LBC. Todos los derechos reservados. · Contacto: 62108877
          </p>
        </footer>
      </div>

      {modal && modalOperator && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !activeOperatorId) closeModal()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="usuario-modal-titulo"
            className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="usuario-modal-titulo" className="text-lg font-bold text-slate-900">
                  {modal === 'password' ? 'Resetear contraseña' : 'Cambiar establecimiento'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">{modalOperator.nombre_completo}</p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={closeModal}
                disabled={Boolean(activeOperatorId)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {modal === 'password' ? (
              <div className="mt-5">
                <label htmlFor="temporary-password" className="text-sm font-semibold text-slate-700">
                  Contraseña temporal
                </label>
                <input
                  id="temporary-password"
                  type="text"
                  autoComplete="new-password"
                  value={temporaryPassword}
                  onChange={(event) => setTemporaryPassword(event.target.value)}
                  minLength={8}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20"
                />
                <p className="mt-2 text-xs text-slate-500">Debe tener al menos 8 caracteres.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        setTemporaryPassword(generateTemporaryPassword())
                        setError('')
                      } catch (generationError) {
                        setError(`No se pudo generar la contraseña: ${errorMessage(generationError)}`)
                      }
                    }}
                    className={buttonClass}
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    Generar aleatoria
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyPassword()}
                    disabled={!temporaryPassword}
                    className={buttonClass}
                  >
                    <Copy size={15} aria-hidden="true" />
                    Copiar
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <label htmlFor="new-establishment" className="text-sm font-semibold text-slate-700">
                  Establecimiento CAI
                </label>
                <select
                  id="new-establishment"
                  value={newEstablishmentId}
                  onChange={(event) => setNewEstablishmentId(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-2 focus:ring-[#b91c1c]/20"
                >
                  {establecimientos.map((establecimiento) => (
                    <option key={establecimiento.id} value={establecimiento.id}>
                      {establecimiento.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                disabled={Boolean(activeOperatorId)}
                className={buttonClass}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void (modal === 'password' ? savePassword() : saveEstablishment())}
                disabled={Boolean(activeOperatorId) || (modal === 'password' && temporaryPassword.length < 8)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {activeOperatorId ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
