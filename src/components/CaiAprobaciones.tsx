import { useCallback, useEffect, useState } from 'react'
import { Check, RefreshCw, X } from 'lucide-react'
import logoGam from '../assets/logo gam.png'
import logoSus from '../assets/logo_SUS.png'
import { getSupabaseClient } from '../lib/supabaseClient'
import type { Database } from '../lib/database.types'

type Solicitud = Database['public']['Functions']['cai_admin_solicitudes_pendientes']['Returns'][number]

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

export function CaiAprobaciones({ adminEmail, error: authError = '', onSignOut }: CaiAprobacionesProps) {
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeSolicitudId, setActiveSolicitudId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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

  useEffect(() => {
    void loadSolicitudes()
  }, [loadSolicitudes])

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

  return (
    <main className="min-h-screen bg-[#f8fafc] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 border-t-4 border-t-[#b91c1c] bg-white px-5 py-5 shadow-sm sm:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <img src={logoGam} alt="" className="h-12 w-12 shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b91c1c]">
                Administración de acceso
              </p>
              <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">Solicitudes de operadores</h1>
              <p className="mt-1 truncate text-sm text-slate-500">{adminEmail}</p>
            </div>
          </div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <div className="flex items-center rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200">
              <img src={logoSus} alt="Sistema Único de Salud" className="h-8 w-auto object-contain" />
            </div>
            <button
              type="button"
              onClick={() => void loadSolicitudes()}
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
              <table className="min-w-[900px] w-full divide-y divide-slate-200 text-sm">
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
                        <span className="mt-1 block text-xs text-slate-500">C.I. {solicitud.cedula || '—'}</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">{solicitud.telefono || '—'}</td>
                      <td className="px-5 py-4 text-slate-700">{solicitud.establecimiento_nombre}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium' }).format(
                          new Date(solicitud.created_at),
                        )}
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
    </main>
  )
}
