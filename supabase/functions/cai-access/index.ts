import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  isCalculatedDropoutIndicator,
  isMaternalBirthEstablishment,
  isMaternalBirthIndicator,
  isMonthlyProductivityIndicator,
} from '../../../src/lib/indicatorMetrics.ts'
import { registrarAuditoria } from '../../../src/lib/auditoria.ts'
import type { Database } from '../../../src/lib/database.types.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-cai-operator-session',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const pageSize = 1000
const sessionLifetimeMs = 12 * 60 * 60 * 1000
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function requiredString(body: JsonRecord, key: string): string {
  const value = body[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new RequestError(`El campo ${key} es obligatorio.`, 400)
  }
  return value.trim()
}

function requiredUuid(body: JsonRecord, key: string): string {
  const value = requiredString(body, key)
  if (!uuidPattern.test(value)) throw new RequestError(`El campo ${key} no es válido.`, 400)
  return value
}

function requiredInteger(body: JsonRecord, key: string, minimum: number, maximum: number): number {
  const value = body[key]
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RequestError(`El campo ${key} no es válido.`, 400)
  }
  return value
}

function requiredNonNegativeNumber(body: JsonRecord, key: string): number {
  const value = body[key]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RequestError(`El campo ${key} debe ser un número válido igual o mayor a cero.`, 400)
  }
  return value
}

