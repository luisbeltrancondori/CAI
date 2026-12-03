import { useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Printer, Search, Settings, ToggleLeft, ToggleRight } from 'lucide-react'
import { getSupabaseClient } from '../lib/supabaseClient'
import type { Database } from '../lib/database.types'

type Indicador = Pick<
  Database['public']['Tables']['cai_indicadores']['Row'],
  'id' | 'grupo_id' | 'numero_indicador' | 'descripcion' | 'activo'
>
type Grupo = Pick<Database['public']['Tables']['cai_grupos']['Row'], 'id' | 'nombre' | 'orden'>
type EstadoFiltro = 'todos' | 'activos' | 'inactivos'

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message
    if (typeof message === 'string') return message
  }
  return 'Ocurrió un error inesperado.'
}

function compareIndicators(first: Indicador, second: Indicador): number {
  const firstNumber = Number(first.numero_indicador)
  const secondNumber = Number(second.numero_indicador)
  if (Number.isFinite(firstNumber) && Number.isFinite(secondNumber) && firstNumber !== secondNumber) {
    return firstNumber - secondNumber
  }
  return collator.compare(first.numero_indicador, second.numero_indicador)
}

export function ConfiguracionIndicadores() {
  const [indicadores, setIndicadores] = useState<Indicador[]>([])
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set())
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<EstadoFiltro>('todos')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [issuedAt, setIssuedAt] = useState('')

  useEffect(() => {
    let active = true

    async function loadCatalogos() {
      setIsLoading(true)
      setError('')
      try {
        const supabase = getSupabaseClient()
        const [indicatorsResponse, groupsResponse] = await Promise.all([
          supabase
            .from('cai_indicadores')
            .select('id, grupo_id, numero_indicador, descripcion, activo'),
          supabase.from('cai_grupos').select('id, nombre, orden').order('orden'),
        ])
        if (indicatorsResponse.error) throw indicatorsResponse.error
        if (groupsResponse.error) throw groupsResponse.error
        if (active) {
          setIndicadores((indicatorsResponse.data ?? []).sort(compareIndicators))
          setGrupos(groupsResponse.data ?? [])
        }
      } catch (loadError) {
        if (active) setError(`No se pudo cargar la configuración: ${errorMessage(loadError)}`)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadCatalogos()
    return () => {
      active = false
    }
  }, [])

  const activeCount = indicadores.filter((indicador) => indicador.activo).length
  const normalizedSearch = search.trim().toLocaleLowerCase('es')
  const filteredGroups = useMemo(
    () =>
      grupos
        .map((grupo) => ({
          grupo,
          indicadores: indicadores
            .filter((indicador) => indicador.grupo_id === grupo.id)
            .filter((indicador) => {
              const matchesFilter =
                filter === 'todos' ||
                (filter === 'activos' && indicador.activo) ||
                (filter === 'inactivos' && !indicador.activo)
              const matchesSearch =
                !normalizedSearch ||
                indicador.numero_indicador.toLocaleLowerCase('es').includes(normalizedSearch) ||
                indicador.descripcion.toLocaleLowerCase('es').includes(normalizedSearch)
              return matchesFilter && matchesSearch
            })
            .sort(compareIndicators),
        }))
        .filter(({ indicadores: groupIndicators }) => groupIndicators.length > 0),
    [filter, grupos, indicadores, normalizedSearch],
  )
  const printGroups = useMemo(
    () =>
      grupos
        .map((grupo) => ({
          grupo,
          indicadores: indicadores
            .filter((indicador) => indicador.grupo_id === grupo.id)
            .sort(compareIndicators),
        }))
        .filter(({ indicadores: groupIndicators }) => groupIndicators.length > 0),
    [grupos, indicadores],
  )

  function printPlanilla() {
    flushSync(() => {
      setIssuedAt(new Intl.DateTimeFormat('es-BO', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date()))
    })
    window.print()
  }

  async function toggleIndicator(indicador: Indicador) {
    const nextActive = !indicador.activo
    setError('')
    setNotice('')
    setSavingIds((current) => new Set(current).add(indicador.id))
    setIndicadores((current) =>
      current.map((item) => (item.id === indicador.id ? { ...item, activo: nextActive } : item)),
    )

    try {
      const { data, error: updateError } = await getSupabaseClient()
        .from('cai_indicadores')
        .update({ activo: nextActive })
        .eq('id', indicador.id)
        .select('id')
        .single()
      if (updateError) throw updateError
      if (!data) throw new Error('No se confirmó la actualización del indicador.')
      setNotice(`Indicador ${indicador.numero_indicador} ${nextActive ? 'activado' : 'desactivado'} correctamente.`)
    } catch (updateError) {
      setIndicadores((current) =>
        current.map((item) => (item.id === indicador.id ? { ...item, activo: indicador.activo } : item)),
      )
      setError(`No se pudo actualizar el indicador ${indicador.numero_indicador}: ${errorMessage(updateError)}`)
    } finally {
      setSavingIds((current) => {
        const next = new Set(current)
        next.delete(indicador.id)
        return next
      })
    }
  }

  const filterOptions: { value: EstadoFiltro; label: string }[] = [
    { value: 'todos', label: 'Todos' },
    { value: 'activos', label: 'Activos' },
    { value: 'inactivos', label: 'Inactivos' },
  ]

  return (
    <section className="space-y-5 print:space-y-3 print:text-black">
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-[#256C4C] bg-white p-5 shadow-sm sm:p-6 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-emerald-50 p-3 text-[#256C4C]">
              <Settings size={22} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Indicadores para reportes de cobertura</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Los cambios afectan qué indicadores aparecen en cobertura; los registros históricos se conservan.
              </p>
            </div>
          </div>
          <p
            className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-bold text-[#256C4C]"
            aria-live="polite"
          >
            {activeCount} / {indicadores.length} activos
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 print:hidden">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 print:hidden">
          {notice}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between print:hidden">
        <label className="relative block w-full sm:max-w-md">
          <Search size={17} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <span className="sr-only">Buscar por número o descripción</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por número o descripción"
            className="w-full rounded-xl border-slate-200 py-2.5 pl-10 pr-3 text-sm focus:border-[#256C4C] focus:ring-[#256C4C]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtrar indicadores">
          {filterOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#256C4C] focus:ring-offset-1 ${
                filter === option.value
                  ? 'bg-[#256C4C] text-white'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {option.label}
            </button>
          ))}
          <button
            type="button"
            onClick={printPlanilla}
            disabled={isLoading || indicadores.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#256C4C] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#1e563d] focus:outline-none focus:ring-2 focus:ring-[#256C4C] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Printer size={16} aria-hidden="true" />
            Imprimir planilla
          </button>
        </div>
      </div>

      <header className="hidden border-b-2 border-black pb-3 print:block print:break-inside-avoid">
        <p className="text-xs font-bold uppercase tracking-wide">Gobierno Autónomo Municipal de Montero · CAI</p>
        <h1 className="mt-1 text-xl font-bold">Planilla de configuración de indicadores</h1>
        <p className="mt-1 text-sm">Comité de Análisis de Información · Gestión 2026</p>
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
          <p><span className="font-semibold">Emisión:</span> <time>{issuedAt || '—'}</time></p>
          <p><span className="font-semibold">Indicadores:</span> {indicadores.length}</p>
          <p><span className="font-semibold">Activos actuales:</span> {activeCount}</p>
          <p><span className="font-semibold">Alcance:</span> Catálogo completo</p>
        </div>
      </header>

      {isLoading ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 print:hidden">
          Cargando indicadores…
        </p>
      ) : indicadores.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 print:hidden">
          No hay indicadores disponibles.
        </p>
      ) : filteredGroups.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 print:hidden">
          No hay indicadores que coincidan con la búsqueda y el filtro seleccionados.
        </p>
      ) : (
        <div className="space-y-4 print:hidden">
          {filteredGroups.map(({ grupo, indicadores: groupIndicators }) => {
            const allGroupIndicators = indicadores.filter((indicador) => indicador.grupo_id === grupo.id)
            const groupActiveCount = allGroupIndicators.filter((indicador) => indicador.activo).length
            const groupTotalCount = allGroupIndicators.length
            return (
              <section key={grupo.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:break-inside-avoid">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3 sm:px-5">
                  <h3 className="font-bold text-slate-800">{grupo.nombre}</h3>
                  <span className="text-xs font-semibold text-slate-500">
                    {groupActiveCount} / {groupTotalCount} activos
                  </span>
                </header>
                <ul className="divide-y divide-slate-100">
                  {groupIndicators.map((indicador) => {
                    const isSaving = savingIds.has(indicador.id)
                    return (
                      <li key={indicador.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5 print:break-inside-avoid">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800">
                            <span className="mr-2 text-[#256C4C]">{indicador.numero_indicador}.</span>
                            {indicador.descripcion}
                          </p>
                          <p className={`mt-1 text-xs font-medium ${indicador.activo ? 'text-[#256C4C]' : 'text-slate-500'}`}>
                            {indicador.activo ? 'Activo en reportes' : 'Inactivo en reportes'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={indicador.activo}
                          aria-label={`${indicador.activo ? 'Desactivar' : 'Activar'} indicador ${indicador.numero_indicador}`}
                          disabled={isSaving}
                          onClick={() => void toggleIndicator(indicador)}
                          className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#256C4C] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60 ${
                            indicador.activo ? 'text-[#256C4C]' : 'text-slate-500'
                          }`}
                        >
                          {indicador.activo
                            ? <ToggleRight size={26} aria-hidden="true" />
                            : <ToggleLeft size={26} aria-hidden="true" />}
                          <span>{isSaving ? 'Guardando…' : indicador.activo ? 'Activo' : 'Inactivo'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {!isLoading && indicadores.length > 0 && (
        <div className="hidden print:block print:space-y-3">
          {printGroups.map(({ grupo, indicadores: groupIndicators }) => {
            const groupActiveCount = groupIndicators.filter((indicador) => indicador.activo).length
            return (
              <section
                key={grupo.id}
                className="overflow-visible rounded-xl border border-slate-400 bg-white shadow-none print:rounded-none"
              >
                <header className="flex items-center justify-between gap-3 border-b border-slate-400 bg-slate-100 px-3 py-2 print:break-after-avoid-page print:bg-white">
                  <h2 className="text-sm font-bold text-black">{grupo.nombre}</h2>
                  <span className="text-xs font-semibold text-black">
                    {groupActiveCount} / {groupIndicators.length} activos
                  </span>
                </header>
                <ul className="divide-y divide-slate-300">
                  {groupIndicators.map((indicador) => (
                    <li
                      key={indicador.id}
                      className="flex items-center justify-between gap-4 px-3 py-2 print:break-inside-avoid"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-semibold leading-5 text-black">
                          <span className="mr-1">{indicador.numero_indicador}.</span>
                          {indicador.descripcion}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[11px] text-black">
                        <span className="whitespace-nowrap">
                          Actual: <strong>{indicador.activo ? 'Activo' : 'Inactivo'}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span aria-hidden="true" className="h-4 w-4 border border-black" />
                          Activar
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span aria-hidden="true" className="h-4 w-4 border border-black" />
                          Desactivar
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {!isLoading && indicadores.length > 0 && (
        <section className="hidden pt-2 print:block print:break-inside-avoid">
          <h2 className="border-b-2 border-black pb-1 text-base font-bold text-black">
            Constancia de Conformidad
          </h2>
          <p className="mt-2 text-xs leading-5 text-black">
            Se deja constancia de la revisión de la planilla de indicadores CAI. Las casillas marcadas reflejan la
            solicitud de activación o desactivación para los reportes de cobertura.
          </p>
          <div className="mt-7 grid grid-cols-2 gap-10 text-xs text-black">
            <div>
              <h3 className="mb-5 text-center font-bold">Elabora / Soporte técnico</h3>
              <div className="space-y-4">
                <div><div className="h-6 border-b border-black" /><p className="mt-1">Nombre y apellidos</p></div>
                <div><div className="h-6 border-b border-black" /><p className="mt-1">Cargo</p></div>
                <div><div className="h-10 border-b border-black" /><p className="mt-1">Firma</p></div>
                <div><div className="h-8 border-b border-black" /><p className="mt-1">Sello</p></div>
              </div>
            </div>
            <div>
              <h3 className="mb-5 text-center font-bold">Aprueba / Administra el CAI</h3>
              <div className="space-y-4">
                <div><div className="h-6 border-b border-black" /><p className="mt-1">Nombre y apellidos</p></div>
                <div><div className="h-6 border-b border-black" /><p className="mt-1">Cargo</p></div>
                <div><div className="h-10 border-b border-black" /><p className="mt-1">Firma</p></div>
                <div><div className="h-8 border-b border-black" /><p className="mt-1">Sello</p></div>
              </div>
            </div>
          </div>
        </section>
      )}
    </section>
  )
}
