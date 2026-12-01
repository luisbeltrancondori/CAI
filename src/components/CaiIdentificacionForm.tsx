import { useEffect, useState, type FormEvent } from 'react'
import {
  BarChart3,
  Eye,
  EyeOff,
  Handshake,
  KeyRound,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'
import logoGam from '../assets/logo gam.png'
import logoSus from '../assets/logo_SUS.png'
import photoMontero from '../assets/Montero.jpeg'
import { getSupabaseClient } from '../lib/supabaseClient'
import type { Database } from '../lib/database.types'

export type CaiSession = {
  operadorId: string
  usuario: string
  responsable: string
  telefono: string
  establecimientoId: string
  establecimientoNombre: string
}

export type CaiAdminSession = {
  email: string
}

type Establecimiento = Pick<
  Database['public']['Tables']['cai_establecimientos']['Row'],
  'id' | 'nombre'
>

type CaiIdentificacionFormProps = {
  onIdentified: (session: CaiSession) => void
  onAdminIdentified: (session: CaiAdminSession) => void
  onGuestAccess: () => void
}

type AuthMode = 'login' | 'register' | 'admin'

const inputClassName =
  'mt-2 block w-full rounded-xl border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 focus:border-cai-600 focus:ring-cai-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 lg:py-2.5'

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message
    if (typeof message === 'string') return message
  }
  return 'Ocurrió un error inesperado.'
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code
    if (typeof code === 'string') return code
  }
  return undefined
}