class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function createAccessToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function loadAll<T>(
  fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1)
    if (error) throw new Error(error.message)
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Método no permitido.' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'La función de acceso no está configurada en el servidor.' }, 500)
  }

  try {
    const bodyValue: unknown = await request.json()
    if (!isRecord(bodyValue)) throw new RequestError('Solicitud no válida.', 400)
    const body = bodyValue
    const action = requiredString(body, 'action')
    const serviceClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    if (action === 'login') {
      const username = requiredString(body, 'username')
      const password = body.password
      if (typeof password !== 'string' || password.length === 0) {
        throw new RequestError('El campo password es obligatorio.', 400)
      }
      const loginScopeHash = await hashToken(`operator-login:${username.toLocaleLowerCase()}`)
      const { data: canAttemptLogin, error: throttleError } = await serviceClient.rpc(
        'cai_operador_login_throttle',
        { p_scope_hash: loginScopeHash },
      )
      if (throttleError) throw new Error(throttleError.message)
      if (!canAttemptLogin) {
        return jsonResponse(
          { error: 'Se alcanzó el límite de intentos. Espere 15 minutos antes de volver a intentarlo.' },
          429,
        )
      }

      const { data, error } = await serviceClient.rpc('cai_operador_login', {
        p_usuario: username,
        p_contrasena: password,
      })
      if (error) {
        if (error.code === '28000') {
          return jsonResponse({ error: 'Usuario o contraseña incorrectos.' }, 401)
        }
        console.error('cai-access login RPC failed:', error)
        return jsonResponse({ error: 'No se pudo completar el inicio de sesión.' }, 500)
      }

      const operator = data?.[0]
      if (!operator) return jsonResponse({ error: 'Usuario o contraseña incorrectos.' }, 401)
      const { data: activeEstablishment, error: establishmentError } = await serviceClient
        .from('cai_establecimientos')
        .select('id')
        .eq('id', operator.establecimiento_id)
        .eq('mostrar_en_cai', true)
        .maybeSingle()
      if (establishmentError) throw new Error(establishmentError.message)
      if (!activeEstablishment) {
        return jsonResponse(
          { error: 'Este establecimiento ya no está habilitado para el CAI. Comuníquese con el Administrador de la Secretaría de Salud.' },
          403,
        )
      }
      if (operator.estado !== 'activo') {
        const message = operator.estado === 'pendiente'
          ? 'Su cuenta aún se encuentra pendiente de aprobación por el Administrador de la Secretaría de Salud.'
          : 'Esta cuenta no está activa. Comuníquese con el Administrador de la Secretaría de Salud.'
        return jsonResponse({ error: message }, 403)
      }

      const { error: resetError } = await serviceClient.rpc('cai_operador_login_throttle', {
        p_scope_hash: loginScopeHash,
        p_reset: true,
      })
      if (resetError) throw new Error(resetError.message)

      const accessToken = createAccessToken()
      const expiresAt = new Date(Date.now() + sessionLifetimeMs).toISOString()
      const { error: expiredSessionError } = await serviceClient
        .from('cai_operador_sesiones')
        .delete()
        .lt('expires_at', new Date().toISOString())
      if (expiredSessionError) throw new Error(expiredSessionError.message)

      const { error: sessionError } = await serviceClient
        .from('cai_operador_sesiones')
        .insert({
          token_hash: await hashToken(accessToken),
          operador_id: operator.id,
          expires_at: expiresAt,
        })
      if (sessionError) throw new Error(`No se pudo crear la sesión del operador: ${sessionError.message}`)

      return jsonResponse({
        accessToken,
        expiresAt,
        session: {
          operadorId: operator.id,
          usuario: operator.usuario,
          responsable: operator.nombre_completo,
          telefono: operator.telefono ?? '',
          establecimientoId: operator.establecimiento_id,
          establecimientoNombre: operator.establecimiento_nombre,
        },
      })
    }

    const accessToken = request.headers.get('x-cai-operator-session')
    if (!accessToken) throw new RequestError('La sesión del operador es obligatoria.', 401)
    const tokenHash = await hashToken(accessToken)
    const { data: sessionRecord, error: sessionError } = await serviceClient
      .from('cai_operador_sesiones')
      .select('operador_id')
      .eq('token_hash', tokenHash)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (sessionError) throw new Error(sessionError.message)
    if (!sessionRecord) throw new RequestError('La sesión expiró. Inicie sesión nuevamente.', 401)

    if (action === 'logout') {
      const { error } = await serviceClient
        .from('cai_operador_sesiones')
        .update({ revoked_at: new Date().toISOString() })
        .eq('token_hash', tokenHash)
        .is('revoked_at', null)
      if (error) throw new Error(error.message)
      return jsonResponse({ success: true })
    }

    const { data: operator, error: operatorError } = await serviceClient
      .from('cai_operadores')
      .select('id, usuario, nombre_completo, telefono, establecimiento_id, estado')
      .eq('id', sessionRecord.operador_id)
      .maybeSingle()
    if (operatorError) throw new Error(operatorError.message)
    if (!operator || operator.estado !== 'activo' || !operator.establecimiento_id) {
      throw new RequestError('La cuenta ya no está habilitada para ingresar.', 401)
    }

    const { data: establishment, error: establishmentError } = await serviceClient
      .from('cai_establecimientos')
      .select('nombre')
      .eq('id', operator.establecimiento_id)
      .eq('mostrar_en_cai', true)
      .maybeSingle()
    if (establishmentError) throw new Error(establishmentError.message)
    if (!establishment) {
      throw new RequestError('Este establecimiento ya no está habilitado para el CAI.', 403)
    }

    if (action === 'restore') {
      return jsonResponse({
        session: {
          operadorId: operator.id,
          usuario: operator.usuario,
          responsable: operator.nombre_completo,
          telefono: operator.telefono ?? '',
          establecimientoId: operator.establecimiento_id,
          establecimientoNombre: establishment.nombre,
        },
      })
    }

    if (action === 'registration_config') {
      const indicatorId = requiredUuid(body, 'indicatorId')
      const year = requiredInteger(body, 'gestion', 2000, 2200)
      const { data, error } = await serviceClient
        .from('cai_config_establecimiento')
        .select('compromiso_gestion, poblacion_programada')
        .eq('establecimiento_id', operator.establecimiento_id)
        .eq('indicador_id', indicatorId)
        .eq('gestion', year)
        .maybeSingle()
      if (error) throw new Error(error.message)
      return jsonResponse({ data })
    }

    if (action === 'registration_record') {
      const indicatorId = requiredUuid(body, 'indicatorId')
      const year = requiredInteger(body, 'gestion', 2000, 2200)
      const month = requiredInteger(body, 'mes', 1, 12)
      const { data, error } = await serviceClient
        .from('cai_registros_mensuales')
        .select('valor_numerador, valor_denominador')
        .eq('establecimiento_id', operator.establecimiento_id)
        .eq('indicador_id', indicatorId)
        .eq('gestion', year)
        .eq('mes', month)
        .maybeSingle()
      if (error) throw new Error(error.message)
      return jsonResponse({ data })
    }

    if (action === 'dropout_source_records') {
      const indicatorIds = body.indicatorIds
      if (
        !Array.isArray(indicatorIds) ||
        indicatorIds.length < 1 ||
        indicatorIds.length > 8 ||
        !indicatorIds.every((id) => typeof id === 'string' && uuidPattern.test(id))
      ) {
        throw new RequestError('La lista de indicadores no es válida.', 400)
      }
      const year = requiredInteger(body, 'gestion', 2000, 2200)
      const month = requiredInteger(body, 'mes', 1, 12)
      const { data, error } = await serviceClient
        .from('cai_registros_mensuales')
        .select('indicador_id, valor_numerador')
        .eq('establecimiento_id', operator.establecimiento_id)
        .eq('gestion', year)
        .lte('mes', month)
        .in('indicador_id', indicatorIds)
      if (error) throw new Error(error.message)
      return jsonResponse({ data: data ?? [] })
    }

    if (action === 'save_registration') {
      const indicatorId = requiredUuid(body, 'indicatorId')
      const year = requiredInteger(body, 'gestion', 2000, 2200)
      const hasMonthlyValues =
        body.mes !== undefined ||
        body.valorNumerador !== undefined ||
        body.valorDenominador !== undefined
      const month = hasMonthlyValues ? requiredInteger(body, 'mes', 1, 12) : null
      const numerator = hasMonthlyValues ? requiredNonNegativeNumber(body, 'valorNumerador') : null
      const denominator = !hasMonthlyValues
        ? null
        : body.valorDenominador === null
          ? null
          : requiredNonNegativeNumber(body, 'valorDenominador')
      const configuration = body.configuration
      let annualCommitment: number | null = null
      let annualPopulation: number | null = null

      const { data: indicator, error: indicatorError } = await serviceClient
        .from('cai_indicadores')
        .select('grupo_id, numero_indicador')
        .eq('id', indicatorId)
        .maybeSingle()
      if (indicatorError) throw new Error(indicatorError.message)
      if (!indicator) throw new RequestError('El indicador seleccionado no existe.', 400)
      if (isCalculatedDropoutIndicator(indicator)) {
        throw new RequestError('Este indicador se calcula automáticamente y no admite registros manuales.', 403)
      }

      const { data: group, error: groupError } = await serviceClient
        .from('cai_grupos')
        .select('id, nombre')
        .eq('id', indicator.grupo_id)
        .maybeSingle()
      if (groupError) throw new Error(groupError.message)
      if (!group) throw new RequestError('El grupo del indicador no existe.', 400)
      const isProductivityIndicator = isMonthlyProductivityIndicator(indicator, [group])

      if (isProductivityIndicator) {
        if (configuration !== undefined && configuration !== null) {
          throw new RequestError('El indicador de productividad no tiene configuración anual editable.', 400)
        }
        if (!hasMonthlyValues) {
          throw new RequestError('El indicador de productividad requiere un registro mensual.', 400)
        }
        if (denominator === null) {
          throw new RequestError('El indicador de productividad requiere un denominador mensual.', 400)
        }
      } else {
        if (denominator !== null) {
          throw new RequestError('Este indicador no admite denominador mensual.', 400)
        }
        if (!isRecord(configuration)) {
          throw new RequestError('La configuración anual del indicador es obligatoria.', 400)
        }
        annualCommitment = requiredNonNegativeNumber(configuration, 'compromisoGestion')
        annualPopulation = requiredNonNegativeNumber(configuration, 'poblacionProgramada')
        if (!Number.isInteger(annualPopulation)) {
          throw new RequestError('La población programada debe ser un número entero igual o mayor a cero.', 400)
        }
      }

      if (isMaternalBirthIndicator(indicator, [group])) {
        const { data: establishment, error: establishmentError } = await serviceClient
          .from('cai_establecimientos')
          .select('nombre')
          .eq('id', operator.establecimiento_id)
          .eq('mostrar_en_cai', true)
          .single()
        if (establishmentError) throw new Error(establishmentError.message)
        if (!isMaternalBirthEstablishment(establishment)) {
          throw new RequestError('El indicador 26 no aplica a este establecimiento.', 403)
        }
      }

      if (!isProductivityIndicator) {
        if (annualCommitment === null || annualPopulation === null) {
          throw new RequestError('La configuración anual del indicador es obligatoria.', 400)
        }

        const { error: configurationError } = await serviceClient
          .from('cai_config_establecimiento')
          .upsert(
            {
              establecimiento_id: operator.establecimiento_id,
              indicador_id: indicatorId,
              gestion: year,
              compromiso_gestion: annualCommitment,
              poblacion_programada: annualPopulation,
            },
            { onConflict: 'establecimiento_id,indicador_id,gestion' },
          )
        if (configurationError) {
          console.error('cai-access save_registration configuration upsert failed:', configurationError)
          throw new RequestError(
            `No se pudo guardar la configuración anual: ${configurationError.message}`,
            500,
          )
        }
        await registrarAuditoria(serviceClient, {
          actorTipo: 'operador',
          actorId: operator.id,
          actorNombre: operator.nombre_completo,
          accion: 'meta_anual_guardada',
          modulo: 'Registro de Datos',
          entidad: 'cai_config_establecimiento',
          entidadId: `${operator.establecimiento_id}:${indicatorId}:${year}`,
          descripcion: `Se guardó la meta anual del indicador ${indicator.numero_indicador ?? indicatorId} (${year}).`,
          datosNuevos: {
            gestion: year,
            establecimiento_id: operator.establecimiento_id,
            indicador_id: indicatorId,
            compromiso_gestion: annualCommitment,
            poblacion_programada: annualPopulation,
          },
          establecimientoId: operator.establecimiento_id,
        })
      }

      if (!hasMonthlyValues) {
        return jsonResponse({ success: true, configurationSaved: true, monthlySaved: false })
      }
      if (month === null || numerator === null) {
        throw new RequestError('Los valores del registro mensual no son válidos.', 400)
      }

      const { error } = await serviceClient
        .from('cai_registros_mensuales')
        .upsert(
          {
            establecimiento_id: operator.establecimiento_id,
            indicador_id: indicatorId,
            gestion: year,
            mes: month,
            valor_numerador: numerator,
            valor_denominador: denominator,
          },
          { onConflict: 'establecimiento_id,indicador_id,gestion,mes' },
        )
      if (error) {
        console.error('cai-access save_registration monthly upsert failed:', error)
        throw new RequestError(
          isProductivityIndicator
            ? `No se pudo guardar el registro mensual: ${error.message}`
            : `La configuración anual se guardó, pero no se pudo guardar el registro mensual: ${error.message}`,
          500,
        )
      }
      await registrarAuditoria(serviceClient, {
        actorTipo: 'operador',
        actorId: operator.id,
        actorNombre: operator.nombre_completo,
        accion: 'avance_mensual_guardado',
        modulo: 'Registro de Datos',
        entidad: 'cai_registros_mensuales',
        entidadId: `${operator.establecimiento_id}:${indicatorId}:${year}:${month}`,
        descripcion: `Se guardó el avance mensual del indicador ${indicator.numero_indicador ?? indicatorId} para ${year}.`,
        datosNuevos: {
          gestion: year,
          establecimiento_id: operator.establecimiento_id,
          indicador_id: indicatorId,
          mes: month,
          valor_numerador: numerator,
          valor_denominador: denominator,
        },
        establecimientoId: operator.establecimiento_id,
      })
      return jsonResponse({ success: true, configurationSaved: !isProductivityIndicator, monthlySaved: true })
    }

    if (action === 'report_data') {
      const year = requiredInteger(body, 'gestion', 2000, 2200)
      const configIndicatorId = requiredUuid(body, 'configIndicatorId')
      const recordIndicatorIds = body.recordIndicatorIds
      if (
        !Array.isArray(recordIndicatorIds) ||
        recordIndicatorIds.length < 1 ||
        recordIndicatorIds.length > 16 ||
        !recordIndicatorIds.every((id) => typeof id === 'string' && uuidPattern.test(id))
      ) {
        throw new RequestError('La lista de indicadores del reporte no es válida.', 400)
      }

      const configurations = await loadAll((from, to) =>
        serviceClient
          .from('cai_config_establecimiento')
          .select('establecimiento_id, indicador_id, compromiso_gestion, poblacion_programada')
          .eq('establecimiento_id', operator.establecimiento_id)
          .eq('gestion', year)
          .eq('indicador_id', configIndicatorId)
          .range(from, to),
      )
      const records = await loadAll((from, to) =>
        serviceClient
          .from('cai_registros_mensuales')
          .select('establecimiento_id, indicador_id, mes, valor_numerador, valor_denominador')
          .eq('establecimiento_id', operator.establecimiento_id)
          .eq('gestion', year)
          .lte('mes', 12)
          .in('indicador_id', recordIndicatorIds)
          .range(from, to),
      )
      return jsonResponse({ configurations, records })
    }

    throw new RequestError('La operación solicitada no está disponible.', 400)
  } catch (error) {
    if (error instanceof RequestError) return jsonResponse({ error: error.message }, error.status)
    const message = error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
    console.error('cai-access request failed:', error)
    return jsonResponse({ error: 'No se pudo completar la operación.' }, 500)
  }
})
