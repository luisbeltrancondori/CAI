import { lazy, Suspense, useEffect, useState } from 'react'
import {
  BarChart3,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Settings,
  TableProperties,
  Users,
  X,
} from 'lucide-react'
import {
  CaiIdentificacionForm,
  type CaiAdminSession,
  type CaiSession,
} from './components/CaiIdentificacionForm'
import { CaiAprobaciones } from './components/CaiAprobaciones'
import { CaiRegistroForm } from './components/CaiRegistroForm'
import {
  OperatorAccessError,
  restoreOperatorSession,
  revokeOperatorSession,
} from './lib/operatorAccess'
import { getSupabaseClient } from './lib/supabaseClient'
import type { Database } from './lib/database.types'
import logoGam from './assets/logo gam.png'
import logoSus from './assets/logo_SUS.png'
import photoMontero from './assets/Montero.jpeg'
import { PublicLanding } from './components/PublicLanding'
import { CaiSoporteModal } from './components/CaiSoporteModal'
import { GestionSelector } from './components/GestionSelector'
import { fetchAvailableGestiones, getDefaultGestion } from './lib/gestiones'

const SESSION_STORAGE_KEY = 'sicofs_operador'
type Grupo = Database['public']['Tables']['cai_grupos']['Row']
type Establecimiento = Pick<Database['public']['Tables']['cai_establecimientos']['Row'], 'id' | 'nombre'>
type ActiveView = 'inicio' | 'registro' | 'reportes' | 'reporteImprimible' | 'evaluacion' | 'matriz' | 'aprobaciones' | 'configuracion'
type AppRole = 'administrador' | 'operador' | 'invitado'
const CaiReportes = lazy(() =>
  import('./components/CaiReportes').then((module) => ({ default: module.CaiReportes })),
)
const CaiReporteImprimible = lazy(() =>
  import('./components/CaiReporteImprimible').then((module) => ({ default: module.CaiReporteImprimible })),
)
const CaiMatrizRevision = lazy(() =>
  import('./components/CaiMatrizRevision').then((module) => ({ default: module.CaiMatrizRevision })),
)
const CaiEvaluacionIndicador = lazy(() =>
  import('./components/CaiEvaluacionIndicador').then((module) => ({ default: module.CaiEvaluacionIndicador })),
)
const ConfiguracionIndicadores = lazy(() =>
  import('./components/ConfiguracionIndicadores').then((module) => ({ default: module.ConfiguracionIndicadores })),
)

type SidebarProps = {
  activeView: ActiveView
  role: AppRole
  gestion: number
  adminEmail: string
  session: CaiSession | null
  onSelectView: (view: ActiveView) => void
  onLogout: () => void
  onOpenHelp: () => void
  isMobile?: boolean
  onCloseMobile?: () => void
  isCollapsed?: boolean
  onToggleCollapsed?: () => void
}

function readStoredAccessToken(): string | null {
  try {
    const storedSession = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!storedSession) return null

    const session: unknown = JSON.parse(storedSession)
    if (
      typeof session === 'object' &&
      session !== null &&
      'accessToken' in session &&
      typeof session.accessToken === 'string' &&
      session.accessToken.length >= 64
    ) {
      return session.accessToken
    }
    localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    localStorage.removeItem(SESSION_STORAGE_KEY)
  }

  return null
}

