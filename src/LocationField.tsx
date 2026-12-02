import { useEffect, useId, useMemo, useState } from 'react'

type Mode = 'destination' | 'city' | 'airport' | 'transport'
type Option = { value: string; detail: string; searchable: string[]; rank: number }
let index: Promise<{ cities: Option[]; airports: Option[]; countries: Option[] }> | undefined
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
function locations() {
  return index ??= import('./place-data.json').then(({ default: data }) => {
    const cities = data.cities as [string, string, string, number][]
    const airports = data.airports as [string, string, string, string, number][]
    return {
      countries: [...new Set(cities.map(([, , country]) => country).filter(Boolean))]
        .map(country => ({ value: country, detail: 'Country', rank: 8, searchable: [normalize(country)] })),
      cities: cities.map(([city, region, country, population]) => {
        const display = city === country && city === 'Guatemala' ? 'Guatemala City' : city
        return {
          value: display + ', ' + country, detail: region && region !== city ? region : '',
          searchable: [display, display + ', ' + country, country].map(normalize), rank: Math.log10(Math.max(1, population)),
        }
      }),
      airports: airports.map(([code, name, city, country, large]) => ({
        value: code + ' · ' + (city || name), detail: city ? name + (country ? ' · ' + country : '') : country,
        searchable: [code, city, name].map(normalize), rank: large ? 5 : 1,
      })),
    }
  }).catch(error => { index = undefined; throw error })
}

function findMatches(entries: Option[], value: string) {
  const query = normalize(value)
  if (query.length < 2) return []
  const candidates = entries.flatMap(entry => {
    const [primary, ...secondary] = entry.searchable
    const tier = primary === query ? 7 : primary.startsWith(query) ? 5
      : secondary.some(term => term === query || term.startsWith(query)) ? 3
      : entry.searchable.some(term => term.split(/\s+/).some(word => word.startsWith(query))) ? 1 : 0
    return tier ? [{ entry, score: tier * 10 + entry.rank }] : []
  }).sort((a, b) => b.score - a.score)
  const used = new Set<string>()
  return candidates.flatMap(({ entry }) => {
    if (used.has(entry.value)) return []
    used.add(entry.value)
    return [entry]
  }).slice(0, 7)
}

export function LocationField({ label, mode, value, onChange, name, placeholder }: {
  label: string; mode: Mode; value: string; onChange: (value: string) => void; name?: string; placeholder?: string
}) {
  const id = useId()
  const [active, setActive] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(-1)
  const [data, setData] = useState<Awaited<ReturnType<typeof locations>>>()
  const query = normalize(value)
  useEffect(() => {
    if (!active || query.length < 2 || data) return
    let mounted = true
    void locations().then(loaded => { if (mounted) setData(loaded) }, () => {})
    return () => { mounted = false }
  }, [active, query.length, data])
  const matches = useMemo(() => {
    if (!active || query.length < 2 || !data) return []
    const regions = mode === 'destination' ? data.countries : []
    const entries = mode === 'airport' ? data.airports : mode === 'transport' ? [...data.airports, ...data.cities] : [...regions, ...data.cities]
    const exact = entries.find(entry => entry.value === value)
    return exact ? [] : findMatches(entries, query)
  }, [active, data, mode, query, value])
  const pick = (option: Option) => {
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
