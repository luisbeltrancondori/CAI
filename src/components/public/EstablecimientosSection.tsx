import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Building2, Clock3, ExternalLink, MapPin, Phone, X } from 'lucide-react'
import cheGuevaraPhoto from '../../assets/CGuevara.jpg'
import divinoNinoPhoto from '../../assets/DivinoNino.jpg'
import alfonsoGumucioPhoto from '../../assets/HAlfonso.jpg'
import hugoCassalPhoto from '../../assets/HCassal.jpg'
import juanaAzurduyPhoto from '../../assets/JAzurduy.jpg'
import naicoPhoto from '../../assets/Naico.jpg'
import naranjalDonBoscoPhoto from '../../assets/NBosco.JPG'
import rehabilitacionPhoto from '../../assets/Rehabilitacion.jpeg'
import reneBalderasPhoto from '../../assets/HBalderas.jpg'
import sagradaFamiliaPhoto from '../../assets/SFamilia.jpg'
import sanMartinPhoto from '../../assets/SMPorrez.jpg'
import villaCopacabanaPhoto from '../../assets/VCopacabana.JPG'
import { getSupabaseClient } from '../../lib/supabaseClient'
import type { Database } from '../../lib/database.types'

type EstablecimientoRow = Database['public']['Tables']['cai_establecimientos']['Row']
type EstablecimientoPublico = Pick<EstablecimientoRow, 'id' | 'nombre'> &
  Partial<
    Pick<
      EstablecimientoRow,
      | 'nivel'
      | 'direccion'
      | 'telefono'
      | 'lat'
      | 'lng'
      | 'google_maps_url'
      | 'imagen_url'
      | 'horario'
      | 'servicios'
    >
  >

const publicMapsUrl = 'https://maps.app.goo.gl/zAijo4TEVpFEzvrx6'

const localPhotos: Record<string, string> = {
  'CHE GUEVARA': cheGuevaraPhoto,
  'DIVINO NINO': divinoNinoPhoto,
  'ALFONSO GUMUCIO': alfonsoGumucioPhoto,
  'HUGO CASSAL': hugoCassalPhoto,
  'JUANA AZURDUY': juanaAzurduyPhoto,
  NAICO: naicoPhoto,
  'NARANJAL DON BOSCO': naranjalDonBoscoPhoto,
  'CENTRO DE REHABILITACION Y HABILITACION BIOPSICOSOCIAL': rehabilitacionPhoto,
  BIOPSICOSOCIAL: rehabilitacionPhoto,
  REHABILITACION: rehabilitacionPhoto,
  'RENE BALDERAS': reneBalderasPhoto,
  'HOSPITAL RENE BALDERAS': reneBalderasPhoto,
  'SAGRADA FAMILIA': sagradaFamiliaPhoto,
  'SAN MARTIN DE PORREZ': sanMartinPhoto,
  'VILLA COPACABANA': villaCopacabanaPhoto,
}

function normalizeEstablecimientoName(nombre: string): string {
  return nombre
    .replace(/Ñ/g, 'N')
    .replace(/ñ/g, 'N')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(
      /^\s*(?:C\.?\s*S\.?|HOSPITAL|CENTRO\s+DE\s+SALUD|CENTRO\s+DE\s+REHABILITACION\s+Y\s+HABILITACION\s+BIOPSICOSOCIAL)\s*/,
      '',
    )
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

function getLocalPhoto(nombre: string): string | undefined {
  const normalizedName = normalizeEstablecimientoName(nombre)
  const unaccentedUpperName = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
  const match = Object.entries(localPhotos).find(
    ([key]) => normalizedName.includes(key) || unaccentedUpperName.includes(key),
  )
  return match?.[1]
}

function getServices(servicios: EstablecimientoPublico['servicios']): string[] {
  if (Array.isArray(servicios)) {
    return servicios.flatMap((servicio) => servicio.split(',')).map((servicio) => servicio.trim()).filter(Boolean)
  }
  if (typeof servicios === 'string') {
    return servicios.split(',').map((servicio) => servicio.trim()).filter(Boolean)
  }
  return []
}

function isMissingColumnError(error: { code: string; message: string }): boolean {
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column .* does not exist|could not find the .* column/i.test(error.message)
  )
}