export function CaiIdentificacionForm({
  onIdentified,
  onAdminIdentified,
  onGuestAccess,
}: CaiIdentificacionFormProps) {
  const [establecimientos, setEstablecimientos] = useState<Establecimiento[]>([])
  const [mode, setMode] = useState<AuthMode>('login')
  const [nombreCompleto, setNombreCompleto] = useState('')
  const [cedula, setCedula] = useState('')
  const [telefono, setTelefono] = useState('')
  const [establecimientoId, setEstablecimientoId] = useState('')
  const [usuario, setUsuario] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [isLoadingEstablecimientos, setIsLoadingEstablecimientos] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [registrationMessage, setRegistrationMessage] = useState('')
  const [establecimientosError, setEstablecimientosError] = useState('')

  useEffect(() => {
    let active = true

    async function loadEstablecimientos() {
      setIsLoadingEstablecimientos(true)
      try {
        const { data, error: queryError } = await getSupabaseClient()
          .from('cai_establecimientos')
          .select('id, nombre')
          .order('nombre')
        if (queryError) throw queryError
        if (active) setEstablecimientos(data ?? [])
      } catch (loadError) {
        if (active) {
          setEstablecimientosError(`No se pudieron cargar los establecimientos: ${errorMessage(loadError)}`)
        }
      } finally {
        if (active) setIsLoadingEstablecimientos(false)
      }
    }

    void loadEstablecimientos()
    return () => {
      active = false
    }
  }, [])

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setRegistrationMessage('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const normalizedUsuario = usuario.trim()
    if (!normalizedUsuario || !contrasena) {
      setError('Ingrese el usuario y la contraseña.')
      return
    }

    if (mode === 'register') {
      if (contrasena.length < 8) {
        setError('La contraseña debe tener al menos 8 caracteres.')
        return
      }
      if (!nombreCompleto.trim()) {
        setError('Ingrese el nombre completo del operador.')
        return
      }
      if (!cedula.trim()) {
        setError('Ingrese el número de cédula.')
        return
      }
      if (!establecimientos.find((item) => item.id === establecimientoId)) {
        setError('Seleccione un centro de salud válido.')
        return
      }
    }

    setIsSubmitting(true)
    try {
      const supabase = getSupabaseClient()
      if (mode === 'admin') {
        const { data, error: loginError } = await supabase.auth.signInWithPassword({
          email: normalizedUsuario,
          password: contrasena,
        })
        if (loginError) throw loginError
        const { data: isAuthorized, error: authorizationError } = await supabase.rpc(
          'cai_admin_es_autorizado',
        )
        if (authorizationError) {
          const { error: signOutError } = await supabase.auth.signOut()
          if (signOutError) throw signOutError
          throw authorizationError
        }
        if (!isAuthorized) {
          const { error: signOutError } = await supabase.auth.signOut()
          if (signOutError) throw signOutError
          setError('Esta cuenta no está autorizada como Administrador.')
          return
        }
        onAdminIdentified({ email: data.user.email ?? normalizedUsuario })
        return
      }

      if (mode === 'login') {
        const { data, error: loginError } = await supabase.rpc('cai_operador_login', {
          p_usuario: normalizedUsuario,
          p_contrasena: contrasena,
        })
        if (loginError) throw loginError
        const operator = data?.[0]
        if (!operator) {
          setError('Usuario o contraseña incorrectos.')
          return
        }
        if (operator.estado !== 'activo') {
          setError(
            operator.estado === 'pendiente'
              ? 'Su cuenta aún se encuentra pendiente de aprobación por el Administrador de la Secretaría de Salud.'
              : 'Esta cuenta no está activa. Comuníquese con el Administrador de la Secretaría de Salud.',
          )
          return
        }
        onIdentified({
          operadorId: operator.id,
          usuario: operator.usuario,
          responsable: operator.nombre_completo,
          telefono: operator.telefono ?? '',
          establecimientoId: operator.establecimiento_id,
          establecimientoNombre: operator.establecimiento_nombre,
        })
        return
      }

      const { data, error: registerError } = await supabase.rpc('cai_operador_registrar', {
        p_nombre_completo: nombreCompleto.trim(),
        p_cedula: cedula.trim(),
        p_telefono: telefono.trim(),
        p_establecimiento_id: establecimientoId,
        p_usuario: normalizedUsuario,
        p_contrasena: contrasena,
      })
      if (registerError) throw registerError
      const operator = data?.[0]
      if (!operator) throw new Error('El registro no devolvió los datos del operador.')

      setRegistrationMessage(
        '¡Registro completado! Su cuenta está pendiente de aprobación por el Administrador de la Secretaría de Salud. Podrá iniciar sesión una vez sea autorizada.',
      )
      setMode('login')
      setContrasena('')
      setCedula('')
    } catch (submitError) {
      const message = errorMessage(submitError)
      if (mode === 'login' && errorCode(submitError) === '28000') {
        setError('Usuario o contraseña incorrectos.')
      } else if (mode === 'register' && errorCode(submitError) === '23505') {
        setError(
          message.includes('cai_operadores_cedula')
            ? 'Ese número de cédula ya tiene una solicitud o cuenta registrada.'
            : 'Ese nombre de usuario ya está registrado.',
        )
      } else {
        setError(message)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-shell flex min-h-screen w-full flex-col overflow-x-hidden bg-[#eef2f5] lg:grid lg:grid-cols-[minmax(0,65fr)_minmax(390px,35fr)]">
      <section
        aria-label="Identidad institucional"
        className="relative isolate flex min-h-[260px] flex-col overflow-hidden bg-[#be1823] text-white lg:min-h-[calc(100vh-72px)]"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: `url(${photoMontero})` }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(105deg,rgba(185,22,34,0.98)_0%,rgba(185,22,34,0.94)_42%,rgba(185,22,34,0.45)_68%,rgba(185,22,34,0.05)_100%)]"
        />
        <div aria-hidden="true" className="absolute -right-28 -top-32 h-80 w-80 rounded-full border border-white/15" />
        <div aria-hidden="true" className="absolute -bottom-48 right-[-8rem] h-[28rem] w-[28rem] rounded-full border-[70px] border-white/[0.07]" />
        <div
          aria-hidden="true"
          className="absolute left-0 top-0 z-0 h-28 w-[min(34rem,88%)] rounded-br-[120px] bg-white/95 shadow-sm sm:h-32 lg:h-36"
        />

        <header className="relative z-20 flex items-center gap-4 px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12 lg:pt-9 xl:px-16">
          <img
            src={logoGam}
            alt="Gobierno Autónomo Municipal de Montero"
            className="h-14 w-auto max-w-[200px] object-contain sm:h-16 lg:h-[4.5rem]"
          />
          <div className="hidden border-l border-[#123d36]/20 pl-4 sm:block">
            <p className="text-lg font-black leading-none tracking-tight text-[#14532d] lg:text-2xl">MONTERO</p>
            <p className="mt-1 text-base font-semibold italic text-[#be1823] lg:text-xl">Construyendo Juntos</p>
          </div>
          <div className="ml-auto rounded-2xl bg-white/85 px-3 py-2 backdrop-blur-sm">
            <img
              src={logoSus}
              alt="Sistema Único de Salud"
              className="h-10 w-auto object-contain sm:h-12 lg:h-16"
            />
          </div>
        </header>

        <div className="relative z-10 flex flex-1 flex-col justify-center px-5 py-5 sm:px-8 lg:px-12 lg:py-8 xl:px-16">
          <h1 className="flex items-center gap-3 text-white drop-shadow-[0_2px_8px_rgba(15,23,42,0.55)] sm:gap-5">
            <span className="text-5xl font-black tracking-tight drop-shadow-sm sm:text-6xl lg:text-7xl xl:text-8xl">CAI</span>
            <span aria-hidden="true" className="h-12 w-px bg-white/70 sm:h-16 lg:h-20" />
            <span className="max-w-xl text-sm font-bold leading-tight tracking-[0.08em] sm:text-xl lg:text-2xl xl:text-3xl">
              COMITÉ DE ANÁLISIS DE INFORMACIÓN
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-sm font-medium leading-snug text-white/95 sm:text-base lg:mt-6 lg:text-lg xl:text-xl">
            Gestión Municipal más eficiente,<br className="hidden sm:block" /> con información confiable
          </p>
        </div>

        <div className="relative z-10 mx-5 mb-5 grid grid-cols-2 gap-6 select-none sm:mx-8 sm:grid-cols-4 lg:mx-12 lg:mb-8 xl:mx-16">
          {[
            { label: 'Análisis de Datos', icon: BarChart3 },
            { label: 'Información Segura', icon: ShieldCheck },
            { label: 'Transparencia', icon: Handshake },
            { label: 'Servicio Municipal', icon: UsersRound },
          ].map(({ label, icon: Icon }, index) => (
            <div
              key={label}
              className={`flex min-h-16 flex-col items-center justify-center gap-2 text-center ${
                index % 2 === 0 ? 'border-r border-white/30' : ''
              } sm:border-r-0 ${index < 3 ? 'sm:border-r sm:border-white/30' : ''}`}
            >
              <Icon className="h-6 w-6 text-white sm:h-7 sm:w-7" aria-hidden="true" />
              <span className="text-sm font-semibold text-white">{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-label={mode === 'login' ? 'Inicio de sesión' : mode === 'admin' ? 'Acceso administrador' : 'Registro de operador'}
        className="relative isolate flex min-w-0 flex-col items-center justify-center overflow-hidden bg-[#f8fafc] px-4 py-8 sm:px-8 lg:min-h-[calc(100vh-72px)] lg:px-6 lg:py-6"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
          <svg
            className="absolute right-0 top-0 h-52 w-52"
            viewBox="0 0 240 240"
            fill="none"
            preserveAspectRatio="xMaxYMin meet"
          >
            <path d="M240 0H106C151 24 198 61 240 110V0Z" fill="#15803D" fillOpacity=".14" />
            <path d="M240 0H148C181 24 213 54 240 86V0Z" fill="#C81E2B" fillOpacity=".18" />
            <path d="M240 22C205 35 179 56 160 83" stroke="#C81E2B" strokeOpacity=".42" strokeWidth="2" />
            <path d="M240 48C212 58 194 74 180 94" stroke="#15803D" strokeOpacity=".45" strokeWidth="2" />
          </svg>
          <svg
            className="absolute bottom-0 left-0 h-20 w-full"
            viewBox="0 0 600 100"
            fill="none"
            preserveAspectRatio="none"
          >
            <path d="M0 28C174 93 404 92 600 24V100H0V28Z" fill="#C81E2B" fillOpacity=".9" />
            <path d="M0 42C174 106 404 105 600 38V100H0V42Z" fill="#FFFFFF" />
            <path d="M0 56C174 118 404 117 600 52V100H0V56Z" fill="#123D36" />
          </svg>
        </div>
        <form
          onSubmit={handleSubmit}
          className={`login-card relative z-10 w-full max-w-[430px] rounded-[20px] border border-white/80 bg-white px-5 py-6 shadow-[0_24px_60px_-30px_rgba(15,23,42,.38)] sm:px-8 ${
            mode === 'login' ? 'space-y-4' : 'space-y-4'
          }`}
        >
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#c81e2b] text-white shadow-[0_10px_24px_-10px_rgba(200,30,43,.75)]">
              {mode === 'admin' ? <ShieldCheck className="h-7 w-7" /> : mode === 'register' ? <UserRound className="h-7 w-7" /> : <LockKeyhole className="h-7 w-7" />}
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-[#17324d] sm:text-2xl">
              {mode === 'login'
                ? 'Iniciar sesión'
                : mode === 'admin'
                  ? 'Acceso administrador'
                  : 'Crear cuenta de operador'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'login'
                ? 'Acceda al sistema CAI'
                : mode === 'admin'
                  ? 'Ingrese con su cuenta institucional'
                  : 'Registre sus datos para ingresar al sistema'}
            </p>
          </div>

          {registrationMessage && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              {registrationMessage}
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {mode === 'register' && (
            <>
              <label className="block text-sm font-semibold text-[#17324d]">
                Nombre completo
                <input className={inputClassName} type="text" autoComplete="name" placeholder="Ingrese su nombre completo" value={nombreCompleto} onChange={(event) => setNombreCompleto(event.target.value)} required />
              </label>
              <label className="block text-sm font-semibold text-[#17324d]">
                Cédula de identidad
                <input className={inputClassName} type="text" autoComplete="off" inputMode="text" placeholder="Ingrese su número de cédula" value={cedula} onChange={(event) => setCedula(event.target.value)} required />
              </label>
              <label className="block text-sm font-semibold text-[#17324d]">
                Teléfono
                <input className={inputClassName} type="tel" autoComplete="tel" inputMode="tel" placeholder="Ingrese un número de contacto" value={telefono} onChange={(event) => setTelefono(event.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-[#17324d]">
                Centro de salud
                <select className={inputClassName} value={establecimientoId} onChange={(event) => setEstablecimientoId(event.target.value)} disabled={isLoadingEstablecimientos || establecimientos.length === 0} required>
                  <option value="">
                    {isLoadingEstablecimientos ? 'Cargando establecimientos…' : establecimientos.length === 0 ? 'No hay establecimientos disponibles' : 'Seleccione su centro de salud'}
                  </option>
                  {establecimientos.map((establecimiento) => (
                    <option key={establecimiento.id} value={establecimiento.id}>{establecimiento.nombre}</option>
                  ))}
                </select>
                {establecimientosError && <span role="alert" className="mt-2 block text-xs text-rose-700">{establecimientosError}</span>}
              </label>
            </>
          )}

          <label className="block text-sm font-semibold text-[#17324d]">
            {mode === 'admin' ? 'Correo de administrador' : 'Usuario'}
            <div className="relative mt-2">
              <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#64748b]" aria-hidden="true" />
              <input
                className="block w-full rounded-xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#c81e2b] focus:ring-2 focus:ring-[#c81e2b]/15"
                type={mode === 'admin' ? 'email' : 'text'}
                autoComplete={mode === 'admin' ? 'email' : 'username'}
                placeholder={mode === 'admin' ? 'Ingrese su correo institucional' : 'Ingrese su usuario'}
                value={usuario}
                onChange={(event) => setUsuario(event.target.value)}
                required
              />
            </div>
          </label>

          <label className="block text-sm font-semibold text-[#17324d]">
            Contraseña
            <div className="relative mt-2">
              <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#64748b]" aria-hidden="true" />
              <input
                className="block w-full rounded-xl border border-slate-200 bg-white py-3 pl-12 pr-12 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#c81e2b] focus:ring-2 focus:ring-[#c81e2b]/15"
                type={isPasswordVisible ? 'text' : 'password'}
                autoComplete={mode !== 'register' ? 'current-password' : 'new-password'}
                placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : 'Ingrese su contraseña'}
                minLength={mode === 'register' ? 8 : undefined}
                value={contrasena}
                onChange={(event) => setContrasena(event.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setIsPasswordVisible((visible) => !visible)}
                className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-[#17324d] focus:outline-none focus:ring-2 focus:ring-[#c81e2b]"
                aria-label={isPasswordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {isPasswordVisible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={isSubmitting || (mode === 'register' && (isLoadingEstablecimientos || establecimientos.length === 0))}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#c81e2b] px-5 py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-12px_rgba(200,30,43,.8)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#ad1724] focus:outline-none focus:ring-2 focus:ring-[#c81e2b] focus:ring-offset-2 disabled:cursor-not-allowed disabled:translate-y-0 disabled:bg-slate-300 disabled:shadow-none"
          >
            {isSubmitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                {mode === 'register' ? 'Registrando…' : 'Ingresando…'}
              </>
            ) : (
              <>
                {mode === 'admin' ? <ShieldCheck className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
                {mode === 'register' ? 'Registrarse' : mode === 'admin' ? 'Ingresar como administrador' : 'Iniciar sesión'}
              </>
            )}
          </button>

          {mode === 'login' ? (
            <div className="space-y-2 text-center text-sm text-slate-600">
              <p>
                ¿No tiene una cuenta?{' '}
                <button type="button" onClick={() => switchMode('register')} className="font-bold text-[#15803d] underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-[#15803d]">Registrarse</button>
              </p>
              <p>
                <button type="button" onClick={onGuestAccess} className="inline-flex items-center gap-2 font-bold text-[#15803d] underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-[#15803d]">
                  <UsersRound className="h-4 w-4" />Ingresar como Invitado
                </button>
              </p>
              <button type="button" onClick={() => switchMode('admin')} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#16856c]/25 bg-[#eff8f5] px-4 py-3 font-bold text-[#116b57] transition hover:border-[#16856c]/50 hover:bg-[#d9eee7] focus:outline-none focus:ring-2 focus:ring-[#16856c]">
                <ShieldCheck className="h-5 w-5" />Acceso administrador
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-slate-600">
              <button type="button" onClick={() => switchMode('login')} className="font-bold text-[#15803d] underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-[#15803d]">
                Volver al inicio de sesión
              </button>
            </p>
          )}

          <p className="border-t border-slate-100 pt-4 text-center text-[11px] font-medium text-slate-600">
            Compromisos de Gestión CAI · Gestión 2026
          </p>
        </form>
      </section>

      <footer className="flex min-h-[72px] items-center justify-between gap-4 bg-[#123d36] px-5 py-3 text-white lg:col-span-2 sm:px-8 lg:px-10">
        <div className="flex items-center gap-3">
          <img src={logoGam} alt="" className="h-10 w-10 rounded-full bg-white object-contain sm:h-11 sm:w-11" />
          <div>
            <p className="text-xs font-bold sm:text-sm">Gobierno Autónomo Municipal de Montero</p>
            <p className="mt-0.5 text-[11px] text-white/75 sm:text-xs">Montero · Santa Cruz · Bolivia</p>
          </div>
        </div>
        <p className="hidden text-right text-sm font-semibold italic text-white/90 md:block">© 2026 Soluciones Informáticas LBC. Todos los derechos reservados. | Contacto: 62108877.</p>
      </footer>
    </main>
  )
}
