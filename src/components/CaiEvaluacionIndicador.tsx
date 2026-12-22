import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import logoGamImg from '../assets/logo gam.png'
import { getSupabaseClient } from '../lib/supabaseClient'
import { getOperatorReportData } from '../lib/operatorAccess'
import { GestionSelector } from './GestionSelector'
import type { Database } from '../lib/database.types'
import {
  calculateDropoutRate,
  getCoverageEvaluationStatus,
  getDropoutEvaluationStatus,
  getDropoutSourceIndicators,
  getProductivityLevel,
  isCalculatedDropoutIndicator,
  isMaternalBirthEstablishment,
  isMaternalBirthIndicator,
  isMonthlyProductivityIndicator,
} from '../lib/indicatorMetrics'

type Establecimiento = Pick<Database['public']['Tables']['cai_establecimientos']['Row'], 'id' | 'nombre'>
type Grupo = Pick<Database['public']['Tables']['cai_grupos']['Row'], 'id' | 'nombre' | 'orden'>
type Indicador = Pick<
  Database['public']['Tables']['cai_indicadores']['Row'],
  'id' | 'grupo_id' | 'numero_indicador' | 'descripcion' | 'numerador_explicacion' | 'denominador_explicacion'
>
type Configuracion = Pick<
  Database['public']['Tables']['cai_config_establecimiento']['Row'],
  'establecimiento_id' | 'indicador_id' | 'compromiso_gestion' | 'poblacion_programada'
>
type Registro = Pick<
  Database['public']['Tables']['cai_registros_mensuales']['Row'],
  'establecimiento_id' | 'indicador_id' | 'mes' | 'valor_numerador' | 'valor_denominador'
>

type Props = {
  gestion: number
  availableGestions: number[]
  onGestionChange: (gestion: number) => void
  role: 'administrador' | 'operador'
  operatorAccessToken?: string
  lockedEstablishmentId?: string
  establecimientosIniciales: Establecimiento[]
  gruposIniciales: Grupo[]
}

type EvaluationRow = {
  grupo: string
  establecimiento: string
  numero: string
  indicador: string
  tipo: 'Cobertura' | 'Deserción' | 'Productividad'
  numerador: number
  denominador: number | null
  resultado: number | null
  meta: number | null
  estado: string
}

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

async function fetchAllPages<T>(
  loadPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  let from = 0
  const pageSize = 1000
  while (true) {
    const { data, error } = await loadPage(from, from + pageSize - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows
    from += pageSize
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}

function formatNumber(value: number | null): string {
  if (value === null) return '—'
  return new Intl.NumberFormat('es-BO', { maximumFractionDigits: 2 }).format(value)
}

function uniqueConfigurations(configurations: Configuracion[]): Configuracion[] {
  const unique = new Map<string, Configuracion>()
  configurations.forEach((configuration) => {
    const key = `${configuration.establecimiento_id}:${configuration.indicador_id}`
    unique.set(key, configuration)
  })
  return [...unique.values()]
}

function uniqueRecords(records: Registro[]): Registro[] {
  const unique = new Map<string, Registro>()
  records.forEach((record) => {
    const key = `${record.establecimiento_id}:${record.indicador_id}:${record.mes}`
    unique.set(key, record)
  })
  return [...unique.values()]
}

async function getImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return await new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
      })
    }
    image.onerror = () => reject(new Error('No se pudieron obtener las dimensiones del logotipo institucional.'))
    image.src = url
  })
}

