import { getSupabaseClient } from './supabaseClient'

type GestionRow = { gestion: number }
type PageResult = {
  data: GestionRow[] | null
  error: { message: string } | null
}

export function getDefaultGestion(availableGestions: number[] = []): number {
  const currentYear = new Date().getFullYear()
  const preferredYear = currentYear === 2027 ? currentYear : 2026
  if (availableGestions.includes(preferredYear)) return preferredYear
  return currentYear
}

async function loadGestiones(
  loadPage: (from: number, to: number) => Promise<PageResult>,
): Promise<number[]> {
  const rows: GestionRow[] = []
  const pageSize = 1000
  let from = 0

  while (true) {
    const { data, error } = await loadPage(from, from + pageSize - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows.map(({ gestion }) => gestion)
    from += pageSize
  }
}

export async function fetchAvailableGestiones(): Promise<number[]> {
  const supabase = getSupabaseClient()
  const [configurationYears, recordYears] = await Promise.all([
    loadGestiones(async (from, to) =>
      await supabase
        .from('cai_config_establecimiento')
        .select('gestion')
        .order('gestion', { ascending: false })
        .order('establecimiento_id')
        .order('indicador_id')
        .range(from, to),
    ),
    loadGestiones(async (from, to) =>
      await supabase
        .from('cai_registros_mensuales')
        .select('gestion')
        .order('gestion', { ascending: false })
        .order('establecimiento_id')
        .order('indicador_id')
        .order('mes')
        .range(from, to),
    ),
  ])

  const currentYear = new Date().getFullYear()
  return [...new Set([currentYear, currentYear + 1, ...configurationYears, ...recordYears])]
    .filter(Number.isInteger)
    .sort((first, second) => second - first)
}
