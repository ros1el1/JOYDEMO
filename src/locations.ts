export type Coordinates = { latitude: number; longitude: number }
export type LocationOption = { value: string; detail: string; searchable: string[]; rank: number; coordinates?: Coordinates }
type Places = { cities: LocationOption[]; airports: LocationOption[]; countries: LocationOption[] }
type City = [string, string, string, number, number?, number?]
type Geocoded = { name: string; country?: string; country_code?: string; admin1?: string; latitude: number; longitude: number; population?: number }

let index: Promise<Places> | undefined
export const normalizeLocation = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[,\s]+/g, ' ').trim()
const us = 'United States of America'
const geoEndpoint = 'https://geocoding-api.open-meteo.com/v1/search'

function cityOption(city: string, region: string, country: string, population: number, coordinates?: Coordinates, code?: string): LocationOption {
  const display = city === country && city === 'Guatemala' ? 'Guatemala City' : city
  const state = country === us && region ? region : country
  const spelling = country === us ? ['United States', 'US', 'USA'] : [country]
  const qualifiers = [region, code, ...spelling].filter(Boolean) as string[]
  return {
    value: display + ', ' + state,
    detail: city === region ? country : country === us ? 'United States' : region,
    searchable: [display, ...qualifiers.map(qualifier => display + ' ' + qualifier)].map(normalizeLocation),
    rank: Math.log10(Math.max(1, population)), coordinates,
  }
}

export function locationIndex() {
  return index ??= Promise.all([import('./place-data.json'), import('./us-places.json')]).then(([{ default: data }, { default: usData }]) => {
    const cities = data.cities as City[]
    const airports = data.airports as [string, string, string, string, number][]
    const regions = new Map(Object.entries(usData.names).map(([code, name]) => [name, code]))
    const allCities = cities.map(([city, region, country, population, latitude, longitude]) => cityOption(city, region, country, population,
      latitude != null && longitude != null ? { latitude, longitude } : undefined, country === us ? regions.get(region) : undefined))
    for (const [code, rows] of Object.entries(usData.states)) {
      const name = (usData.names as Record<string, string>)[code]
      for (const [city, latitude, longitude] of rows as [string, number, number][]) {
        allCities.push(cityOption(city, name, us, 1000, { latitude, longitude }, code))
      }
    }
    return {
      cities: allCities,
      countries: [...new Set(cities.map(([, , country]) => country).filter(Boolean))]
        .map(country => ({ value: country === us ? 'United States' : country, detail: 'Country', rank: 8, searchable: [normalizeLocation(country), ...(country === us ? ['united states', 'usa'] : [])] })),
      airports: airports.map(([code, name, city, country, large]) => ({
        value: code + ' · ' + (city || name), detail: city ? name + (country ? ' · ' + country : '') : country,
        searchable: [code, city, name].map(normalizeLocation), rank: large ? 5 : 1,
      })),
    }
  }).catch(error => { index = undefined; throw error })
}

export function findLocations(entries: LocationOption[], value: string) {
  const query = normalizeLocation(value)
  if (query.length < 2) return []
  const candidates = entries.flatMap(entry => {
    const [primary, ...secondary] = entry.searchable
    const tier = primary === query || secondary.includes(query) ? 7 : primary.startsWith(query) ? 5
      : secondary.some(term => term.startsWith(query)) ? 3
      : !query.includes(' ') && primary.split(' ').some(word => word.startsWith(query)) ? 1 : 0
    return tier ? [{ entry, score: tier * 10 + entry.rank }] : []
  }).sort((a, b) => b.score - a.score)
  const used = new Set<string>()
  return candidates.flatMap(({ entry }) => {
    if (used.has(entry.value)) return []
    used.add(entry.value)
    return [entry]
  }).slice(0, 7)
}

export async function lookupLocations(value: string, signal: AbortSignal) {
  const [city, state] = value.split(',').map(part => part.trim())
  const url = new URL(geoEndpoint)
  url.search = new URLSearchParams({ name: city, count: '12', language: 'en', format: 'json' }).toString()
  const response = await fetch(url, { signal })
  if (!response.ok) return []
  const { results = [] } = await response.json() as { results?: Geocoded[] }
  return results.flatMap(entry => {
    if (!Number.isFinite(entry.latitude) || !Number.isFinite(entry.longitude)) return []
    const country = entry.country_code === 'US' ? us : entry.country || ''
    const option = cityOption(entry.name, entry.admin1 || '', country, entry.population || 1000, { latitude: entry.latitude, longitude: entry.longitude })
    if (state && !option.searchable.some(term => term === normalizeLocation(value))) return []
    return [option]
  })
}

export async function destinationCoordinates(destination: string, signal: AbortSignal) {
  const places = await locationIndex()
  const name = normalizeLocation(destination)
  const exact = places.cities.filter(entry => entry.searchable.includes(name) || normalizeLocation(entry.value) === name)
  if (exact.length === 1 && exact[0].coordinates) return exact[0].coordinates
  if (exact.length > 1) return
  const online = await lookupLocations(destination, signal)
  const matching = online.filter(entry => entry.searchable.includes(name) || normalizeLocation(entry.value) === name)
  if (matching.length === 1) return matching[0].coordinates
}