function Sidebar({
  activeView,
  role,
  gestion,
  adminEmail,
  onSelectView,
  onLogout,
  onOpenHelp,
  session,
  isMobile = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapsed,
}: SidebarProps) {
  const allLinks: { view: ActiveView; label: string; icon: typeof Home }[] = [
    { view: 'inicio', label: 'Inicio', icon: Home },
    { view: 'registro', label: 'Registro de Datos', icon: ClipboardList },
    { view: 'reportes', label: 'Reportes de Cobertura', icon: BarChart3 },
    { view: 'reporteImprimible', label: 'Reporte Imprimible', icon: Printer },
    { view: 'evaluacion', label: 'Evaluación Indicador', icon: ClipboardCheck },
    { view: 'matriz', label: 'Matriz Mensual', icon: TableProperties },
    { view: 'aprobaciones', label: 'Usuarios', icon: Users },
    { view: 'configuracion', label: 'Configuración', icon: Settings },
  ]
  const links = allLinks.filter(({ view }) => {
    if (role === 'administrador') return true
    if (role === 'operador') return view === 'inicio' || view === 'registro' || view === 'reportes' || view === 'evaluacion'
    return view === 'inicio' || view === 'reportes'
  })

  const profileTitle = role === 'administrador'
    ? 'Administrador'
    : role === 'invitado'
      ? 'Acceso de invitado'
      : 'Establecimiento activo'
  const profileName = role === 'administrador'
    ? adminEmail
    : session?.establecimientoNombre ?? ''
  const profileDescription = role === 'administrador'
    ? 'Acceso administrativo completo'
    : role === 'invitado'
      ? 'Modo de solo lectura'
      : `Operador · ${session?.responsable ?? ''}`

  return (
    <aside
      className={`flex flex-col border-r border-slate-200 bg-white text-slate-700 shadow-sm transition-all duration-300 ${
        isMobile
          ? 'relative z-auto h-full w-full'
          : `fixed inset-y-0 left-0 z-30 ${isCollapsed ? 'w-16' : 'w-64'}`
      }`}
    >
      {!isMobile && (
        <div
          className={`flex items-center border-b border-slate-200 py-4 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!isCollapsed && (
            <div className="flex min-w-0 items-center gap-2">
              <img src={logoGam} alt="" className="h-9 w-9 shrink-0 object-contain" />
              <span className="truncate text-sm font-bold text-slate-800">
                {role === 'administrador' ? 'Administración CAI' : `CAI ${gestion}`}
              </span>
            </div>
          )}
          {onToggleCollapsed && (
            <button
              type="button"
              aria-label={isCollapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
              aria-expanded={!isCollapsed}
              onClick={onToggleCollapsed}
              className="rounded-lg px-2 py-1 text-lg text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
            >
              {isCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
          )}
        </div>
      )}
      {isMobile && (
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <img src={logoGam} alt="" className="h-9 w-9 object-contain" />
            <span className="text-sm font-bold text-slate-800">
              {role === 'administrador' ? 'Administración CAI' : `CAI ${gestion}`}
            </span>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              aria-label="Cerrar menú de navegación"
              onClick={onCloseMobile}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
            >
              <X size={20} />
            </button>
          )}
        </div>
      )}

      <div className={`border-b border-slate-200 py-5 ${isCollapsed ? 'px-2 text-center' : 'px-5'}`}>
        {!isCollapsed ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b91c1c]">
              {profileTitle}
            </p>
            <p className="mt-2 break-words text-sm font-bold leading-5 text-slate-800">{profileName}</p>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              {profileDescription}
              {role === 'operador' && session?.telefono && (
                <span className="block">Contacto · {session.telefono}</span>
              )}
            </p>
            <button
              type="button"
              onClick={onLogout}
              className="mt-4 flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-[#b91c1c]/30 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
            >
              <LogOut size={15} />
              {role === 'invitado' ? 'Salir del modo invitado' : 'Cerrar sesión'}
            </button>
          </>
        ) : (
          <span title={profileName} className="text-sm font-bold">
            {profileName.slice(0, 1)}
          </span>
        )}
      </div>

      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-5">
        <div className="mb-5 space-y-1">
          {links.map(({ view, label, icon: Icon }) => (
            <button
              key={view}
              type="button"
              aria-current={activeView === view ? 'page' : undefined}
              onClick={() => {
                onSelectView(view)
                onCloseMobile?.()
              }}
              title={isCollapsed ? label : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition focus:outline-none focus:ring-2 focus:ring-[#b91c1c] ${
                activeView === view
                  ? 'bg-[#b91c1c] font-semibold text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon size={19} aria-hidden="true" />
              {!isCollapsed && <span>{label}</span>}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onOpenHelp()
              onCloseMobile?.()
            }}
            title={isCollapsed ? 'Centro de ayuda' : undefined}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-slate-600 transition hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
          >
            <CircleHelp size={19} aria-hidden="true" />
            {!isCollapsed && <span>Centro de ayuda</span>}
          </button>
        </div>
      </nav>

      {!isCollapsed && (
        <div className="border-t border-slate-200 px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-800">SICOFS · CAI {gestion}</p>
          <p className="mt-1 text-xs text-slate-500">Secretaría Municipal de Salud</p>
        </div>
      )}
      {isCollapsed && (
        <div className="border-t border-slate-200 px-2 py-3">
          <button
            type="button"
            aria-label={role === 'invitado' ? 'Salir del modo invitado' : 'Cerrar sesión'}
            title={role === 'invitado' ? 'Salir del modo invitado' : 'Cerrar sesión'}
            onClick={onLogout}
            className="w-full rounded-lg px-2 py-2 text-sm text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
          >
            <LogOut size={18} className="mx-auto" />
          </button>
        </div>
      )}
    </aside>
  )
}

function InstitutionalBanner({
  role,
  adminEmail,
  session,
  gestion,
}: {
  role: AppRole
  adminEmail: string
  session: CaiSession | null
  gestion: number
}) {
  const profileName = role === 'administrador'
    ? adminEmail
    : role === 'invitado'
      ? 'Invitado · Solo lectura'
      : session?.responsable ?? ''
  const profileContext = role === 'administrador'
    ? 'Acceso administrativo'
    : session?.establecimientoNombre ?? ''

  return (
    <header
      aria-label="Identidad institucional"
      className="mb-6 grid gap-4 rounded-2xl border border-slate-200 border-t-4 border-t-[#b91c1c] bg-white px-4 py-4 shadow-sm sm:px-6 md:grid-cols-[auto_1fr_auto] md:items-center"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-50 p-1.5">
        <img
          src={logoGam}
          alt="Logotipo del Gobierno Autónomo Municipal de Montero"
          className="h-full w-full object-contain"
        />
      </div>
      <div className="min-w-0 text-left md:text-center">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-800 sm:text-sm">
          Gobierno Autónomo Municipal de Montero
        </p>
        <p className="mt-1 text-sm text-slate-600">Secretaría Municipal de Salud · Gestión {gestion}</p>
        <p className="mt-0.5 text-sm font-semibold text-[#b91c1c]">
          Comité de Análisis de Información (CAI)
        </p>
      </div>
      <div className="flex min-w-0 items-center gap-3 md:justify-end">
        <div className="flex shrink-0 items-center rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200">
          <img
            src={logoSus}
            alt="Insignia del Sistema Único de Salud"
            className="h-9 w-auto object-contain sm:h-10"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800">{profileName}</p>
          <p className="truncate text-xs text-slate-500">{profileContext}</p>
        </div>
      </div>
    </header>
  )
}

export function App() {
  const [session, setSession] = useState<CaiSession | null>(null)
  const [operatorAccessToken, setOperatorAccessToken] = useState('')
  const [isGuestSession, setIsGuestSession] = useState(false)
  const [adminEmail, setAdminEmail] = useState('')
  const [pathname, setPathname] = useState(() => {
    const currentPath = window.location.pathname.replace(/\/+$/, '')
    return currentPath || '/'
  })
  const [isCheckingAccess, setIsCheckingAccess] = useState(true)
  const [adminAuthError, setAdminAuthError] = useState('')
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [establecimientos, setEstablecimientos] = useState<Establecimiento[]>([])
  const [adminEstablecimientoId, setAdminEstablecimientoId] = useState('')
  const [availableGestions, setAvailableGestions] = useState(() => [getDefaultGestion()])
  const [selectedGestion, setSelectedGestion] = useState(() => getDefaultGestion())
  const [gestionesError, setGestionesError] = useState('')
  const [grupoActivoId, setGrupoActivoId] = useState('')
  const [activeView, setActiveView] = useState<ActiveView>('inicio')
  const [isLoadingGrupos, setIsLoadingGrupos] = useState(true)
  const [gruposError, setGruposError] = useState('')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)

  useEffect(() => {
    function handlePopState() {
      const nextPath = window.location.pathname.replace(/\/+$/, '') || '/'
      setPathname(nextPath)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (activeView === 'reportes') window.scrollTo({ top: 0, behavior: 'auto' })
  }, [activeView])

  function navigate(path: '/login' | '/app' | '/') {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path)
    }
    setPathname(path)
  }

  useEffect(() => {
    function handleExpiredOperatorSession() {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      setOperatorAccessToken('')
      setSession(null)
      setIsGuestSession(false)
      setActiveView('inicio')
      setAdminAuthError('La sesión del operador expiró o dejó de estar activa. Inicie sesión nuevamente.')
    }

    window.addEventListener('cai-operator-session-expired', handleExpiredOperatorSession)
    return () => window.removeEventListener('cai-operator-session-expired', handleExpiredOperatorSession)
  }, [])

  useEffect(() => {
    let active = true

    async function restoreAccess() {
      const storedOperatorToken = readStoredAccessToken()
      try {
        const supabase = getSupabaseClient()
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) throw sessionError
        if (sessionData.session) {
          const { data: isAuthorized, error: authorizationError } = await supabase.rpc(
            'cai_admin_es_autorizado',
          )
          if (authorizationError) throw authorizationError
          if (isAuthorized) {
            if (active) {
              localStorage.removeItem(SESSION_STORAGE_KEY)
              setAdminEmail(sessionData.session.user.email ?? 'Administrador')
              if (window.location.pathname === '/login') navigate('/app')
            }
            return
          }

          const { error: signOutError } = await supabase.auth.signOut()
          if (signOutError) throw signOutError
        }

        if (!storedOperatorToken) return
        const restoredSession = await restoreOperatorSession(storedOperatorToken)
        if (active) {
          setOperatorAccessToken(storedOperatorToken)
          setSession({ ...restoredSession, accessToken: storedOperatorToken })
          if (window.location.pathname === '/login') navigate('/app')
        }
      } catch (error) {
        if (active) {
          if (error instanceof OperatorAccessError && (error.status === 401 || error.status === 403)) {
            localStorage.removeItem(SESSION_STORAGE_KEY)
          }
          setAdminAuthError(
            `No se pudo validar la sesión: ${
              error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
            }`,
          )
        }
      } finally {
        if (active) setIsCheckingAccess(false)
      }
    }

    void restoreAccess()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    async function loadGestiones() {
      setGestionesError('')
      try {
        const gestiones = await fetchAvailableGestiones()
        if (active) {
          setAvailableGestions(gestiones)
          setSelectedGestion((currentGestion) =>
            gestiones.includes(currentGestion) ? currentGestion : getDefaultGestion(gestiones),
          )
        }
      } catch (error) {
        if (active) {
          setGestionesError(
            `No se pudieron cargar las gestiones disponibles: ${
              error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
            }`,
          )
        }
      }
    }

    void loadGestiones()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    async function loadGrupos() {
      setIsLoadingGrupos(true)
      setGruposError('')
      try {
        const supabase = getSupabaseClient()
        const [groupsResult, establishmentsResult] = await Promise.all([
          supabase.from('cai_grupos').select('id, nombre, orden').order('orden'),
          supabase
            .from('cai_establecimientos')
            .select('id, nombre')
            .eq('mostrar_en_cai', true)
            .order('nombre'),
        ])
        if (groupsResult.error) throw groupsResult.error
        if (establishmentsResult.error) throw establishmentsResult.error
        if (active) {
          const loadedGroups = groupsResult.data ?? []
          setGrupos(loadedGroups)
          setEstablecimientos(establishmentsResult.data ?? [])
          setAdminEstablecimientoId((currentId) =>
            establishmentsResult.data?.some((item) => item.id === currentId)
              ? currentId
              : (establishmentsResult.data?.[0]?.id ?? ''),
          )
          setGrupoActivoId((currentId) =>
            loadedGroups.some((grupo) => grupo.id === currentId)
              ? currentId
              : (loadedGroups[0]?.id ?? ''),
          )
        }
      } catch (error) {
        if (active) {
          setGruposError(
            `No se pudieron cargar los grupos: ${
              error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
            }`,
          )
        }
      } finally {
        if (active) setIsLoadingGrupos(false)
      }
    }

    void loadGrupos()
    return () => {
      active = false
    }
  }, [])

  function handleIdentified(nextSession: CaiSession) {
    if (!nextSession.accessToken) {
      setAdminAuthError('El servidor no entregó una sesión válida para el operador.')
      return
    }
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession))
    setOperatorAccessToken(nextSession.accessToken)
    setIsGuestSession(false)
    setAdminEmail('')
    setActiveView('inicio')
    setAdminAuthError('')
    setSession(nextSession)
    navigate('/app')
  }

  async function handleGuestAccess() {
    try {
      const auth = getSupabaseClient().auth
      const { data, error: sessionError } = await auth.getSession()
      if (sessionError) throw sessionError
      if (data.session) {
        const { error: signOutError } = await auth.signOut()
        if (signOutError) throw signOutError
      }
    } catch (error) {
      setAdminAuthError(
        `No se pudo limpiar la sesión anterior antes de ingresar como invitado: ${
          error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
        }`,
      )
      return
    }

    localStorage.removeItem(SESSION_STORAGE_KEY)
    setOperatorAccessToken('')
    setAdminEmail('')
    setIsGuestSession(true)
    setSession({
      operadorId: 'guest',
      usuario: 'invitado',
      responsable: 'Invitado · Solo lectura',
      telefono: '',
      establecimientoId: '',
      establecimientoNombre: 'Todos los establecimientos',
    })
    setActiveView('reportes')
    navigate('/app')
  }

  function handleAdminIdentified(adminSession: CaiAdminSession) {
    localStorage.removeItem(SESSION_STORAGE_KEY)
    setOperatorAccessToken('')
    setIsGuestSession(false)
    setSession(null)
    setAdminAuthError('')
    setActiveView('inicio')
    setAdminEmail(adminSession.email)
    navigate('/app')
  }

  async function handleLogout() {
    try {
      if (adminEmail) {
        const { error } = await getSupabaseClient().auth.signOut()
        if (error) throw error
      }
    } catch (error) {
      setAdminAuthError(
        `No se pudo cerrar la sesión: ${
          error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
        }`,
      )
      return
    }

    if (operatorAccessToken) {
      try {
        await revokeOperatorSession(operatorAccessToken)
      } catch (error) {
        setAdminAuthError(
          `La sesión se cerró en este dispositivo, pero no se pudo invalidar en el servidor: ${
            error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
          }`,
        )
      }
    }

    localStorage.removeItem(SESSION_STORAGE_KEY)
    setAdminEmail('')
    setOperatorAccessToken('')
    setIsGuestSession(false)
    setSession(null)
    setIsMobileMenuOpen(false)
    setActiveView('inicio')
    navigate('/login')
  }

  function handleGroupSelect(groupId: string) {
    setGrupoActivoId(groupId)
  }

  function handleSelectView(view: ActiveView) {
    const role: AppRole = adminEmail ? 'administrador' : isGuestSession ? 'invitado' : 'operador'
    if (role !== 'administrador' && (
      view === 'matriz' || view === 'aprobaciones' || view === 'configuracion' || view === 'reporteImprimible'
    )) return
    if (role === 'invitado' && view === 'registro') return
    setActiveView(view)
    setIsMobileMenuOpen(false)
  }

  if (isCheckingAccess) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4">
        <p className="text-sm text-slate-600">Validando acceso…</p>
      </main>
    )
  }

  if (pathname === '/') {
    return <PublicLanding onNavigate={navigate} />
  }

  if (!adminEmail && !session) {
    return (
      <>
        {adminAuthError && (
          <div
            role="alert"
            className="fixed inset-x-4 top-4 z-10 mx-auto max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {adminAuthError}
          </div>
        )}
        <CaiIdentificacionForm
          onIdentified={handleIdentified}
          onAdminIdentified={handleAdminIdentified}
          onGuestAccess={handleGuestAccess}
        />
      </>
    )
  }

  const navigationProps: SidebarProps = {
    activeView,
    role: adminEmail ? 'administrador' : isGuestSession ? 'invitado' : 'operador',
    gestion: selectedGestion,
    adminEmail,
    onSelectView: handleSelectView,
    onLogout: handleLogout,
    onOpenHelp: () => setIsHelpOpen(true),
    session,
  }
  const role = navigationProps.role
  const isConfigurationView = activeView === 'configuracion'
  const isPrintableView = activeView === 'reporteImprimible'
  const viewTitles: Record<ActiveView, string> = {
    inicio: `SISTEMA SICOFS · Gestión ${selectedGestion}`,
    registro: `Compromisos de Gestión CAI ${selectedGestion}`,
    reportes: 'Reportes de Cobertura',
    reporteImprimible: 'Reporte Imprimible',
    evaluacion: 'Evaluación Indicador',
    matriz: 'Matriz Mensual',
    aprobaciones: 'Usuarios',
    configuracion: 'Configuración de indicadores',
  }
  const viewDescriptions: Record<ActiveView, string> = {
    inicio: 'Comité de Análisis de Información · Gobierno Autónomo Municipal de Montero',
    registro: 'Registre la configuración anual y el avance mensual de los indicadores autorizados.',
    reportes: 'Analice la cobertura y el avance de los indicadores por establecimiento.',
    reporteImprimible: 'Genere reportes imprimibles independientes para los indicadores activos.',
    evaluacion: 'Consulte y exporte la evaluación acumulada de los indicadores hasta el corte seleccionado.',
    matriz: 'Revise la información mensual consolidada de los establecimientos.',
    aprobaciones: 'Gestione solicitudes, operadores y administradores.',
    configuracion: 'Active o desactive los indicadores que se mostrarán en los reportes de cobertura.',
  }
  const activeEstablishment = adminEmail
    ? establecimientos.find((establishment) => establishment.id === adminEstablecimientoId)
    : session
      ? { id: session.establecimientoId, nombre: session.establecimientoNombre }
      : undefined

  return (
    <div className={`min-h-screen bg-[#f8fafc] ${isConfigurationView || isPrintableView ? 'print:min-h-0 print:bg-white' : ''} ${isPrintableView ? 'printable-view' : ''}`}>
      <div className={`hidden md:block ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}>
        <Sidebar
          {...navigationProps}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapsed={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
        />
      </div>

      <div className={`transition-all duration-300 ${isSidebarCollapsed ? 'md:pl-16' : 'md:pl-64'} ${isConfigurationView || isPrintableView ? 'print:pl-0 print:transition-none' : ''}`}>
        <header className={`sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 md:hidden ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                {role === 'administrador' ? 'Administración CAI' : 'Compromisos de Gestión CAI'}
              </p>
              <p className="truncate text-xs text-slate-500">
                {role === 'administrador' ? adminEmail : session?.establecimientoNombre}
              </p>
            </div>
            <button
              type="button"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation-menu"
              onClick={() => setIsMobileMenuOpen((open) => !open)}
              className="shrink-0 rounded-lg bg-[#b91c1c] px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#b91c1c] focus:ring-offset-2"
            >
              {isMobileMenuOpen ? (
                <span className="inline-flex items-center gap-2"><X size={16} /> Cerrar</span>
              ) : (
                <span className="inline-flex items-center gap-2"><Menu size={16} /> Menú</span>
              )}
            </button>
          </div>
        </header>

        {isMobileMenuOpen && (
          <div className={`fixed inset-0 z-40 bg-slate-950/40 md:hidden ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}>
            <aside
              id="mobile-navigation-menu"
              className="flex h-full w-[min(20rem,88vw)] flex-col bg-white shadow-2xl"
            >
              <Sidebar {...navigationProps} isMobile onCloseMobile={() => setIsMobileMenuOpen(false)} />
            </aside>
            <button
              type="button"
              aria-label="Cerrar menú"
              className="absolute inset-0 -z-10 cursor-default"
              onClick={() => setIsMobileMenuOpen(false)}
            />
          </div>
        )}

        <main className={`w-full max-w-none px-4 py-6 sm:px-6 sm:py-8 lg:px-8 xl:px-10 ${isConfigurationView || isPrintableView ? 'print:w-full print:max-w-none print:px-0 print:py-0' : ''}`}>
          <div className={isConfigurationView || isPrintableView ? 'print:hidden' : ''}>
            <InstitutionalBanner role={role} adminEmail={adminEmail} session={session} gestion={selectedGestion} />
          </div>
          <header className={`mb-6 ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-cai-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-cai-700">
                Sistema SICOFS
              </span>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
                Gestión {selectedGestion}
              </span>
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {viewTitles[activeView]}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              {viewDescriptions[activeView]}
            </p>
          </header>

          {gruposError && (
            <div
              role="alert"
              className={`mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}
            >
              {gruposError}
            </div>
          )}
          {gestionesError && (
            <div
              role="alert"
              className={`mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}
            >
              {gestionesError}
            </div>
          )}

          {activeView === 'inicio' ? (
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div
                className="relative isolate flex min-h-[220px] flex-col justify-center overflow-hidden bg-cover bg-center px-6 py-7 text-white sm:px-9 sm:py-9"
                style={{ backgroundImage: `url(${photoMontero})` }}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[linear-gradient(105deg,rgba(185,28,28,0.96)_0%,rgba(185,28,28,0.9)_48%,rgba(30,41,59,0.56)_100%)]"
                />
                <div aria-hidden="true" className="absolute -right-10 -top-20 h-56 w-56 rounded-full border-[24px] border-white/10" />
                <div className="relative z-10 max-w-2xl">
                  <span className="inline-flex rounded-full border border-white/40 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
                    Gestión {selectedGestion}
                  </span>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-white/85 sm:text-sm">
                    Gobierno Autónomo Municipal de Montero
                  </p>
                  <h2 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">CAI {selectedGestion}</h2>
                  <p className="mt-1 text-sm font-bold uppercase tracking-wide sm:text-base">
                    Comité de Análisis de Información
                  </p>
                  <p className="mt-3 max-w-xl text-sm text-white/90 sm:text-base">
                    Gestión Municipal más eficiente, con información confiable.
                  </p>
                </div>
              </div>
              <div className="border-b border-slate-100 px-5 py-4 sm:px-7">
                <p className="text-sm leading-6 text-slate-600">
                  {role === 'administrador'
                    ? 'Acceso administrativo a los módulos de gestión, revisión y consulta del sistema CAI.'
                    : role === 'invitado'
                      ? 'Bienvenido al modo de consulta del sistema CAI.'
                      : (
                        <>
                          Bienvenido al sistema de seguimiento de compromisos e indicadores de salud para{' '}
                          <span className="font-semibold text-slate-800">{session?.establecimientoNombre}</span>.
                        </>
                      )}
                </p>
              </div>
              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
                {role !== 'invitado' && (
                  <button
                    type="button"
                    onClick={() => handleSelectView('registro')}
                    className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-cai-600 focus:ring-offset-2"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-cai-700">
                      <ClipboardList size={22} aria-hidden="true" />
                    </span>
                    <span className="mt-4 block font-semibold text-slate-900">Registro de datos</span>
                    <span className="mt-1 block text-sm text-slate-600">
                      Configuración anual y avance mensual de los indicadores.
                    </span>
                    <span className="mt-4 block text-sm font-semibold text-cai-700 group-hover:text-cai-900">
                      Abrir registro <span aria-hidden="true">→</span>
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSelectView('reportes')}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-cai-600 focus:ring-offset-2"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <BarChart3 size={22} aria-hidden="true" />
                  </span>
                  <span className="mt-3 block font-semibold text-slate-900">Reportes de cobertura</span>
                  <span className="mt-1 block text-sm text-slate-600">
                    Seguimiento y evaluación de los indicadores de salud.
                  </span>
                  <span className="mt-4 block text-sm font-semibold text-cai-700 group-hover:text-cai-900">
                    Abrir reportes <span aria-hidden="true">→</span>
                  </span>
                </button>
              </div>
            </section>
          ) : activeView === 'reportes' ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                  Cargando el dashboard de reportes…
                </div>
              }
            >
              <CaiReportes
                gestion={selectedGestion}
                availableGestions={availableGestions}
                onGestionChange={setSelectedGestion}
                operatorAccessToken={role === 'operador' ? operatorAccessToken : undefined}
                lockedEstablishmentId={role === 'operador' ? session?.establecimientoId : undefined}
              />
            </Suspense>
          ) : activeView === 'reporteImprimible' && role === 'administrador' ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm print:hidden">
                  Cargando el reporte imprimible…
                </div>
              }
            >
              <CaiReporteImprimible
                gestion={selectedGestion}
                availableGestions={availableGestions}
                onGestionChange={setSelectedGestion}
              />
            </Suspense>
          ) : activeView === 'evaluacion' && role !== 'invitado' ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                  Cargando la evaluación de indicadores…
                </div>
              }
            >
              <CaiEvaluacionIndicador
                gestion={selectedGestion}
                availableGestions={availableGestions}
                onGestionChange={setSelectedGestion}
                role={role === 'administrador' ? 'administrador' : 'operador'}
                operatorAccessToken={role === 'operador' ? operatorAccessToken : undefined}
                lockedEstablishmentId={role === 'operador' ? session?.establecimientoId : undefined}
                establecimientosIniciales={establecimientos}
                gruposIniciales={grupos}
              />
            </Suspense>
          ) : activeView === 'matriz' && role === 'administrador' ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                  Cargando matriz mensual…
                </div>
              }
            >
              <CaiMatrizRevision
                gestion={selectedGestion}
                availableGestions={availableGestions}
                onGestionChange={setSelectedGestion}
                adminEmail={adminEmail}
              />
            </Suspense>
          ) : activeView === 'aprobaciones' && role === 'administrador' ? (
            <CaiAprobaciones
              adminEmail={adminEmail}
              error={adminAuthError}
              onSignOut={() => void handleLogout()}
            />
          ) : activeView === 'configuracion' && role === 'administrador' ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                  Cargando la configuración de indicadores…
                </div>
              }
            >
              <ConfiguracionIndicadores gestion={selectedGestion} />
            </Suspense>
          ) : activeView === 'registro' && role !== 'invitado' ? (
            <div className="mx-auto w-full max-w-5xl">
              <div className="mb-4 max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <GestionSelector
                  gestion={selectedGestion}
                  gestiones={availableGestions}
                  onChange={setSelectedGestion}
                />
              </div>
              {role === 'administrador' && (
                <label className="mb-4 block text-sm font-semibold text-slate-700">
                  Establecimiento para registrar
                  <select
                    className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm focus:border-cai-600 focus:outline-none focus:ring-2 focus:ring-cai-600 sm:max-w-md"
                    value={adminEstablecimientoId}
                    onChange={(event) => setAdminEstablecimientoId(event.target.value)}
                    disabled={establecimientos.length === 0}
                  >
                    {establecimientos.map((establishment) => (
                      <option key={establishment.id} value={establishment.id}>
                        {establishment.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                <div className="p-5 sm:p-7">
                  {grupoActivoId && activeEstablishment ? (
                    <CaiRegistroForm
                      key={`${activeEstablishment.id}-${grupoActivoId}-${selectedGestion}`}
                      establecimientoId={activeEstablishment.id}
                      establecimientoNombre={activeEstablishment.nombre}
                      operatorAccessToken={role === 'operador' ? operatorAccessToken : undefined}
                      actorTipo={role === 'operador' ? 'operador' : 'admin'}
                      actorId={role === 'operador' ? session?.operadorId : undefined}
                      actorNombre={role === 'administrador' ? adminEmail : session?.responsable ?? ''}
                      grupoId={grupoActivoId}
                      grupos={grupos}
                      onGrupoChange={handleGroupSelect}
                      gestion={selectedGestion}
                    />
                  ) : (
                    <p className="text-sm text-slate-500">
                      {isLoadingGrupos || (role === 'administrador' && establecimientos.length === 0)
                        ? 'Cargando los catálogos de registro…'
                        : 'No hay establecimientos o grupos disponibles para mostrar.'}
                    </p>
                  )}
                </div>
              </section>
            </div>
          ) : (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              No tiene permisos para acceder a este módulo.
            </div>
          )}

          {activeView !== 'aprobaciones' && (
          <footer className={`mt-8 border-t border-slate-200 py-6 text-center ${isConfigurationView || isPrintableView ? 'print:hidden' : ''}`}>
            <p className="text-sm font-semibold text-slate-700">Gobierno Autónomo Municipal de Montero</p>
            <p className="mt-1 text-xs text-slate-500">
              Montero · Santa Cruz · Bolivia · Secretaría Municipal de Salud
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              © 2026 Soluciones Informáticas LBC. Todos los derechos reservados. · Contacto: 62108877
            </p>
          </footer>
          )}
        </main>
      </div>
      <div className={isPrintableView ? 'print:hidden' : ''}>
        <CaiSoporteModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          gestion={selectedGestion}
        />
      </div>
    </div>
  )
}
