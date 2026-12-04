import { useEffect, useId, useMemo, useState } from 'react'

import { findLocations, locationIndex, lookupLocations, normalizeLocation as normalize, type LocationOption } from './locations'

type Mode = 'destination' | 'city' | 'airport' | 'transport'

export function LocationField({ label, mode, value, onChange, name, placeholder }: {
  label: string; mode: Mode; value: string; onChange: (value: string) => void; name?: string; placeholder?: string
}) {
  const id = useId()
  const [active, setActive] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(-1)
  const [data, setData] = useState<Awaited<ReturnType<typeof locationIndex>>>()
  const query = normalize(value)
  useEffect(() => {
    if (!active || query.length < 2 || data) return
    let mounted = true
    void locationIndex().then(loaded => { if (mounted) setData(loaded) }, () => {})
    return () => { mounted = false }
  }, [active, query.length, data])
  const local = useMemo(() => {
    if (!active || query.length < 2 || !data) return []
    const regions = mode === 'destination' ? data.countries : []
    const entries = mode === 'airport' ? data.airports : mode === 'transport' ? [...data.airports, ...data.cities] : [...regions, ...data.cities]
    const exact = entries.find(entry => entry.value === value)
    return exact ? [] : findLocations(entries, query)
  }, [active, data, mode, query, value])
  const [remote, setRemote] = useState<{ query: string; options: LocationOption[] }>()
  useEffect(() => {
    if (!active || !data || mode === 'airport' || query.length < 3 || local.length >= 4 ||
      data.cities.some(entry => entry.value === value) || data.countries.some(entry => entry.value === value)) return
    const controller = new AbortController()
    const timer = setTimeout(() => void lookupLocations(value, controller.signal)
      .then(options => { if (!controller.signal.aborted) setRemote({ query, options }) }).catch(() => {}), 400)
    return () => { clearTimeout(timer); controller.abort() }
  }, [active, query, value, local.length, mode, data])
  const matches = active && remote?.query === query ? [...new Map([...local, ...remote.options].map(option => [option.value, option])).values()].slice(0, 7) : local
  const pick = (option: LocationOption) => {
    onChange(option.value)
    setActive(false)
    setFocusedIndex(-1)
  }
  return <div className="location-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} name={name} value={value} placeholder={placeholder} maxLength={150} autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-expanded={!!matches.length} aria-controls={id + '-list'}
      aria-activedescendant={matches[focusedIndex] ? id + '-' + focusedIndex : undefined}
      onFocus={() => setActive(true)} onBlur={() => { setActive(false); setFocusedIndex(-1) }}
      onChange={event => { onChange(event.target.value); setActive(true); setFocusedIndex(-1) }}
      onKeyDown={event => {
        if (event.key === 'Escape') { if (active && matches.length) event.stopPropagation(); setActive(false); setFocusedIndex(-1); return }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (!matches.length) { setActive(true); return }
          event.preventDefault()
          setFocusedIndex(current => current < 0 ? event.key === 'ArrowDown' ? 0 : matches.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
        }
        if (event.key === 'Enter' && matches[focusedIndex]) { event.preventDefault(); pick(matches[focusedIndex]) }
      }}
    />
    {!!matches.length && <ul className="card location-options" id={id + '-list'} role="listbox" aria-label={label + ' suggestions'}>
      {matches.map((option, index) => <li key={option.value} id={id + '-' + index} role="option" aria-selected={focusedIndex === index}
        onPointerDown={event => event.preventDefault()} onClick={() => pick(option)}><span>{option.value}</span>{option.detail && <small>{option.detail}</small>}</li>)}
    </ul>}
  </div>
}

export function FormLocationField({ initial = '', ...props }: Omit<Parameters<typeof LocationField>[0], 'value' | 'onChange'> & { initial?: string }) {
  const [value, setValue] = useState(initial)
  return <LocationField {...props} value={value} onChange={setValue} />
}

export function airportCode(value?: string) {
  const match = value?.trim().match(/^(?:([A-Z]{3})(?=\s*[·,])|([A-Z]{3})$)/)
  return match?.[1] || match?.[2] || ''
}

const namedNeighborhoods = ['West Village', 'East Village', 'Lower East Side', 'Upper East Side', 'Upper West Side', 'SoHo', 'Tribeca', 'Flatiron', 'Chinatown', 'Chelsea', 'Williamsburg', 'Brooklyn Heights', 'Capitol Hill', 'South Congress', 'Alfama', 'Belém', 'Shinjuku', 'Shibuya']
const knownStreetAreas: [RegExp, string][] = [
  [/\b(?:ludlow|orchard)\s+(?:st|street)\b.*\bnew york\b/i, 'Lower East Side'],
  [/\b(?:2[5-9]\d|[34]\d\d)\s+bleecker\s+(?:st|street)\b.*\bnew york\b|\bchristopher\s+(?:st|street)\b.*\bnew york\b/i, 'West Village'],
  [/\b1 ferry building\b.*\bsan francisco\b/i, 'Embarcadero'],
]
export function guessNeighborhood(address: string) {
  return namedNeighborhoods.find(name => address.split(',').some(part => normalize(part) === normalize(name)))
    || knownStreetAreas.find(([pattern]) => pattern.test(address))?.[1] || ''
}
