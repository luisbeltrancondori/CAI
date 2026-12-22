import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Printer } from 'lucide-react'
import logoGam from '../assets/logo gam.png'
import logoSus from '../assets/logo_SUS.png'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getSupabaseClient } from '../lib/supabaseClient'
import type { Database } from '../lib/database.types'
import {
  calculateDropoutRate,
  getDropoutSourceIndicators,
  getProductivityLevel,
  isCalculatedDropoutIndicator,
  isMaternalBirthEstablishment,
  isMaternalBirthIndicator,
  isMonthlyProductivityIndicator,
  isSrpDropoutIndicator,
} from '../lib/indicatorMetrics'
import './CaiReporteImprimible.css'

type Establishment = Pick<Database['public']['Tables']['cai_establecimientos']['Row'], 'id' | 'nombre'>
type Group = Pick<Database['public']['Tables']['cai_grupos']['Row'], 'id' | 'nombre' | 'orden'>
type Indicator = Pick<
  Database['public']['Tables']['cai_indicadores']['Row'],
  'id' | 'grupo_id' | 'numero_indicador' | 'descripcion' | 'numerador_explicacion' | 'denominador_explicacion'
>
type Configuration = Pick<
  Database['public']['Tables']['cai_config_establecimiento']['Row'],
  'establecimiento_id' | 'indicador_id' | 'compromiso_gestion' | 'poblacion_programada'
>
type MonthlyRecord = Pick<
  Database['public']['Tables']['cai_registros_mensuales']['Row'],
  'establecimiento_id' | 'indicador_id' | 'mes' | 'valor_numerador' | 'valor_denominador'
>
type ReportRow = {
  id: string
  nombre: string
  poblacion: number
  atendidos: number
  primerSemestre: number
  incrementoAtendidos: number
  porcentajeJunio: number
  porcentajeIncremento: number
  cobertura: number
  meta: number | null
  avanceMeta: number | null
  brechaMeta: number | null
  tasaProductividad: number | null
  tasaDesercion: number | null
}
type PrintReport = {
  indicator: Indicator
  groupName: string
  rows: ReportRow[]
  population: number
  reached: number
  coverage: number
  firstPeriod: number
  increment: number
  institutionalTarget: number | null
  targetAchievement: number | null
  productivity: number | null
  dropout: number | null
  isProductivity: boolean
  isDropout: boolean
  isSrpDropout: boolean
}

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]
const LETTER_PRINT_CHART_WIDTH = 756
const selectClass =
  'block w-full rounded-xl border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm focus:border-cai-600 focus:ring-cai-600'

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Ocurrió un error inesperado.'
}

async function fetchAllPages<T>(
  loadPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await loadPage(from, from + 999)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 }).format(value)
}

