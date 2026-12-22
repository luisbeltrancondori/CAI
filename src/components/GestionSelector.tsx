type GestionSelectorProps = {
  gestion: number
  gestiones: number[]
  onChange: (gestion: number) => void
  disabled?: boolean
}

export function GestionSelector({
  gestion,
  gestiones,
  onChange,
  disabled = false,
}: GestionSelectorProps) {
  return (
    <label className="block text-xs font-semibold text-slate-600">
      Gestión
      <select
        value={gestion}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={disabled}
        className="mt-2 block w-full rounded-xl border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm disabled:bg-slate-100"
      >
        {gestiones.map((year) => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
    </label>
  )
}