function getDirectionsUrl(establecimiento: EstablecimientoPublico): string {
  const mapsUrl = establecimiento.google_maps_url?.trim()
  if (mapsUrl) return mapsUrl

  if (
    establecimiento.lat != null &&
    establecimiento.lng != null &&
    Number.isFinite(establecimiento.lat) &&
    Number.isFinite(establecimiento.lng)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${establecimiento.lat},${establecimiento.lng}`
  }

  const query = `${establecimiento.nombre}, Montero, Santa Cruz, Bolivia`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function EstablecimientosSection() {
  const [establecimientos, setEstablecimientos] = useState<EstablecimientoPublico[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [selectedEstablecimiento, setSelectedEstablecimiento] =
    useState<EstablecimientoPublico | null>(null)
  const [failedImageId, setFailedImageId] = useState<string | null>(null)
  const [triedRemoteFallbackId, setTriedRemoteFallbackId] = useState<string | null>(null)
  const modalRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const cardTriggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let isCurrent = true

    async function loadEstablecimientos() {
      setIsLoading(true)
      setErrorMessage(null)

      try {
        const supabase = getSupabaseClient()
        const { data, error } = await supabase
          .from('cai_establecimientos')
          .select(
            'id,nombre,nivel,direccion,telefono,lat,lng,google_maps_url,imagen_url,horario,servicios',
          )
          .eq('mostrar_en_publico', true)
          .order('nombre')

        if (error) {
          if (!isMissingColumnError(error)) throw error
          const fallback = await supabase
            .from('cai_establecimientos')
            .select('id,nombre,nivel,direccion,telefono,lat,lng,google_maps_url')
            .eq('mostrar_en_publico', true)
            .order('nombre')

          if (fallback.error) throw fallback.error
          if (isCurrent) setEstablecimientos(fallback.data)
        } else if (isCurrent) {
          setEstablecimientos(data)
        }
      } catch (error: unknown) {
        if (isCurrent) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'No fue posible cargar los establecimientos de salud.',
          )
        }
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    }

    void loadEstablecimientos()

    return () => {
      isCurrent = false
    }
  }, [retryCount])

  useEffect(() => {
    if (!selectedEstablecimiento) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    function handleModalKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setSelectedEstablecimiento(null)
        return
      }

      if (event.key !== 'Tab') return
      const focusableElements =
        modalRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
        )
      if (!focusableElements?.length) return

      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    window.addEventListener('keydown', handleModalKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleModalKeyDown)
      if (cardTriggerRef.current?.isConnected) cardTriggerRef.current.focus()
      cardTriggerRef.current = null
    }
  }, [selectedEstablecimiento])

  function openDetails(
    establecimiento: EstablecimientoPublico,
    trigger: HTMLElement,
  ) {
    cardTriggerRef.current = trigger
    setFailedImageId(null)
    setTriedRemoteFallbackId(null)
    setSelectedEstablecimiento(establecimiento)
  }

  function handleCardKeyDown(
    event: ReactKeyboardEvent<HTMLElement>,
    establecimiento: EstablecimientoPublico,
  ) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openDetails(establecimiento, event.currentTarget)
    }
  }

  return (
    <section id="establecimientos" className="scroll-mt-24 bg-[#f5f8f6] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-[#be1823]">
              Red municipal de salud
            </p>
            <h2 className="mt-3 text-3xl font-black text-[#14532d] sm:text-4xl">
              Establecimientos de salud de Montero
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Conozca los centros de salud del municipio y encuentre su ubicación.
            </p>
          </div>
          <a
            href={publicMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-[#14532d]/20 bg-white px-4 py-3 text-sm font-bold text-[#14532d] shadow-sm transition hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-[#be1823] focus:ring-offset-2"
          >
            Ver lista en Google Maps
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>

        {isLoading ? (
          <div
            className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Cargando establecimientos"
            aria-busy="true"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="h-56 animate-pulse rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"
              >
                <div className="h-5 w-3/4 rounded bg-slate-200" />
                <div className="mt-4 h-4 w-1/3 rounded bg-slate-100" />
                <div className="mt-8 h-4 w-full rounded bg-slate-100" />
                <div className="mt-3 h-4 w-2/3 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="mt-10 rounded-2xl border border-red-200 bg-white p-6 text-slate-700 shadow-sm"
          >
            <p className="font-bold text-[#14532d]">
              No se pudo cargar la lista de establecimientos.
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              La sección sigue disponible; inténtelo de nuevo más tarde. {errorMessage}
            </p>
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="mt-4 rounded-lg border border-[#14532d]/20 px-4 py-2 text-sm font-bold text-[#14532d] transition hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-[#be1823] focus:ring-offset-2"
            >
              Reintentar
            </button>
          </div>
        ) : establecimientos.length === 0 ? (
          <p
            role="status"
            className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 text-slate-600 shadow-sm"
          >
            No hay establecimientos disponibles para mostrar en este momento.
          </p>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {establecimientos.map((establecimiento) => {
              const direccion = establecimiento.direccion?.trim()
              const telefono = establecimiento.telefono?.trim()
              const nivel = establecimiento.nivel?.trim()

              return (
                <article
                  key={establecimiento.id}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`Ver detalles de ${establecimiento.nombre}`}
                  onClick={(event) => openDetails(establecimiento, event.currentTarget)}
                  onKeyDown={(event) => handleCardKeyDown(event, establecimiento)}
                  className="flex h-full cursor-pointer flex-col rounded-2xl border border-slate-100 bg-white p-6 shadow-[0_12px_35px_-24px_rgba(18,61,54,.5)] transition hover:border-[#14532d]/30 focus:outline-none focus:ring-2 focus:ring-[#be1823]"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50 text-[#14532d]">
                      <Building2 size={22} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-black leading-6 text-[#14532d]">
                        {establecimiento.nombre}
                      </h3>
                      {nivel && (
                        <span className="mt-2 inline-flex rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-[#14532d]">
                          {nivel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 space-y-3 text-sm text-slate-600">
                    <p className="flex items-start gap-2">
                      <MapPin
                        size={17}
                        className="mt-0.5 shrink-0 text-[#be1823]"
                        aria-hidden="true"
                      />
                      <span className={!direccion ? 'text-slate-400 italic' : undefined}>
                        {direccion || 'Dirección no disponible'}
                      </span>
                    </p>
                    {telefono && (
                      <p className="flex items-center gap-2">
                        <Phone
                          size={16}
                          className="shrink-0 text-[#be1823]"
                          aria-hidden="true"
                        />
                        <a
                          href={`tel:${telefono}`}
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => event.stopPropagation()}
                          className="rounded-sm hover:text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#be1823]"
                        >
                          {telefono}
                        </a>
                      </p>
                    )}
                  </div>

                  <div className="mt-auto border-t border-slate-100 pt-4">
                    <a
                      href={getDirectionsUrl(establecimiento)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#14532d]/20 bg-[#edf7f1] px-4 py-2.5 text-sm font-bold text-[#14532d] transition hover:border-[#14532d] hover:bg-[#14532d] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#be1823] focus:ring-offset-2"
                    >
                      <span className="sr-only">Cómo llegar a </span>
                      Cómo llegar
                      <ExternalLink size={16} aria-hidden="true" />
                    </a>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {selectedEstablecimiento && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
          onClick={() => setSelectedEstablecimiento(null)}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="establecimiento-modal-title"
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Cerrar detalle del establecimiento"
              onClick={() => setSelectedEstablecimiento(null)}
              className="absolute right-3 top-3 z-10 rounded-full bg-white/95 p-2 text-slate-700 shadow transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#be1823]"
            >
              <X size={20} aria-hidden="true" />
            </button>

            {(() => {
              const establishment = selectedEstablecimiento
              const localImageUrl = getLocalPhoto(establishment.nombre)
              const remoteImageUrl = establishment.imagen_url?.trim()
              const useRemoteFallback =
                !localImageUrl || triedRemoteFallbackId === establishment.id
              const imageUrl = useRemoteFallback ? remoteImageUrl : localImageUrl
              const showImage =
                Boolean(imageUrl) && failedImageId !== establishment.id
              const address = establishment.direccion?.trim()
              const phone = establishment.telefono?.trim()
              const schedule = establishment.horario?.trim()
              const services = getServices(establishment.servicios)
              const hasCoordinates =
                establishment.lat != null &&
                establishment.lng != null &&
                Number.isFinite(establishment.lat) &&
                Number.isFinite(establishment.lng)

              return (
                <>
                  {showImage && (
                    <div className="aspect-[16/9] overflow-hidden bg-[#14532d]">
                      <img
                        src={imageUrl}
                        alt={establishment.nombre}
                        className="h-full w-full object-cover"
                        onError={() => {
                          if (
                            localImageUrl &&
                            remoteImageUrl &&
                            localImageUrl !== remoteImageUrl &&
                            triedRemoteFallbackId !== establishment.id
                          ) {
                            setTriedRemoteFallbackId(establishment.id)
                          } else {
                            setFailedImageId(establishment.id)
                          }
                        }}
                      />
                    </div>
                  )}
                  <div className="p-6 sm:p-8">
                    <p className="text-xs font-black uppercase tracking-[0.16em] text-[#be1823]">
                      Detalle del establecimiento
                    </p>
                    <h2
                      id="establecimiento-modal-title"
                      className="mt-2 pr-8 text-2xl font-black text-[#14532d] sm:text-3xl"
                    >
                      {establishment.nombre}
                    </h2>
                    {establishment.nivel?.trim() && (
                      <span className="mt-3 inline-flex rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-[#14532d]">
                        {establishment.nivel.trim()}
                      </span>
                    )}

                    <div className="mt-6 space-y-4">
                      {address && (
                        <div className="flex items-start gap-3">
                          <MapPin
                            size={18}
                            className="mt-0.5 shrink-0 text-[#be1823]"
                            aria-hidden="true"
                          />
                          <div>
                            <h3 className="text-sm font-bold text-[#14532d]">Dirección</h3>
                            <p className="mt-1 text-sm leading-6 text-slate-600">{address}</p>
                          </div>
                        </div>
                      )}
                      {phone && (
                        <div className="flex items-start gap-3">
                          <Phone
                            size={18}
                            className="mt-0.5 shrink-0 text-[#be1823]"
                            aria-hidden="true"
                          />
                          <div>
                            <h3 className="text-sm font-bold text-[#14532d]">Teléfono</h3>
                            <a
                              href={`tel:${phone}`}
                              className="mt-1 inline-block text-sm text-slate-600 hover:text-[#14532d] focus:outline-none focus:ring-2 focus:ring-[#be1823]"
                            >
                              {phone}
                            </a>
                          </div>
                        </div>
                      )}
                      {schedule && (
                        <div className="flex items-start gap-3">
                          <Clock3
                            size={18}
                            className="mt-0.5 shrink-0 text-[#be1823]"
                            aria-hidden="true"
                          />
                          <div>
                            <h3 className="text-sm font-bold text-[#14532d]">Horario</h3>
                            <p className="mt-1 text-sm leading-6 text-slate-600">{schedule}</p>
                          </div>
                        </div>
                      )}
                      {services.length > 0 && (
                        <div>
                          <h3 className="text-sm font-bold text-[#14532d]">Servicios</h3>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {services.map((service, index) => (
                              <span
                                key={`${service}-${index}`}
                                className="rounded-full bg-[#edf7f1] px-3 py-1.5 text-xs font-semibold text-[#14532d]"
                              >
                                {service}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {hasCoordinates && (
                      <div className="mt-6 overflow-hidden rounded-xl border border-slate-100 bg-[#f5f8f6]">
                        <iframe
                          title={`Mapa de ${establishment.nombre}`}
                          src={`https://www.google.com/maps?q=${establishment.lat},${establishment.lng}&output=embed`}
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                          className="aspect-[16/9] w-full border-0"
                        />
                      </div>
                    )}

                    <a
                      href={getDirectionsUrl(establishment)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#14532d] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#123d36] focus:outline-none focus:ring-2 focus:ring-[#be1823] focus:ring-offset-2"
                    >
                      Cómo llegar en Google Maps
                      <ExternalLink size={17} aria-hidden="true" />
                    </a>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}
    </section>
  )
}