function finiteOrZero(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function minimumVisibleBarSize(value: unknown): number {
  return typeof value === 'number' && value > 0 ? 2 : 0
}

function formatPercent(value: number | null): string {
  return value === null
    ? '—'
    : `${new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}%`
}

function formatRate(value: number | null): string {
  return value === null
    ? '—'
    : new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function asPercentage(value: number): number {
  return value <= 1 ? value * 100 : value
}

function status(value: number | null, kind: 'coverage' | 'productivity' | 'dropout') {
  if (kind === 'coverage') {
    if (value === null) return { label: 'SIN META', color: '#64748b' }
    if (value <= 50) return { label: 'COLOR ROJO', color: '#be1823' }
    if (value <= 80) return { label: 'COLOR AMARILLO', color: '#b45309' }
    return { label: 'COLOR VERDE', color: '#14532d' }
  }
  if (kind === 'productivity') {
    const level = getProductivityLevel(value)
    const colors = {
      Bajo: '#be1823',
      Regular: '#b45309',
      Bueno: '#0369a1',
      'Muy bueno': '#14532d',
      'Sin datos': '#64748b',
    } as const
    return { label: level.toLocaleUpperCase('es-BO'), color: colors[level] }
  }
  if (value === null) return { label: 'SIN DATOS', color: '#64748b' }
  return value >= 0 && value < 5
    ? { label: 'ADECUADO', color: '#14532d' }
    : { label: 'SOBRE EL LÍMITE', color: '#be1823' }
}

function buildReport(
  indicator: Indicator,
  groups: Group[],
  establishments: Establishment[],
  configurations: Configuration[],
  records: MonthlyRecord[],
  catalog: Indicator[],
  selectedEstablishmentId: string,
  month: number,
): PrintReport {
  const isProductivity = isMonthlyProductivityIndicator(indicator, groups)
  const isDropout = isCalculatedDropoutIndicator(indicator)
  const isSrpDropout = isSrpDropoutIndicator(indicator)
  const isRestricted = isMaternalBirthIndicator(indicator, groups)
  const visibleEstablishments = establishments.filter((establishment) =>
    (!selectedEstablishmentId || establishment.id === selectedEstablishmentId) &&
    (!isRestricted || isMaternalBirthEstablishment(establishment)),
  )
  const establishmentIds = new Set(visibleEstablishments.map(({ id }) => id))
  const indicatorSources = isDropout
    ? getDropoutSourceIndicators(indicator, catalog)
    : { firstDose: undefined, finalDose: undefined }
  const firstSourceId = indicatorSources.firstDose?.id
  const finalSourceId = indicatorSources.finalDose?.id
  const indicatorRecords = records.filter((row) =>
    establishmentIds.has(row.establecimiento_id) &&
    (row.indicador_id === indicator.id ||
      (isDropout && (row.indicador_id === firstSourceId || row.indicador_id === finalSourceId))),
  )
  const indicatorConfigurations = configurations.filter((row) =>
    row.indicador_id === indicator.id && establishmentIds.has(row.establecimiento_id),
  )

  const rows = visibleEstablishments.map((establishment): ReportRow => {
    const configRows = indicatorConfigurations.filter((row) => row.establecimiento_id === establishment.id)
    const establishmentRecords = indicatorRecords.filter((row) => row.establecimiento_id === establishment.id)
    if (isDropout) {
      const accumulated = establishmentRecords.filter((row) => row.mes <= month)
      const firstTotal = firstSourceId
        ? accumulated.filter((row) => row.indicador_id === firstSourceId)
          .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
        : 0
      const finalTotal = finalSourceId
        ? accumulated.filter((row) => row.indicador_id === finalSourceId)
          .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
        : 0
      const juneRows = accumulated.filter((row) => row.mes <= 6)
      const firstJune = firstSourceId
        ? juneRows.filter((row) => row.indicador_id === firstSourceId)
          .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
        : 0
      const finalJune = finalSourceId
        ? juneRows.filter((row) => row.indicador_id === finalSourceId)
          .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
        : 0
      const dropout = firstSourceId && finalSourceId ? calculateDropoutRate(firstTotal, finalTotal) : null
      return {
        id: establishment.id, nombre: establishment.nombre, poblacion: firstTotal, atendidos: finalTotal,
        primerSemestre: firstJune, incrementoAtendidos: finalTotal,
        porcentajeJunio: firstSourceId && finalSourceId ? calculateDropoutRate(firstJune, finalJune) ?? 0 : 0,
        porcentajeIncremento: dropout ?? 0, cobertura: dropout ?? 0, meta: 5,
        avanceMeta: null, brechaMeta: null, tasaProductividad: null, tasaDesercion: dropout,
      }
    }

    if (isProductivity) {
      const untilMonth = establishmentRecords.filter((row) => row.mes <= month)
      const firstHalf = untilMonth.filter((row) => row.mes <= 6)
      const secondHalf = untilMonth.filter((row) => row.mes > 6)
      const numerator = (items: MonthlyRecord[]) =>
        items.reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
      const denominator = (items: MonthlyRecord[]) =>
        items.reduce((sum, row) => sum + Number(row.valor_denominador || 0), 0)
      const totalActivities = numerator(untilMonth)
      const totalConsultations = denominator(untilMonth)
      const firstConsultations = denominator(firstHalf)
      const secondConsultations = denominator(secondHalf)
      const rate = totalConsultations > 0 ? totalActivities / totalConsultations : null
      return {
        id: establishment.id, nombre: establishment.nombre, poblacion: totalConsultations,
        atendidos: totalActivities, primerSemestre: numerator(firstHalf),
        incrementoAtendidos: numerator(secondHalf),
        porcentajeJunio: firstConsultations > 0 ? numerator(firstHalf) / firstConsultations : 0,
        porcentajeIncremento: secondConsultations > 0 ? numerator(secondHalf) / secondConsultations : 0,
        cobertura: rate ?? 0, meta: null, avanceMeta: null, brechaMeta: null,
        tasaProductividad: rate, tasaDesercion: null,
      }
    }

    const population = configRows.reduce((sum, row) => sum + Number(row.poblacion_programada || 0), 0)
    const weightedTarget = configRows.reduce(
      (sum, row) => sum + asPercentage(Number(row.compromiso_gestion || 0)) * Number(row.poblacion_programada || 0),
      0,
    )
    const untilMonth = establishmentRecords.filter((row) => row.indicador_id === indicator.id && row.mes <= month)
    const reached = untilMonth.reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
    const firstHalfReached = untilMonth
      .filter((row) => row.mes <= 6)
      .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
    const increment = month > 6 ? reached - firstHalfReached : 0
    const coverage = population > 0 ? reached / population * 100 : 0
    const target = population > 0 && configRows.length > 0 ? weightedTarget / population : null
    return {
      id: establishment.id, nombre: establishment.nombre, poblacion: population, atendidos: reached,
      primerSemestre: firstHalfReached, incrementoAtendidos: increment,
      porcentajeJunio: population > 0 ? firstHalfReached / population * 100 : 0,
      porcentajeIncremento: population > 0 ? increment / population * 100 : 0,
      cobertura: coverage, meta: target,
      avanceMeta: target !== null && target > 0 ? coverage / target * 100 : null,
      brechaMeta: target === null ? null : Math.max(target - coverage, 0),
      tasaProductividad: null, tasaDesercion: null,
    }
  })

  const population = rows.reduce((sum, row) => sum + row.poblacion, 0)
  const reached = rows.reduce((sum, row) => sum + row.atendidos, 0)
  const relevantRecords = indicatorRecords.filter((row) => row.mes <= month)
  const firstHalfRecords = relevantRecords.filter((row) => row.mes <= 6)
  const secondHalfRecords = relevantRecords.filter((row) => row.mes > 6)

  if (isDropout) {
    const firstTotal = firstSourceId
      ? relevantRecords.filter((row) => row.indicador_id === firstSourceId)
        .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
      : 0
    const finalTotal = finalSourceId
      ? relevantRecords.filter((row) => row.indicador_id === finalSourceId)
        .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
      : 0
    const firstJune = firstSourceId
      ? firstHalfRecords.filter((row) => row.indicador_id === firstSourceId)
        .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
      : 0
    const finalJune = finalSourceId
      ? firstHalfRecords.filter((row) => row.indicador_id === finalSourceId)
        .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
      : 0
    const dropout = firstSourceId && finalSourceId ? calculateDropoutRate(firstTotal, finalTotal) : null
    return {
      indicator, groupName: groups.find((group) => group.id === indicator.grupo_id)?.nombre ?? '',
      rows, population: firstTotal, reached: finalTotal, coverage: dropout ?? 0,
      firstPeriod: firstSourceId && finalSourceId ? calculateDropoutRate(firstJune, finalJune) ?? 0 : 0,
      increment: dropout ?? 0, institutionalTarget: 5, targetAchievement: null,
      productivity: null, dropout, isProductivity, isDropout, isSrpDropout,
    }
  }
  if (isProductivity) {
    const numerator = (items: MonthlyRecord[]) =>
      items.reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
    const denominator = (items: MonthlyRecord[]) =>
      items.reduce((sum, row) => sum + Number(row.valor_denominador || 0), 0)
    const totalActivity = numerator(relevantRecords)
    const totalConsultations = denominator(relevantRecords)
    const firstConsultations = denominator(firstHalfRecords)
    const secondConsultations = denominator(secondHalfRecords)
    const productivity = totalConsultations > 0 ? totalActivity / totalConsultations : null
    return {
      indicator, groupName: groups.find((group) => group.id === indicator.grupo_id)?.nombre ?? '',
      rows, population: totalConsultations, reached: totalActivity, coverage: productivity ?? 0,
      firstPeriod: firstConsultations > 0 ? numerator(firstHalfRecords) / firstConsultations : 0,
      increment: secondConsultations > 0 ? numerator(secondHalfRecords) / secondConsultations : 0,
      institutionalTarget: null, targetAchievement: null, productivity, dropout: null,
      isProductivity, isDropout, isSrpDropout,
    }
  }

  const populationForTarget = indicatorConfigurations.reduce((sum, row) => sum + Number(row.poblacion_programada || 0), 0)
  const weightedTarget = indicatorConfigurations.reduce(
    (sum, row) => sum + asPercentage(Number(row.compromiso_gestion || 0)) * Number(row.poblacion_programada || 0),
    0,
  )
  const target = populationForTarget > 0 ? weightedTarget / populationForTarget : null
  const institutionalFirst = firstHalfRecords
    .filter((row) => row.indicador_id === indicator.id)
    .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
  const institutionalIncrement = secondHalfRecords
    .filter((row) => row.indicador_id === indicator.id)
    .reduce((sum, row) => sum + Number(row.valor_numerador || 0), 0)
  const metaTotal = indicatorConfigurations.reduce(
    (sum, row) =>
      sum + asPercentage(Number(row.compromiso_gestion || 0)) * Number(row.poblacion_programada || 0),
    0,
  )
  return {
    indicator, groupName: groups.find((group) => group.id === indicator.grupo_id)?.nombre ?? '',
    rows, population, reached, coverage: population > 0 ? reached / population * 100 : 0,
    firstPeriod: population > 0 ? institutionalFirst / population * 100 : 0,
    increment: population > 0 ? institutionalIncrement / population * 100 : 0,
    institutionalTarget: target,
    targetAchievement: population > 0 && metaTotal > 0 ? reached / metaTotal * 10000 : null,
    productivity: null, dropout: null, isProductivity, isDropout, isSrpDropout,
  }
}

function IndicatorPrintPage({
  report,
  gestion,
  month,
  establishmentName,
  isLast,
}: {
  report: PrintReport
  gestion: number
  month: number
  establishmentName: string
  isLast: boolean
}) {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const isPrintingRef = useRef(false)
  const [chartWidth, setChartWidth] = useState(760)
  const [isPrinting, setIsPrinting] = useState(false)
  const { indicator, rows, isProductivity, isDropout, isSrpDropout } = report
  const monthName = MONTHS[month - 1]
  const coverageStatus = status(report.targetAchievement, 'coverage')
  const rating = isDropout
    ? status(report.dropout, 'dropout')
    : isProductivity
      ? status(report.productivity, 'productivity')
      : coverageStatus
  const firstLabel = isProductivity
    ? 'Tasa hasta Junio'
    : isDropout
      ? `Deserción a ${monthName}`
      : month < 6
        ? `Logrado Ene–${monthName}`
        : 'Logrado a Junio'
  const incrementLabel = isProductivity
    ? `Tasa Julio–${monthName}`
    : isDropout
      ? `Deserción a ${monthName}`
      : month > 6
        ? `Inc. Jul–${monthName}`
        : 'Inc. Jul–Dic'
  const chartData = rows.map((row) => ({
    ...row,
    porcentajeJunio: finiteOrZero(row.porcentajeJunio),
    incrementoGrafico: isDropout || month <= 6 ? 0 : finiteOrZero(row.porcentajeIncremento),
    desercionGrafico: finiteOrZero(row.tasaDesercion),
    cobertura: finiteOrZero(row.cobertura),
  }))
  const maxY = isProductivity
    ? 1
    : isDropout
      ? Math.max(10, Math.ceil(Math.max(...rows.map((row) => finiteOrZero(row.tasaDesercion)), 0) / 5) * 5)
      : Math.max(100, Math.ceil(Math.max(...rows.map((row) => finiteOrZero(row.cobertura)), finiteOrZero(report.institutionalTarget)) / 10) * 10)
  const isCompactNoRows = rows.length === 0

  useEffect(() => {
    const measureChart = () => {
      if (isPrintingRef.current) return
      const width = chartContainerRef.current?.clientWidth ?? 0
      if (width > 0) setChartWidth(Math.floor(width))
    }
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(measureChart)
    if (chartContainerRef.current) resizeObserver?.observe(chartContainerRef.current)
    window.addEventListener('resize', measureChart)
    measureChart()

    const beforePrint = () => {
      flushSync(() => {
        isPrintingRef.current = true
        setIsPrinting(true)
      })
    }
    const afterPrint = () => {
      flushSync(() => {
        isPrintingRef.current = false
        setIsPrinting(false)
      })
      measureChart()
    }
    window.addEventListener('beforeprint', beforePrint)
    window.addEventListener('afterprint', afterPrint)
    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', measureChart)
      window.removeEventListener('beforeprint', beforePrint)
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [])

  return (
    <article className={`cai-print-indicator${isLast ? ' cai-print-last' : ''}`}>
      <div className="cai-print-institutional-heading py-1.5 mb-2 border-b border-slate-200">
        <img
          src={logoGam}
          alt="Escudo del Gobierno Autónomo Municipal de Montero"
          className="cai-print-institutional-logo"
        />
        <div className="cai-print-institutional-copy">
          <strong>GOBIERNO AUTÓNOMO MUNICIPAL DE MONTERO</strong>
          <span>Secretaría Municipal de Salud</span>
          <span>Comité de Análisis de Información (CAI)</span>
        </div>
        <img
          src={logoSus}
          alt="Logotipo del Sistema Único de Salud"
          className="cai-print-institutional-logo cai-print-sus-logo"
        />
      </div>
      <header className="cai-print-heading">
        <div>
          <h2>Indicador {indicator.numero_indicador}. {indicator.descripcion}</h2>
          <p>
            <strong>Grupo:</strong> {report.groupName}
            <span> · </span><strong>Gestión:</strong> {gestion}
            <span> · </span><strong>Mes acumulado:</strong> {monthName}
            <span> · </span><strong>Establecimiento:</strong> {establishmentName}
          </p>
        </div>
        <span className="cai-print-brand">CAI · SICOFS</span>
      </header>

      <section className="cai-print-kpis" aria-label="Indicadores clave">
        <div className="cai-print-kpi">
          <h3>{isDropout ? `1ras dosis ${isSrpDropout ? 'SRP' : 'pentavalente'} acumuladas` : isProductivity ? 'Consultas Nuevas y Repetidas' : 'Población Total Programada'}</h3>
          <strong>{formatNumber(report.population)}</strong>
          <small>{gestion} · acumulado hasta {monthName}</small>
        </div>
        <div className="cai-print-kpi">
          <h3>{isDropout ? `${isSrpDropout ? '2das dosis SRP' : '3ras dosis pentavalente'} acumuladas` : isProductivity ? 'Actividades clínicas realizadas' : 'Atendidos / Alcanzados'}</h3>
          <strong>{formatNumber(report.reached)}</strong>
          <small>Acumulado hasta {monthName}</small>
        </div>
        <div className="cai-print-kpi">
          <h3>{isDropout ? `Índice de Deserción ${isSrpDropout ? 'SRP' : '3ra Pentavalente'}` : isProductivity ? 'Tasa actividades / consultas' : '% Cobertura Municipal'}</h3>
          <strong>{isDropout ? formatPercent(report.dropout) : isProductivity ? formatRate(report.productivity) : formatPercent(report.coverage)}</strong>
          <small>{isDropout ? 'Deserción acumulada' : isProductivity ? 'Actividades clínicas ÷ consultas' : 'Alcanzados sobre población programada'}</small>
          <small className="cai-print-breakdown"><b>{firstLabel}:</b> {isProductivity ? formatRate(report.firstPeriod) : formatPercent(report.firstPeriod)} <b>{incrementLabel}:</b> {isProductivity ? formatRate(report.increment) : formatPercent(report.increment)}</small>
        </div>
        <div className="cai-print-kpi">
          <h3>{isDropout ? 'Umbral máximo' : isProductivity ? 'Rangos normativos' : 'Meta Institucional'}</h3>
          <strong>{isDropout ? '<5%' : isProductivity ? '0.00–1.00' : formatPercent(report.institutionalTarget)}</strong>
          <small>{isDropout ? 'El valor de 5% supera el límite' : isProductivity ? 'Bajo ≤0.25 · Regular ≤0.59 · Bueno ≤0.75 · Muy bueno ≥0.76' : 'Promedio ponderado por población'}</small>
        </div>
        <div className="cai-print-kpi cai-print-rating">
          <h3>{isDropout ? 'Evaluación de Deserción' : isProductivity ? 'Calificación de Productividad' : 'Calificación de Cobertura'}</h3>
          <strong><i style={{ backgroundColor: rating.color }} />{rating.label}</strong>
          <small>{isDropout ? 'Meta: índice menor al 5%' : isProductivity ? 'Según tasa actividades / consultas (0–1)' : 'De la Meta Semestral/Institucional'}</small>
          <small><b>{isDropout ? 'Índice' : isProductivity ? 'Tasa' : 'Cumplimiento'}:</b> {isDropout ? formatPercent(report.dropout) : isProductivity ? formatRate(report.productivity) : formatPercent(report.targetAchievement)}</small>
        </div>
      </section>

      <section className="cai-print-chart">
        <div className="cai-print-section-heading">
          <h3>{isDropout ? `Índice de Deserción ${isSrpDropout ? 'SRP' : '3ra Pentavalente'} por centro de salud` : isProductivity ? 'Tasa de productividad por centro de salud' : 'Evolución y logro por centro de salud'}</h3>
          <span>{firstLabel} · {incrementLabel}</span>
        </div>
        {isCompactNoRows ? (
          <p className="cai-print-empty">No hay establecimientos para mostrar con los filtros seleccionados.</p>
        ) : (
          <div ref={chartContainerRef} className="cai-print-chart-canvas">
            <BarChart width={isPrinting ? LETTER_PRINT_CHART_WIDTH : chartWidth} height={isPrinting ? 215 : 260} data={chartData} margin={{ top: 14, right: 52, left: 3, bottom: isPrinting ? 32 : 12 }} barCategoryGap="28%">
              <CartesianGrid stroke="#dbe4e0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="nombre"
                angle={-30}
                textAnchor="end"
                interval={0}
                height={38}
                tick={{ fill: '#334155', fontSize: 7.5 }}
              />
              <YAxis
                domain={isDropout ? ['auto', maxY] : [0, maxY]}
                tick={{ fill: '#475569', fontSize: 8 }}
                tickFormatter={(value: number) => isProductivity ? formatRate(value) : `${value}%`}
                width={35}
              />
              <Tooltip
                formatter={(value, name) => [
                  isProductivity ? formatRate(Number(value)) : formatPercent(value === null ? null : Number(value)),
                  String(name),
                ]}
                labelFormatter={(label) => String(label)}
              />
              <Legend verticalAlign="top" height={20} wrapperStyle={{ fontSize: 9 }} />
              {!isProductivity && (report.institutionalTarget !== null || isDropout) && (
                <ReferenceLine
                  y={report.institutionalTarget ?? 5}
                  stroke="#be1823"
                  strokeDasharray="4 3"
                  strokeWidth={2}
                  label={{
                    value: isDropout ? 'Límite 5%' : `Meta ${formatPercent(report.institutionalTarget)}`,
                    position: 'right',
                    fill: '#be1823',
                    fontSize: 8,
                    fontWeight: 700,
                  }}
                />
              )}
              {isDropout && (
                <Bar dataKey="desercionGrafico" name={`Índice de Deserción ${isSrpDropout ? 'SRP' : '3ra Pentavalente'}`} fill="#14532d" isAnimationActive={false} minPointSize={minimumVisibleBarSize}>
                  {chartData.map((row) => <Cell key={row.id} fill={row.tasaDesercion === null || row.tasaDesercion < 0 || row.tasaDesercion >= 5 ? '#be1823' : '#14532d'} />)}
                  <LabelList dataKey="desercionGrafico" position="top" formatter={(value: number) => value === 0 && report.dropout === null ? '' : formatPercent(value)} fill="#123d36" fontSize={8} />
                </Bar>
              )}
              {!isDropout && (
                <Bar dataKey="porcentajeJunio" name={isProductivity ? 'Tasa hasta Junio' : '% Logrado a Junio'} stackId={isProductivity ? undefined : 'coverage'} fill="#14532d" isAnimationActive={false} minPointSize={minimumVisibleBarSize}>
                  <LabelList dataKey="porcentajeJunio" position="inside" formatter={(value: number) => value > 0 ? isProductivity ? formatRate(value) : formatPercent(value) : ''} fill="#ffffff" fontSize={8} />
                </Bar>
              )}
              {!isDropout && (
                <Bar dataKey="incrementoGrafico" name={isProductivity ? incrementLabel : 'Incremento Jul–Mes'} stackId={isProductivity ? undefined : 'coverage'} fill="#be1823" isAnimationActive={false} minPointSize={minimumVisibleBarSize}>
                  <LabelList dataKey="incrementoGrafico" position="inside" formatter={(value: number) => value > 0 ? isProductivity ? formatRate(value) : formatPercent(value) : ''} fill="#ffffff" fontSize={8} />
                  <LabelList dataKey="cobertura" position="top" formatter={(value: number) => isProductivity ? formatRate(value) : formatPercent(value)} fill="#123d36" fontSize={8} />
                </Bar>
              )}
            </BarChart>
          </div>
        )}
      </section>

      <section className="cai-print-table-section">
        <div className="cai-print-section-heading">
          <h3>Detalle analítico por establecimiento</h3>
          <span>{isDropout ? 'Índice calculado' : isProductivity ? 'Tasa acumulada' : 'Cobertura acumulada'} hasta {monthName} de {gestion}</span>
        </div>
        <table className="cai-print-table mx-auto table-fixed w-full border-collapse text-[8px] leading-tight">
          <colgroup>
            {isDropout ? (
              <>
                <col style={{ width: '28%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '14%' }} />
              </>
            ) : (
              <>
                <col style={{ width: '20%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
              </>
            )}
          </colgroup>
          <thead>
            <tr>
              <th>Centro de Salud</th>
              {isDropout ? (
                <>
                  <th>1ras dosis {isSrpDropout ? 'SRP' : 'pentavalente'}</th>
                  <th>{isSrpDropout ? '2das' : '3ras'} dosis</th>
                  <th>Deserción a junio</th>
                  <th>Deserción a {monthName}</th>
                  <th>Meta (&lt;5%)</th>
                </>
              ) : (
                <>
                  <th>{isProductivity ? 'Consultas (Nuevas y Repetidas)' : 'Población Programada'}</th>
                  <th>{isProductivity ? 'Actividades hasta Junio' : 'Atendidos a Junio'}</th>
                  <th>{isProductivity ? 'Tasa hasta Junio' : '% Logrado a Junio'}</th>
                  <th>{isProductivity ? `Actividades a ${monthName}` : `Atendidos a ${monthName} (Acum.)`}</th>
                  <th>{isProductivity ? `Tasa a ${monthName}` : `% Logrado a ${monthName}`}</th>
                  <th>{isProductivity ? `Actividades Jul-${monthName}` : `Incremento Atendidos (Jul-${monthName})`}</th>
                  <th>{isProductivity ? `Tasa Jul-${monthName}` : 'Incremento % (Diferencia)'}</th>
                  <th>{isProductivity ? 'Rango normativo' : 'Compromiso Gestión (Meta)'}</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              return (
                <tr key={row.id}>
                  <th>{row.nombre}</th>
                  {isDropout ? (
                    <>
                      <td>{formatNumber(row.poblacion)}</td>
                      <td>{formatNumber(row.atendidos)}</td>
                      <td>{formatPercent(row.porcentajeJunio)}</td>
                      <td>{formatPercent(row.tasaDesercion)}</td>
                      <td>&lt;5%</td>
                    </>
                  ) : (
                    <>
                      <td>{formatNumber(row.poblacion)}</td>
                      <td>{formatNumber(row.primerSemestre)}</td>
                      <td>{isProductivity ? formatRate(row.porcentajeJunio) : formatPercent(row.porcentajeJunio)}</td>
                      <td>{formatNumber(row.atendidos)}</td>
                      <td>{isProductivity ? formatRate(row.cobertura) : formatPercent(row.cobertura)}</td>
                      <td>{formatNumber(row.incrementoAtendidos)}</td>
                      <td>{isProductivity ? formatRate(row.porcentajeIncremento) : formatPercent(row.cobertura - row.porcentajeJunio)}</td>
                      <td>{isProductivity ? '0.00–1.00' : formatPercent(row.meta)}</td>
                    </>
                  )}
                </tr>
              )
            })}
            {rows.length === 0 && <tr><td className="cai-print-empty-cell" colSpan={isDropout ? 6 : 9}>No hay datos para mostrar con los filtros seleccionados.</td></tr>}
          </tbody>
        </table>
      </section>
    </article>
  )
}

export type CaiReporteImprimibleProps = {
  gestion?: number
}

export function CaiReporteImprimible({ gestion: initialGestion = 2026 }: CaiReporteImprimibleProps) {
  const [establishments, setEstablishments] = useState<Establishment[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [catalog, setCatalog] = useState<Indicator[]>([])
  const [activeIndicators, setActiveIndicators] = useState<Indicator[]>([])
  const [configurations, setConfigurations] = useState<Configuration[]>([])
  const [records, setRecords] = useState<MonthlyRecord[]>([])
  const [availableGestions, setAvailableGestions] = useState<number[]>([initialGestion])
  const [gestion, setGestion] = useState(initialGestion)
  const [month, setMonth] = useState(12)
  const [establishmentId, setEstablishmentId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [printRequested, setPrintRequested] = useState(false)

  useEffect(() => {
    const style = document.createElement('style')
    style.dataset.caiPrintPage = 'true'
    style.textContent = '@page { size: letter portrait; margin: 8mm; }'
    document.head.appendChild(style)
    return () => style.remove()
  }, [])

  useEffect(() => {
    let active = true
    async function loadCatalogs() {
      setIsLoading(true)
      setError('')
      try {
        const supabase = getSupabaseClient()
        const [establishmentsResult, groupsResult, catalogResult, activeResult, managements] = await Promise.all([
          supabase
            .from('cai_establecimientos')
            .select('id, nombre')
            .eq('mostrar_en_cai', true)
            .order('nombre'),
          supabase.from('cai_grupos').select('id, nombre, orden').order('orden'),
          supabase.from('cai_indicadores').select('id, grupo_id, numero_indicador, descripcion, numerador_explicacion, denominador_explicacion'),
          supabase.from('cai_indicadores').select('id, grupo_id, numero_indicador, descripcion, numerador_explicacion, denominador_explicacion').eq('activo', true),
          fetchAllPages(async (from, to) =>
            supabase.from('cai_config_establecimiento').select('gestion').order('gestion', { ascending: false }).range(from, to),
          ),
        ])
        for (const result of [establishmentsResult, groupsResult, catalogResult, activeResult]) {
          if (result.error) throw result.error
        }
        const years = [...new Set(managements.map((row) => Number(row.gestion)).filter(Number.isFinite))]
          .sort((a, b) => b - a)
        const orderedCatalog = (catalogResult.data ?? []).slice().sort(
          (a, b) => (Number(a.numero_indicador) || 0) - (Number(b.numero_indicador) || 0),
        )
        const orderedActive = (activeResult.data ?? []).slice().sort(
          (a, b) => (Number(a.numero_indicador) || 0) - (Number(b.numero_indicador) || 0),
        )
        if (active) {
          setEstablishments(establishmentsResult.data ?? [])
          setGroups(groupsResult.data ?? [])
          setCatalog(orderedCatalog)
          setActiveIndicators(orderedActive)
          setAvailableGestions(years.length ? years : [initialGestion])
          setGestion(years.includes(initialGestion) || years.length === 0 ? initialGestion : years[0])
        }
      } catch (loadError) {
        if (active) setError(`No se pudieron cargar los catálogos: ${errorText(loadError)}`)
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void loadCatalogs()
    return () => { active = false }
  }, [initialGestion])

  useEffect(() => {
    let active = true
    async function loadReportData() {
      if (activeIndicators.length === 0) {
        setConfigurations([])
        setRecords([])
        return
      }
      setIsLoading(true)
      setError('')
      try {
        const sources = activeIndicators.flatMap((indicator) =>
          isCalculatedDropoutIndicator(indicator)
            ? Object.values(getDropoutSourceIndicators(indicator, catalog))
              .filter((source): source is Indicator => Boolean(source)).map((source) => source.id)
            : [],
        )
        const reportIndicatorIds = [...new Set([...activeIndicators.map(({ id }) => id), ...sources])]
        const supabase = getSupabaseClient()
        const [configData, recordData] = await Promise.all([
          fetchAllPages(async (from, to) =>
            supabase.from('cai_config_establecimiento')
              .select('establecimiento_id, indicador_id, compromiso_gestion, poblacion_programada')
              .eq('gestion', gestion)
              .in('indicador_id', activeIndicators.map(({ id }) => id))
              .range(from, to),
          ),
          fetchAllPages(async (from, to) =>
            supabase.from('cai_registros_mensuales')
              .select('establecimiento_id, indicador_id, mes, valor_numerador, valor_denominador')
              .eq('gestion', gestion)
              .lte('mes', 12)
              .in('indicador_id', reportIndicatorIds)
              .range(from, to),
          ),
        ])
        if (active) {
          setConfigurations(configData)
          setRecords(recordData)
        }
      } catch (loadError) {
        if (active) setError(`No se pudieron cargar los datos de impresión: ${errorText(loadError)}`)
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void loadReportData()
    return () => { active = false }
  }, [activeIndicators, catalog, gestion])

  const reports = useMemo(() => activeIndicators
    .filter((indicator) => !groupId || indicator.grupo_id === groupId)
    .map((indicator) => buildReport(
      indicator, groups, establishments, configurations, records, catalog, establishmentId, month,
    )), [activeIndicators, groupId, groups, establishments, configurations, records, catalog, establishmentId, month])

  useEffect(() => {
    if (!printRequested || isLoading || error || reports.length === 0) return
    let secondFrame = 0
    let printTimer = 0
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'))
        printTimer = window.setTimeout(() => {
          window.print()
          setPrintRequested(false)
        }, 150)
      })
    })
    return () => {
      window.cancelAnimationFrame(firstFrame)
      if (secondFrame) window.cancelAnimationFrame(secondFrame)
      if (printTimer) window.clearTimeout(printTimer)
    }
  }, [printRequested, isLoading, error, reports.length])

  useEffect(() => {
    const clearRequest = () => setPrintRequested(false)
    window.addEventListener('afterprint', clearRequest)
    return () => window.removeEventListener('afterprint', clearRequest)
  }, [])

  const filteredEstablishments = establishmentId
    ? establishments.filter((item) => item.id === establishmentId)
    : establishments
  const visibleEstablishmentCount = filteredEstablishments.length
  const selectedEstablishmentName = establishmentId
    ? establishments.find((item) => item.id === establishmentId)?.nombre ?? 'Establecimiento seleccionado'
    : 'Todos los establecimientos'

  return (
    <div className="cai-print-page">
      <section className="cai-print-controls print:hidden">
        <div className="cai-print-controls-heading">
          <div>
            <h2>Filtros de impresión</h2>
            <p>Prepare un reporte independiente por cada indicador activo.</p>
          </div>
          <button
            type="button"
            className="cai-print-button"
            onClick={() => setPrintRequested(true)}
            disabled={isLoading || Boolean(error) || reports.length === 0}
          >
            <Printer size={18} aria-hidden="true" />
            Imprimir todos ({reports.length})
          </button>
        </div>
        <div className="cai-print-filters">
          <label>Gestión
            <select className={selectClass} value={gestion} onChange={(event) => setGestion(Number(event.target.value))} disabled={isLoading}>
              {availableGestions.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label>Mes de evaluación
            <select className={selectClass} value={month} onChange={(event) => setMonth(Number(event.target.value))}>
              {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
          </label>
          <label>Establecimiento de salud
            <select className={selectClass} value={establishmentId} onChange={(event) => setEstablishmentId(event.target.value)} disabled={isLoading}>
              <option value="">Todos los establecimientos</option>
              {establishments.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
          </label>
          <label>Grupo de indicadores
            <select className={selectClass} value={groupId} onChange={(event) => setGroupId(event.target.value)} disabled={isLoading}>
              <option value="">Todos los grupos</option>
              {groups.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
          </label>
        </div>
        {isLoading && <p className="cai-print-feedback">Cargando los indicadores y sus datos…</p>}
        {error && <p className="cai-print-error" role="alert">{error}</p>}
        {!isLoading && !error && reports.length === 0 && <p className="cai-print-feedback">No hay indicadores activos para los filtros seleccionados.</p>}
        {!isLoading && !error && reports.length > 0 && (
          <p className="cai-print-feedback">
            {reports.length} indicadores activos · {visibleEstablishmentCount} establecimientos disponibles · acumulado hasta {MONTHS[month - 1]} de {gestion}
          </p>
        )}
      </section>
      {!isLoading && !error && reports.map((report, index) => (
        <IndicatorPrintPage
          key={report.indicator.id}
          report={report}
          gestion={gestion}
          month={month}
          establishmentName={selectedEstablishmentName}
          isLast={index === reports.length - 1}
        />
      ))}
    </div>
  )
}
