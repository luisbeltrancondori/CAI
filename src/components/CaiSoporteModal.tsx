import { useEffect, useState } from 'react'
import {
  Database,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import logoGam from '../assets/logo gam.png'
import { getSupabaseClient } from '../lib/supabaseClient'

type CaiSoporteModalProps = {
  isOpen: boolean
  onClose: () => void
  gestion: number
}

export function CaiSoporteModal({ isOpen, onClose, gestion }: CaiSoporteModalProps) {
  const [connectionStatus, setConnectionStatus] = useState<'Verificando' | 'Conectado a Supabase' | 'Sin conexión a Supabase'>('Verificando')

  useEffect(() => {
    if (!isOpen) return

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleEscape)
    setConnectionStatus('Verificando')

    void getSupabaseClient()
      .auth.getSession()
      .then(({ error }) => {
        setConnectionStatus(error ? 'Sin conexión a Supabase' : 'Conectado a Supabase')
      })
      .catch(() => setConnectionStatus('Sin conexión a Supabase'))

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cai-soporte-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="relative max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white font-sans shadow-2xl">
        <header className="relative overflow-hidden rounded-t-3xl border-b border-slate-200 bg-red-50/60 px-5 py-5 text-slate-900 sm:px-7">
          <div className="relative flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-red-50 p-2">
                <img src={logoGam} alt="Gobierno Autónomo Municipal de Montero" className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-red-700">
                  SOPORTE Y ASISTENCIA
                </p>
                <h2 id="cai-soporte-title" className="mt-1 font-sans text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  SOLUCIONES INFORMÁTICAS LBC
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar soporte y asistencia"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="space-y-5 p-5 sm:p-7">
          <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-sans text-base font-bold text-slate-900">
                  CAI {gestion} · Compromisos de Gestión
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Sistema de registro anual y mensual, seguimiento de indicadores,
                  reportes de cobertura y evaluación de gestión para los establecimientos
                  de salud de Montero.
                </p>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-700">
              Contacto y soporte
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <a
                href="https://wa.me/59162108877"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                  <MessageCircle size={19} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">WhatsApp</span>
                  <span className="mt-1 block text-sm font-bold text-slate-800">+591 62108877</span>
                </span>
              </a>

              <a
                href="tel:+59162108877"
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#b91c1c]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700">
                  <Phone size={18} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Teléfono</span>
                  <span className="mt-1 block text-sm font-bold text-slate-800">+591 62108877</span>
                </span>
              </a>

              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4 sm:col-span-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700">
                  <UserRound size={19} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Desarrollador / Responsable
                  </span>
                  <span className="mt-1 block text-sm font-bold text-slate-800">
                    Ing. Luis Beltrán Condori Cano
                  </span>
                </span>
              </div>
            </div>
          </section>

          <footer className="-mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:-mx-7 sm:-mb-7 sm:px-7">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Database size={15} aria-hidden="true" />
              Gestión {gestion}
            </div>
            <div
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${
                connectionStatus === 'Conectado a Supabase'
                  ? 'bg-emerald-50 text-slate-700'
                  : connectionStatus === 'Verificando'
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-red-50 text-red-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionStatus === 'Conectado a Supabase'
                    ? 'bg-emerald-500'
                    : connectionStatus === 'Verificando'
                      ? 'bg-slate-400'
                      : 'bg-[#D92F48]'
                }`}
              />
              {connectionStatus}
            </div>
          </footer>
        </div>
      </section>
    </div>
  )
}
