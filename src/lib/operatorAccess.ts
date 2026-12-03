import { getSupabaseClient } from './supabaseClient'
import type { CaiSession } from '../components/CaiIdentificacionForm'
import type { Database } from './database.types'

type OperatorProfile = Omit<CaiSession, 'accessToken'>

export class OperatorAccessError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'OperatorAccessError'
    this.status = status
  }
}

export type OperatorLoginResponse = {
  accessToken: string
  expiresAt: string
  session: OperatorProfile
}

export type OperatorReportData = {
  configurations: Pick<
    Database['public']['Tables']['cai_config_establecimiento']['Row'],
    'establecimiento_id' | 'indicador_id' | 'compromiso_gestion' | 'poblacion_programada'
  >[]
  records: Pick<
    Database['public']['Tables']['cai_registros_mensuales']['Row'],
    'establecimiento_id' | 'indicador_id' | 'mes' | 'valor_numerador' | 'valor_denominador'
  >[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function invokeOperatorAccess<T>(
  body: Record<string, unknown>,
  accessToken?: string,
): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke<T>('cai-access', {
    body,
    headers: accessToken ? { 'x-cai-operator-session': accessToken } : undefined,
  })

  if (error) {
    let message = error.message
    const context: unknown = 'context' in error ? error.context : undefined
    if (context instanceof Response) {
      const status = context.status
      if (accessToken && status === 401) {
        window.dispatchEvent(new Event('cai-operator-session-expired'))
      }
      try {
        const responseBody: unknown = await context.clone().json()
        if (isRecord(responseBody) && typeof responseBody.error === 'string') {
          message = responseBody.error
        }
      } catch {
        message = error.message
      }
      throw new OperatorAccessError(message, status)
    }
    throw new OperatorAccessError(message)
  }

  if (data === null) throw new Error('El servidor no devolvió datos de la operación.')
  return data
}

export function loginOperator(username: string, password: string): Promise<OperatorLoginResponse> {
  return invokeOperatorAccess<OperatorLoginResponse>({ action: 'login', username, password })
}

export async function restoreOperatorSession(accessToken: string): Promise<OperatorProfile> {
  const result = await invokeOperatorAccess<{ session: OperatorProfile }>(
    { action: 'restore' },
    accessToken,
  )
  return result.session
}

export function revokeOperatorSession(accessToken: string): Promise<{ success: boolean }> {
  return invokeOperatorAccess<{ success: boolean }>({ action: 'logout' }, accessToken)
}

export function getOperatorRegistrationConfig(
  accessToken: string,
  indicatorId: string,
  gestion: number,
): Promise<{
  data: Pick<
    Database['public']['Tables']['cai_config_establecimiento']['Row'],
    'compromiso_gestion' | 'poblacion_programada'
  > | null
}> {
  return invokeOperatorAccess(
    { action: 'registration_config', indicatorId, gestion },
    accessToken,
  )
}

export function getOperatorRegistrationRecord(
  accessToken: string,
  indicatorId: string,
  gestion: number,
  mes: number,
): Promise<{
  data: Pick<
    Database['public']['Tables']['cai_registros_mensuales']['Row'],
    'valor_numerador' | 'valor_denominador'
  > | null
}> {
  return invokeOperatorAccess(
    { action: 'registration_record', indicatorId, gestion, mes },
    accessToken,
  )
}

export function getOperatorDropoutRecords(
  accessToken: string,
  indicatorIds: string[],
  gestion: number,
  mes: number,
): Promise<{
  data: Pick<
    Database['public']['Tables']['cai_registros_mensuales']['Row'],
    'indicador_id' | 'valor_numerador'
  >[]
}> {
  return invokeOperatorAccess(
    { action: 'dropout_source_records', indicatorIds, gestion, mes },
    accessToken,
  )
}

export function saveOperatorRegistration(
  accessToken: string,
  body: {
    indicatorId: string
    gestion: number
    mes?: number
    valorNumerador?: number
    valorDenominador?: number | null
    configuration?: {
      compromisoGestion: number
      poblacionProgramada: number
    }
  },
): Promise<{ success: boolean }> {
  return invokeOperatorAccess({ action: 'save_registration', ...body }, accessToken)
}

export function getOperatorReportData(
  accessToken: string,
  gestion: number,
  configIndicatorId: string,
  recordIndicatorIds: string[],
): Promise<OperatorReportData> {
  return invokeOperatorAccess(
    { action: 'report_data', gestion, configIndicatorId, recordIndicatorIds },
    accessToken,
  )
}