export function CaiEvaluacionIndicador({
  gestion,
  availableGestions,
  onGestionChange,
  role,
  operatorAccessToken,
  lockedEstablishmentId,
  establecimientosIniciales,
  gruposIniciales,
}: Props) {
  const [establecimientos, setEstablecimientos] = useState<Establecimiento[]>(establecimientosIniciales)
  const [grupos] = useState<Grupo[]>(gruposIniciales)
  const [indicadores, setIndicadores] = useState<Indicador[]>([])
  const [catalogo, setCatalogo] = useState<Indicador[]>([])
  const [configuraciones, setConfiguraciones] = useState<Configuracion[]>([])
  const [registros, setRegistros] = useState<Registro[]>([])
  const [establecimientoId, setEstablecimientoId] = useState(
    role === 'operador' ? lockedEstablishmentId ?? '' : '',
  )
  const [grupoId, setGrupoId] = useState('')
  const [mes, setMes] = useState(12)
  const [busqueda, setBusqueda] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (role === 'operador' && lockedEstablishmentId) {
      setEstablecimientos(establecimientosIniciales.filter((item) => item.id === lockedEstablishmentId))
      setEstablecimientoId(lockedEstablishmentId)
    } else {
      setEstablecimientos(establecimientosIniciales)
    }
  }, [establecimientosIniciales, lockedEstablishmentId, role])

  useEffect(() => {
    let active = true
    async function loadCatalog() {
      setIsLoading(true)
      setError('')
      try {
        const supabase = getSupabaseClient()
        const [activeResult, catalogResult] = await Promise.all([
          supabase
            .from('cai_indicadores')
            .select('id, grupo_id, numero_indicador, descripcion, numerador_explicacion, denominador_explicacion')
            .eq('activo', true),
          supabase
            .from('cai_indicadores')
            .select('id, grupo_id, numero_indicador, descripcion, numerador_explicacion, denominador_explicacion'),
        ])
        if (activeResult.error) throw activeResult.error
        if (catalogResult.error) throw catalogResult.error
        if (active) {
          const sortIndicators = (items: Indicador[]) =>
            [...items].sort((a, b) => (Number.parseInt(a.numero_indicador, 10) || 0) - (Number.parseInt(b.numero_indicador, 10) || 0))
          setIndicadores(sortIndicators(activeResult.data ?? []))
          setCatalogo(sortIndicators(catalogResult.data ?? []))
        }
      } catch (loadError) {
        if (active) setError(`No se pudo cargar el catálogo: ${errorMessage(loadError)}`)
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void loadCatalog()
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    async function loadData() {
      setIsLoading(true)
      setError('')
      try {
        const supabase = getSupabaseClient()
        const visibleIndicators = indicadores.filter((indicator) => !grupoId || indicator.grupo_id === grupoId)
        const recordIds = visibleIndicators.flatMap((indicator) => {
          const ids = [indicator.id]
          if (isCalculatedDropoutIndicator(indicator)) {
            const sources = getDropoutSourceIndicators(indicator, catalogo)
            if (sources.firstDose) ids.push(sources.firstDose.id)
            if (sources.finalDose) ids.push(sources.finalDose.id)
          }
          return [...new Set(ids)]
        })

        if (visibleIndicators.length === 0) {
          if (active) {
            setConfiguraciones([])
            setRegistros([])
          }
          return
        }

        if (role === 'operador' && operatorAccessToken) {
          const responses = await Promise.all(
            visibleIndicators.map((indicator) => {
              const dropoutSources = getDropoutSourceIndicators(indicator, catalogo)
              const ids = isCalculatedDropoutIndicator(indicator)
                ? [...new Set([
                    indicator.id,
                    dropoutSources.firstDose?.id,
                    dropoutSources.finalDose?.id,
                  ].filter((id): id is string => Boolean(id)))]
                : [indicator.id]
              return getOperatorReportData(operatorAccessToken, gestion, indicator.id, ids)
            }),
          )
          if (active) {
            setConfiguraciones(uniqueConfigurations(
              responses.flatMap((response) => response.configurations),
            ))
            setRegistros(uniqueRecords(
              responses.flatMap((response) => response.records),
            ))
          }
        } else {
          const [configData, recordData] = await Promise.all([
            fetchAllPages(async (from, to) => {
              let query = supabase
                .from('cai_config_establecimiento')
                .select('establecimiento_id, indicador_id, compromiso_gestion, poblacion_programada')
                .eq('gestion', gestion)
                .in('indicador_id', visibleIndicators.map((indicator) => indicator.id))
              if (establecimientoId) query = query.eq('establecimiento_id', establecimientoId)
              return await query.range(from, to)
            }),
            fetchAllPages(async (from, to) => {
              let query = supabase
                .from('cai_registros_mensuales')
                .select('establecimiento_id, indicador_id, mes, valor_numerador, valor_denominador')
                .eq('gestion', gestion)
                .lte('mes', mes)
                .in('indicador_id', [...new Set(recordIds)])
              if (establecimientoId) query = query.eq('establecimiento_id', establecimientoId)
              return await query.range(from, to)
            }),
          ])
          if (active) {
            setConfiguraciones(uniqueConfigurations(configData))
            setRegistros(uniqueRecords(recordData))
          }
        }
      } catch (loadError) {
        if (active) setError(`No se pudieron cargar los datos: ${errorMessage(loadError)}`)
      } finally {
        if (active) setIsLoading(false)
      }
    }
    if (indicadores.length > 0) void loadData()
    return () => { active = false }
  }, [catalogo, establecimientoId, gestion, grupoId, indicadores, mes, operatorAccessToken, role])

  const filteredEstablishments = useMemo(() => {
    if (role === 'operador') {
      return establecimientos.filter((item) => item.id === lockedEstablishmentId)
    }
    return establecimientoId
      ? establecimientos.filter((item) => item.id === establecimientoId)
      : establecimientos
  }, [establecimientoId, establecimientos, lockedEstablishmentId, role])

  const rows = useMemo<EvaluationRow[]>(() => {
    const search = busqueda.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    const visibleIndicators = indicadores.filter((indicator) => {
      if (grupoId && indicator.grupo_id !== grupoId) return false
      const text = `${indicator.numero_indicador} ${indicator.descripcion ?? ''}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase()
      return !search || text.includes(search)
    })

    const result: EvaluationRow[] = []
    for (const establishment of filteredEstablishments) {
      for (const indicator of visibleIndicators) {
        if (
          isMaternalBirthIndicator(indicator, grupos) &&
          !isMaternalBirthEstablishment(establishment)
        ) continue

        const configRows = configuraciones.filter(
          (item) => item.establecimiento_id === establishment.id && item.indicador_id === indicator.id,
        )
        const indicatorRecords = registros.filter(
          (item) => item.establecimiento_id === establishment.id &&
            item.indicador_id === indicator.id &&
            item.mes <= mes,
        )

        if (isCalculatedDropoutIndicator(indicator)) {
          const sources = getDropoutSourceIndicators(indicator, catalogo)
          const firstRows = registros.filter(
            (item) => item.establecimiento_id === establishment.id &&
              item.indicador_id === sources.firstDose?.id &&
              item.mes <= mes,
          )
          const finalRows = registros.filter(
            (item) => item.establecimiento_id === establishment.id &&
              item.indicador_id === sources.finalDose?.id &&
              item.mes <= mes,
          )
          const firstDoses = firstRows.reduce((total, item) => total + Number(item.valor_numerador || 0), 0)
          const finalDoses = finalRows.reduce((total, item) => total + Number(item.valor_numerador || 0), 0)
          const rate = calculateDropoutRate(firstDoses, finalDoses)
          result.push({
            grupo: grupos.find((group) => group.id === indicator.grupo_id)?.nombre ?? '',
            establecimiento: establishment.nombre,
            numero: indicator.numero_indicador,
            indicador: indicator.descripcion,
            tipo: 'Deserción',
            numerador: finalDoses,
            denominador: firstDoses,
            resultado: rate,
            meta: 5,
            estado: getDropoutEvaluationStatus(rate),
          })
        } else if (isMonthlyProductivityIndicator(indicator, grupos)) {
          const activities = indicatorRecords.reduce((total, item) => total + Number(item.valor_numerador || 0), 0)
          const consultations = indicatorRecords.reduce((total, item) => total + Number(item.valor_denominador || 0), 0)
          const rate = consultations > 0 ? activities / consultations : null
          result.push({
            grupo: grupos.find((group) => group.id === indicator.grupo_id)?.nombre ?? '',
            establecimiento: establishment.nombre,
            numero: indicator.numero_indicador,
            indicador: indicator.descripcion,
            tipo: 'Productividad',
            numerador: activities,
            denominador: consultations,
            resultado: rate,
            meta: null,
            estado: getProductivityLevel(rate),
          })
        } else {
          const population = configRows.reduce((total, item) => total + Number(item.poblacion_programada || 0), 0)
          const attended = indicatorRecords.reduce((total, item) => total + Number(item.valor_numerador || 0), 0)
          const coverage = population > 0 ? (attended / population) * 100 : 0
          const weightedMeta = population > 0 && configRows.length > 0
            ? configRows.reduce(
                (total, item) =>
                  total +
                  (Number(item.compromiso_gestion || 0) <= 1
                    ? Number(item.compromiso_gestion || 0) * 100
                    : Number(item.compromiso_gestion || 0)) *
                    Number(item.poblacion_programada || 0),
                0,
              ) / population
            : null
          const advancement = weightedMeta !== null && weightedMeta > 0
            ? (coverage / weightedMeta) * 100
            : null
          result.push({
            grupo: grupos.find((group) => group.id === indicator.grupo_id)?.nombre ?? '',
            establecimiento: establishment.nombre,
            numero: indicator.numero_indicador,
            indicador: indicator.descripcion,
            tipo: 'Cobertura',
            numerador: attended,
            denominador: population,
            resultado: coverage,
            meta: weightedMeta,
            estado: getCoverageEvaluationStatus(advancement),
          })
        }
      }
    }
    return result
  }, [busqueda, catalogo, configuraciones, filteredEstablishments, grupos, indicadores, mes, registros, grupoId])

  async function exportToExcel() {
    if (rows.length === 0) return
    const { default: ExcelJS } = await import('exceljs')
    const monthName = MESES[mes - 1]
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Secretaría Municipal de Salud'
    workbook.subject = 'Evaluación de Indicadores'
    workbook.title = `Evaluación de Indicadores ${gestion}`
    const logoResponse = await fetch(logoGamImg)
    if (!logoResponse.ok) throw new Error('No se pudo cargar el logotipo institucional.')
    const logoBlob = await logoResponse.blob()
    const logoObjectUrl = URL.createObjectURL(logoBlob)
    let logoDimensions: { width: number; height: number }
    try {
      logoDimensions = await getImageDimensions(logoObjectUrl)
    } finally {
      URL.revokeObjectURL(logoObjectUrl)
    }
    const logoBuffer = await logoBlob.arrayBuffer()
    const logoHeight = 68
    const logoWidth = Math.round(logoHeight * (logoDimensions.width / logoDimensions.height))
    const logoImageId = workbook.addImage({
      buffer: logoBuffer,
      extension: 'png',
    })

    const establishmentNames = [...new Set(rows.map((row) => row.establecimiento))]
    for (const establishmentName of establishmentNames) {
      const safeSheetName = establishmentName
        .replace(/[\\/?*[\]:]/g, ' ')
        .trim()
        .slice(0, 31) || `Establecimiento ${establishmentNames.indexOf(establishmentName) + 1}`
      const worksheet = workbook.addWorksheet(safeSheetName)
      const pageSetupWithLetterSize = worksheet.pageSetup as unknown as { paperSize: number }
      pageSetupWithLetterSize.paperSize = 1
      worksheet.pageSetup.orientation = 'portrait'
      worksheet.pageSetup.fitToPage = true
      worksheet.pageSetup.fitToWidth = 1
      worksheet.pageSetup.fitToHeight = 0
      worksheet.pageSetup.horizontalCentered = true
      worksheet.pageSetup.printTitlesRow = '1:6'
      worksheet.pageSetup.margins = {
        left: 0.25,
        right: 0.25,
        top: 0.35,
        bottom: 0.35,
        header: 0.2,
        footer: 0.2,
      }
      worksheet.views = [{ state: 'frozen', ySplit: 6 }]

      worksheet.mergeCells('A1:J1')
      worksheet.mergeCells('A2:J2')
      worksheet.mergeCells('A3:J3')
      worksheet.mergeCells('A4:J4')
      worksheet.addImage(logoImageId, {
        tl: { col: 0, row: 0 },
        ext: { width: logoWidth, height: logoHeight },
      })

      worksheet.getCell('A1').value = 'GOBIERNO AUTÓNOMO MUNICIPAL DE MONTERO'
      worksheet.getCell('A2').value = 'SECRETARÍA MUNICIPAL DE SALUD'
      worksheet.getCell('A3').value = 'EVALUACIÓN DE INDICADORES'
      worksheet.getCell('A4').value =
        `Gestión ${gestion}  |  Centro de Salud: ${establishmentName}  |  Corte: ${monthName}  |  Acumulado enero a ${monthName}`

      for (const cellAddress of ['A1', 'A2', 'A3', 'A4']) {
        const cell = worksheet.getCell(cellAddress)
        cell.font = { name: 'Calibri', size: cellAddress === 'A3' ? 14 : 11, bold: true, color: { argb: 'FF1E293B' } }
        cell.alignment = { horizontal: 'center', vertical: 'middle' }
      }
      worksheet.getRow(1).height = 22
      worksheet.getRow(2).height = 20
      worksheet.getRow(3).height = 24
      worksheet.getRow(4).height = 20

      const headerRow = worksheet.getRow(6)
      const headers = [
        'Grupo',
        'N°',
        'Indicador',
        'Numerador',
        'Denominador',
        'Compromiso Gestión',
        'Población Objetivo',
        'Población Atendido',
        '% Alcanzado',
        'Estado',
      ]
      headerRow.values = headers
      headerRow.height = 38
      headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } }
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF94A3B8' } },
          left: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
          right: { style: 'thin', color: { argb: 'FF94A3B8' } },
        }
      })

      const establishmentRows = rows.filter((row) => row.establecimiento === establishmentName)
      establishmentRows.forEach((row) => {
        const excelRow = worksheet.addRow([
          row.grupo,
          row.numero,
          row.indicador,
          row.numerador,
          row.denominador ?? '',
          row.tipo === 'Cobertura' && row.meta !== null ? Number(row.meta.toFixed(2)) : '',
          row.denominador ?? '',
          row.numerador,
          row.resultado === null
            ? ''
            : row.tipo === 'Productividad'
              ? Number(row.resultado.toFixed(4))
              : Number(row.resultado.toFixed(2)),
          row.estado,
        ])
        excelRow.height = 34
        excelRow.eachCell((cell) => {
          cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF334155' } }
          cell.alignment = { vertical: 'middle', wrapText: true }
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          }
        })

        const stateCell = excelRow.getCell(10)
        stateCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
        if (row.estado === 'COLOR VERDE' || row.estado === 'ADECUADO' || row.estado === 'Muy bueno' || row.estado === 'Bueno') {
          stateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16A34A' } }
        } else if (row.estado === 'COLOR AMARILLO' || row.estado === 'Regular') {
          stateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } }
        } else if (row.estado === 'SIN DATOS' || row.estado === 'SIN META') {
          stateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF64748B' } }
        } else {
          stateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDC2626' } }
        }
        stateCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }

        for (const column of [2, 4, 5, 6, 7, 8, 9]) {
          excelRow.getCell(column).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
        }
      })

      worksheet.columns = [
        { width: 10 },
        { width: 6 },
        { width: 34 },
        { width: 11 },
        { width: 12 },
        { width: 16 },
        { width: 15 },
        { width: 15 },
        { width: 12 },
        { width: 15 },
      ]
      worksheet.autoFilter = { from: 'A6', to: `J${worksheet.rowCount}` }
    }

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `evaluacion-indicadores-${gestion}-mes-${mes}.xlsx`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Filtros de evaluación</h2>
            <p className="mt-1 text-sm text-slate-500">Resultados acumulados hasta el corte seleccionado.</p>
          </div>
          <button
            type="button"
            onClick={exportToExcel}
            disabled={isLoading || rows.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#b91c1c] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Download size={17} aria-hidden="true" />
            Exportar a Excel
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <label className="text-xs font-semibold text-slate-600">
            Establecimiento
            <select
              value={establecimientoId}
              onChange={(event) => setEstablecimientoId(event.target.value)}
              disabled={role === 'operador' || establecimientos.length === 0}
              className="mt-2 block w-full rounded-xl border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm disabled:bg-slate-100"
            >
              {role === 'administrador' && <option value="">Todos los establecimientos</option>}
              {establecimientos.map((item) => (
                <option key={item.id} value={item.id}>{item.nombre}</option>
              ))}
            </select>
          </label>
          <GestionSelector
            gestion={gestion}
            gestiones={availableGestions}
            onChange={onGestionChange}
          />
          <label className="text-xs font-semibold text-slate-600">
            Mes / Corte
            <select
              value={mes}
              onChange={(event) => setMes(Number(event.target.value))}
              className="mt-2 block w-full rounded-xl border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm"
            >
              {MESES.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Grupo / Área
            <select
              value={grupoId}
              onChange={(event) => setGrupoId(event.target.value)}
              className="mt-2 block w-full rounded-xl border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm"
            >
              <option value="">Todos los grupos</option>
              {grupos.map((item) => (
                <option key={item.id} value={item.id}>{item.nombre}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-slate-500">
          <Search size={16} aria-hidden="true" />
          <input
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar indicador"
            className="w-full border-0 p-0 text-sm text-slate-800 outline-none focus:ring-0"
          />
        </label>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="border-b px-4 py-3">Grupo</th>
                <th className="border-b px-4 py-3">Establecimiento</th>
                <th className="border-b px-3 py-3 text-center">N°</th>
                <th className="border-b px-4 py-3">Indicador</th>
                <th className="border-b px-3 py-3 text-right">Numerador</th>
                <th className="border-b px-3 py-3 text-right">Denominador</th>
                <th className="border-b px-3 py-3 text-right">Resultado</th>
                <th className="border-b px-3 py-3 text-right">Meta</th>
                <th className="border-b px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">Cargando evaluación…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">No existen datos para los filtros seleccionados.</td></tr>
              ) : rows.map((row, index) => (
                <tr key={`${row.establecimiento}-${row.numero}-${index}`} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-3 text-slate-700">{row.grupo}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{row.establecimiento}</td>
                  <td className="px-3 py-3 text-center text-slate-600">{row.numero}</td>
                  <td className="px-4 py-3 text-slate-700">{row.indicador}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatNumber(row.numerador)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatNumber(row.denominador)}</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">
                    {row.resultado === null
                      ? '—'
                      : row.tipo === 'Cobertura' || row.tipo === 'Deserción'
                        ? `${formatNumber(row.resultado)}%`
                        : formatNumber(row.resultado)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {row.meta === null ? '—' : `${formatNumber(row.meta)}${row.tipo === 'Deserción' ? '%' : ''}`}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">{row.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
