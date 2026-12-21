import { useEffect, useState } from 'react'
import {
  Activity,
  BarChart3,
  Baby,
  Building2,
  ClipboardCheck,
  HeartPulse,
  Menu,
  PawPrint,
  ShieldCheck,
  Smile,
  Stethoscope,
  Target,
  Users,
  UsersRound,
  X,
} from 'lucide-react'
import logoGam from '../assets/logo gam.png'
import logoSus from '../assets/logo_SUS.png'
import photoMontero from '../assets/Montero.jpeg'
import photo1 from '../assets/Foto1.jpg'
import photo2 from '../assets/Foto2.jpg'
import photo3 from '../assets/Foto3.jpg'
import photo4 from '../assets/Foto4.jpg'
import { EstablecimientosSection } from './public/EstablecimientosSection'

type PublicLandingProps = {
  onNavigate: (path: '/login' | '/app') => void
}

const photos = [
  { src: photo1, alt: 'Encuentro institucional del Comité de Análisis de Información' },
  { src: photo2, alt: 'Participantes en una actividad del Comité de Análisis de Información' },
  { src: photo3, alt: 'Actividad técnica de análisis de información en salud' },
  { src: photo4, alt: 'Encuentro municipal del Comité de Análisis de Información' },
]

export function PublicLanding({ onNavigate }: PublicLandingProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [selectedPhoto, setSelectedPhoto] = useState<(typeof photos)[number] | null>(null)

  useEffect(() => {
    if (!selectedPhoto) return
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelectedPhoto(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedPhoto])

  function scrollToSection(id: string) {
    setMobileMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-white text-slate-800">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <button type="button" onClick={() => scrollToSection('inicio')} className="flex min-w-0 items-center gap-3 text-left">
            <img src={logoGam} alt="Escudo del Gobierno Autónomo Municipal de Montero" className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14" />
            <span className="min-w-0">
              <span className="block max-w-[260px] text-[11px] font-black leading-tight tracking-[0.08em] text-[#14532d] sm:text-sm">
                GOBIERNO AUTÓNOMO MUNICIPAL DE MONTERO
              </span>
              <span className="mt-1 block border-t border-[#be1823] pt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-600 sm:text-xs">
                Secretaría Municipal de Salud
              </span>
            </span>
          </button>

          <nav aria-label="Navegación principal" className="hidden items-center gap-3 lg:flex xl:gap-5">
            {[
              ['inicio', 'Inicio'],
              ['cai', 'Acerca del CAI'],
              ['actividades', 'Actividades'],
              ['indicadores', 'Indicadores'],
              ['establecimientos', 'Establecimientos'],
              ['documentacion', 'Documentación'],
            ].map(([id, label]) => (
              <button key={id} type="button" onClick={() => scrollToSection(id)} className="text-xs font-semibold text-slate-700 transition hover:text-[#be1823] xl:text-sm">
                {label}
              </button>
            ))}
            <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-[#be1823] px-5 py-3 text-xs font-black tracking-wide text-white shadow-md shadow-red-900/10 transition hover:bg-[#9f151f] focus:outline-none focus:ring-2 focus:ring-[#be1823] focus:ring-offset-2">
              INGRESAR AL SISTEMA
            </button>
          </nav>

          <button type="button" aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)} className="rounded-lg p-2 text-[#14532d] lg:hidden">
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>

        {mobileMenuOpen && (
          <nav aria-label="Navegación móvil" className="border-t border-slate-100 px-4 py-4 lg:hidden">
            <div className="grid gap-2">
              {[
                ['inicio', 'Inicio'],
                ['cai', 'Acerca del CAI'],
                ['actividades', 'Actividades'],
                ['indicadores', 'Indicadores'],
                ['establecimientos', 'Establecimientos'],
                ['documentacion', 'Documentación'],
              ].map(([id, label]) => (
                <button key={id} type="button" onClick={() => scrollToSection(id)} className="rounded-lg px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-green-50">
                  {label}
                </button>
              ))}
              <button type="button" onClick={() => onNavigate('/login')} className="mt-2 rounded-lg bg-[#be1823] px-4 py-3 text-sm font-black text-white">
                INGRESAR AL SISTEMA
              </button>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section id="inicio" className="relative min-h-[620px] scroll-mt-24 overflow-hidden bg-[#123d36]">
          <img src={photoMontero} alt="Vista representativa de la ciudad de Montero" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,61,54,.97)_0%,rgba(18,61,54,.90)_48%,rgba(18,61,54,.42)_72%,rgba(18,61,54,.12)_100%)]" />
          <div className="absolute right-0 top-0 h-64 w-64 rounded-bl-full border-b border-l border-white/10 bg-red-700/15" />
          <div className="relative mx-auto flex min-h-[620px] max-w-7xl items-center px-4 py-16 sm:px-6 lg:px-8">
            <div className="max-w-3xl text-white">
              <p className="mb-5 inline-flex rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] backdrop-blur">
                Secretaría Municipal de Salud
              </p>
              <h1 className="text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                Sistema CAI Municipal de Montero
              </h1>
              <p className="mt-5 text-xl font-bold text-red-100 sm:text-2xl">
                Información para una salud más fuerte, una gestión más eficiente.
              </p>
              <p className="mt-6 max-w-2xl text-base leading-7 text-white/90 sm:text-lg">
                Plataforma institucional de la Secretaría Municipal de Salud del Gobierno Autónomo Municipal de Montero, orientada al análisis, consolidación y seguimiento de la información en salud para fortalecer la planificación y la toma de decisiones.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={() => scrollToSection('cai')} className="rounded-lg bg-white px-6 py-4 text-sm font-black text-[#14532d] shadow-lg transition hover:bg-green-50">
                  CONOCER MÁS SOBRE EL CAI
                </button>
                <button type="button" onClick={() => onNavigate('/login')} className="rounded-lg bg-[#be1823] px-6 py-4 text-sm font-black text-white shadow-lg transition hover:bg-[#9f151f]">
                  INGRESAR AL SISTEMA
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="relative z-10 mx-auto -mt-12 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-4 rounded-2xl bg-white p-4 shadow-[0_18px_55px_-28px_rgba(18,61,54,.55)] sm:grid-cols-2 lg:grid-cols-4 lg:p-6">
            {[
              { icon: BarChart3, title: 'Análisis de Información', text: 'Consolidación y análisis de datos para generar información confiable que contribuya a la toma de decisiones.', red: true },
              { icon: HeartPulse, title: 'Seguimiento en Salud', text: 'Monitoreo y evaluación de indicadores relacionados con la situación de salud del municipio.', red: false },
              { icon: Building2, title: 'Gestión Municipal', text: 'Información organizada para fortalecer la planificación, coordinación y gestión institucional.', red: true },
              { icon: UsersRound, title: 'Compromiso con la Salud', text: 'Trabajo orientado al fortalecimiento de los servicios de salud y al bienestar de la población.', red: false },
            ].map(({ icon: Icon, title, text, red }) => (
              <article key={title} className="rounded-xl border border-slate-100 px-5 py-6">
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${red ? 'bg-red-50 text-[#be1823]' : 'bg-green-50 text-[#14532d]'}`}>
                  <Icon size={24} />
                </div>
                <h2 className="mt-4 text-base font-black text-[#14532d]">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="cai" className="scroll-mt-24 py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_.75fr] lg:px-8">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-[#be1823]">Espacio técnico institucional</p>
              <h2 className="mt-3 text-3xl font-black text-[#14532d] sm:text-4xl">¿Qué es el Comité de Análisis de Información?</h2>
              <p className="mt-6 text-base leading-8 text-slate-600">
                El CAI es un espacio de discusión, análisis de información e intercambio de opiniones sobre problemas relacionados con la situación de salud, sus determinantes y factores de riesgo de una población determinada. Sirve para la toma de acciones y soluciones a corto plazo y está vinculada a la planificación de mediano plazo, con la participación de actores clave del Gobierno Autónomo Municipal, de la Estructura Social en Salud y del Personal de Salud.              </p>
              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  'Análisis y consolidación de información.',
                  'Evaluación de indicadores de salud.',
                  'Identificación de problemas y prioridades.',
                  'Seguimiento a compromisos y planes de acción.',
                  'Fortalecimiento de la toma de decisiones.',
                ].map((item) => (
                  <li key={item} className="flex gap-3 rounded-lg bg-green-50 px-4 py-3 text-sm font-semibold text-slate-700">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#14532d]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative rounded-[2rem] bg-[#edf7f1] p-8 text-center">
              <div className="absolute right-6 top-6 h-16 w-16 rounded-full border border-red-200" />
              <img src={logoSus} alt="Sistema Único de Salud" className="mx-auto h-28 w-auto object-contain" />
              <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-[#14532d]">Análisis · Evaluación · Gestión</p>
            </div>
          </div>
        </section>

        <section id="actividades" className="scroll-mt-24 bg-[#f5f8f6] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-[#be1823]">Trabajo institucional</p>
              <h2 className="mt-3 text-3xl font-black text-[#14532d] sm:text-4xl">Nuestros encuentros CAI</h2>
              <p className="mt-4 text-base leading-7 text-slate-600">Espacios de análisis, evaluación y coordinación para fortalecer la gestión de salud del municipio.</p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {photos.map((photo, index) => (
                <button key={photo.src} type="button" onClick={() => setSelectedPhoto(photo)} className="group overflow-hidden rounded-2xl border border-white bg-white shadow-[0_12px_35px_-24px_rgba(18,61,54,.5)] text-left focus:outline-none focus:ring-2 focus:ring-[#be1823]" aria-label={`Ampliar fotografía ${index + 1}`}>
                  <div className="aspect-[4/3] overflow-hidden">
                    <img src={photo.src} alt={photo.alt} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section id="indicadores" className="scroll-mt-24 py-20">
          <div className="mx-auto grid max-w-7xl items-stretch gap-8 px-4 sm:px-6 lg:grid-cols-[1fr_1fr] lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-[#14532d] p-8 text-white sm:p-12">
              <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full border-[30px] border-white/5" />
              <div className="absolute -bottom-20 -left-10 h-44 w-44 rounded-full bg-[#123d36]/40" />
              <div className="relative flex h-full flex-col">
                <Target className="h-10 w-10 text-red-300" />
                <p className="mt-6 text-xs font-black uppercase tracking-[0.18em] text-red-200">Grupos a analizar</p>
                <h2 className="mt-3 text-3xl font-black sm:text-4xl">Áreas programáticas de evaluación CAI</h2>
                <p className="mt-5 max-w-xl leading-8 text-white/85">
                  Estos grupos organizan el seguimiento de compromisos de gestión y coberturas en los establecimientos de salud de Montero, facilitando el análisis técnico y la toma de decisiones.
                </p>
                <div className="mt-auto flex items-center justify-between gap-4 pt-10">
                  <p className="text-sm font-black text-white/90">Compromisos de Gestión</p>
                  <span className="shrink-0 rounded-full bg-[#be1823] px-4 py-2 text-xs font-black text-white">8 Grupos</span>
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { number: '01', title: 'Menor de 5 años', subtitle: 'Crecimiento, desarrollo y vacunación infantil', icon: Baby },
                { number: '02', title: 'Adolescentes', subtitle: 'Atención integral y prevención en juventud', icon: Users },
                { number: '03', title: 'Salud Materna', subtitle: 'Control prenatal, parto institucional y puerperio', icon: HeartPulse },
                { number: '04', title: 'Priorizados para la Gestión', subtitle: 'Metas estratégicas y trazadores municipales', icon: ClipboardCheck },
                { number: '05', title: 'Epidemiología', subtitle: 'Vigilancia y control de enfermedades transmisibles', icon: Activity },
                { number: '06', title: 'Odontología', subtitle: 'Salud bucal, prevención y productividad', icon: Smile },
                { number: '07', title: 'Enfermedades No Transmisibles', subtitle: 'Detección y seguimiento de condiciones crónicas', icon: Stethoscope },
                { number: '08', title: 'Zoonosis', subtitle: 'Prevención antirrábica y control animal', icon: PawPrint },
              ].map(({ number, title, subtitle, icon: Icon }, index) => (
                <article key={number} className="group flex items-start gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition duration-200 ${
                    index % 2 === 0
                      ? 'bg-red-50 text-[#be1823] group-hover:bg-[#be1823] group-hover:text-white'
                      : 'bg-green-50 text-[#14532d] group-hover:bg-[#14532d] group-hover:text-white'
                  }`}>
                    <Icon size={22} strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black tracking-[0.12em] text-slate-400">{number}</p>
                    <h3 className="mt-1 font-black text-[#14532d]">{title}</h3>
                    <p className="mt-2 text-sm leading-5 text-slate-600">{subtitle}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <EstablecimientosSection />

        <section id="documentacion" className="scroll-mt-24 px-4 pb-20 sm:px-6 lg:px-8">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-[#14532d] px-6 py-12 text-center text-white sm:px-12">
            <div className="absolute -left-16 -top-16 h-48 w-48 rounded-full border-[30px] border-red-600/30" />
            <div className="relative">
              <h2 className="text-3xl font-black sm:text-4xl">Acceso a la plataforma CAI</h2>
              <p className="mx-auto mt-5 max-w-3xl leading-7 text-white/85">
                Acceda a la plataforma institucional para consultar información, registrar datos, realizar seguimiento de indicadores y generar reportes de gestión en salud, de acuerdo con los permisos asignados a cada usuario.
              </p>
              <button type="button" onClick={() => onNavigate('/login')} className="mt-8 rounded-lg bg-[#be1823] px-7 py-4 text-sm font-black text-white shadow-xl transition hover:bg-[#9f151f]">
                INGRESAR AL SISTEMA
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#123d36] text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-4 py-10 text-center sm:px-6 lg:flex-row lg:justify-between lg:text-left lg:px-8">
          <div className="flex flex-col items-center gap-4 sm:flex-row lg:items-start">
            <img src={logoGam} alt="Escudo del Gobierno Autónomo Municipal de Montero" className="h-16 w-16 object-contain" />
            <div>
              <p className="font-black">Gobierno Autónomo Municipal de Montero</p>
              <p className="mt-1 text-sm text-white/75">Secretaría Municipal de Salud</p>
              <p className="mt-1 text-sm text-white/75">Sistema CAI Municipal de Montero</p>
            </div>
          </div>
          <div className="border-t border-white/15 pt-5 text-sm lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <p>Montero - Santa Cruz, Bolivia</p>
            <p className="mt-1 text-white/75">Gestión 2026</p>
            <p className="mt-2 text-white/75">Soluciones informaticas LBC - Cel.:62108877</p>
          </div>
        </div>
      </footer>

      {selectedPhoto && (
        <div role="dialog" aria-modal="true" aria-label="Fotografía ampliada" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4" onClick={() => setSelectedPhoto(null)}>
          <button type="button" aria-label="Cerrar fotografía" onClick={() => setSelectedPhoto(null)} className="absolute right-4 top-4 rounded-full bg-white p-2 text-slate-800">
            <X />
          </button>
          <img src={selectedPhoto.src} alt={selectedPhoto.alt} className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain shadow-2xl" onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </div>
  )
}
