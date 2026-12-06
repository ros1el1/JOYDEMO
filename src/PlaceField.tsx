import { useEffect, useId, useMemo, useState } from 'react'
import { MapPin } from 'lucide-react'
import { cloud, placesEnabled } from './cloud'
import { templates, type Trip } from './data'
import { guessNeighborhood } from './LocationField'
import { destinationCoordinates, normalizeLocation } from './locations'
import { tripStays } from './stayDetails'
import { External, googleSearch, safeUrl } from './ui'

export type PlaceOption = { name: string; address: string; neighborhood?: string }
type Feature = { properties?: { name?: string; street?: string; housenumber?: string; district?: string; locality?: string; city?: string; state?: string; country?: string } }

export function mapsLink(input?: string) {
  const url = safeUrl(input)
  if (!url) return undefined
  const parsed = new URL(url)
  return parsed.hostname === 'maps.app.goo.gl' || parsed.hostname === 'goo.gl' && parsed.pathname.startsWith('/maps') ||
    /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/i.test(parsed.hostname) && (parsed.pathname.startsWith('/maps') || parsed.hostname.startsWith('maps.')) ? url : undefined
}

function localPlaces(trip: Trip) {
  const destination = normalizeLocation(trip.destination.split(',')[0])
  const curated = templates.filter(template => destination && normalizeLocation(template.destination.split(',')[0]) === destination).flatMap(template => template.items)
  return [
    ...[...trip.items, ...curated].flatMap(item => item.address ? [{ name: item.title, address: item.address, neighborhood: item.area }] : []),
    ...trip.pins.flatMap(pin => pin.address ? [{ name: pin.title, address: pin.address, neighborhood: undefined }] : []),
    ...tripStays(trip).flatMap(stay => stay.address ? [{ name: stay.name, address: stay.address, neighborhood: undefined }] : []),
  ]
}

async function searchPlaces(query: string, destination: string, signal: AbortSignal): Promise<PlaceOption[]> {
  if (cloud && placesEnabled) {
    const result = await cloud.functions.invoke<{ places?: PlaceOption[] }>('places', { body: { query: [query, destination].filter(Boolean).join(' ').slice(0, 200) }, signal })
    if (!result.error) return result.data?.places || []
  }
  const point = destination ? await destinationCoordinates(destination, signal).catch(() => undefined) : undefined
  const endpoint = new URL('https://photon.komoot.io/api/')
  endpoint.search = new URLSearchParams({ q: query, limit: '6', lang: 'en',
    ...(point ? { lat: String(point.latitude), lon: String(point.longitude), zoom: '11', location_bias_scale: '0.6' } : {}),
  }).toString()
  const response = await fetch(endpoint, { signal })
  if (!response.ok) return []
  const { features } = await response.json() as { features?: Feature[] }
  return (features || []).flatMap(({ properties: data }) => {
    if (!data) return []
    const street = [data.housenumber, data.street].filter(Boolean).join(' ')
    const name = data.name || street
    const address = [...new Set([street || name, data.city, data.state, data.country].filter(Boolean))].join(', ')
    return name && address ? [{ name, address, neighborhood: data.district || (data.locality !== data.city ? data.locality : undefined) }] : []
  })
}

export function PlaceField({ value, trip, onChange, onSelect }: {
  value: string; trip: Trip; onChange: (value: string) => void; onSelect: (option: PlaceOption) => void
}) {
  const id = useId()
  const [active, setActive] = useState(false)
  const [cursor, setCursor] = useState(-1)
  const [remote, setRemote] = useState<{ query: string; results: PlaceOption[] }>()
  const local = useMemo(() => localPlaces(trip), [trip])
  const query = normalizeLocation(value)
  const valid = active && query.length >= 3 && !safeUrl(value)
  const matches = valid ? local.filter(option => normalizeLocation(option.address).includes(query) || normalizeLocation(option.name).includes(query)) : []

  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    const timer = setTimeout(() => void searchPlaces(value.trim(), trip.destination, controller.signal).then(results => {
      if (!controller.signal.aborted) setRemote({ query, results })
    }).catch(() => {}), 520)
    const timeout = setTimeout(() => controller.abort(), 7000)
    return () => { clearTimeout(timer); clearTimeout(timeout); controller.abort() }
  }, [valid, query, value, trip.destination])

  const options = [...new Map([...matches, ...(valid && remote?.query === query ? remote.results : [])]
    .map(option => [normalizeLocation(option.address), option])).values()].slice(0, 7)
  function pick(option: PlaceOption) {
    onSelect({ ...option, neighborhood: option.neighborhood || guessNeighborhood(option.address) })
    setActive(false)
    setCursor(-1)
  }

  return <div className="location-field">
    <label htmlFor={id}>Address</label>
    <div className="input-button"><input id={id} maxLength={400} value={value} placeholder="Search a place, address, or Maps link" autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-expanded={!!options.length} aria-controls={id + '-list'}
      aria-activedescendant={options[cursor] ? id + '-' + cursor : undefined}
      onFocus={() => setActive(true)} onBlur={() => { setActive(false); setCursor(-1) }}
      onChange={event => { onChange(event.target.value); setActive(true); setCursor(-1) }}
      onKeyDown={event => {
        if (!options.length) return
        if (event.key === 'Escape') { event.stopPropagation(); setActive(false); setCursor(-1) }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          setCursor(index => index < 0 && event.key === 'ArrowUp' ? options.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
        }
        if (event.key === 'Enter' && options[cursor]) { event.preventDefault(); pick(options[cursor]) }
      }} />
      <External href={mapsLink(value) || googleSearch([value, trip.destination].filter(Boolean).join(', '))}><MapPin size={16} /> Maps</External></div>
    {!!options.length && <ul className="card location-options" id={id + '-list'} role="listbox" aria-label="Place suggestions">
      {options.map((option, index) => <li id={id + '-' + index} key={option.address} role="option" aria-selected={cursor === index}
        onPointerDown={event => event.preventDefault()} onClick={() => pick(option)}><span>{option.name}</span><small>{option.address}</small></li>)}
    </ul>}
  </div>
}
