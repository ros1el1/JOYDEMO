import { useEffect, useState } from 'react'
import { cloud } from './cloud'
import type { Arrival } from './data'
import { airportCode } from './LocationField'

export type TransportDirection = 'arrivals' | 'departures'
export type FlightUpdate = { status: string; date?: string; time?: string; delayMinutes?: number }
type Query = { flight: string; date: string; direction: TransportDirection; airport: string }
const enabled = !!cloud && import.meta.env.VITE_ENABLE_FLIGHT_STATUS === 'true'

function queryFor(entry: Arrival, direction: TransportDirection): Query | undefined {
  if (entry.mode && entry.mode !== 'Flight' || !entry.date) return
  const flight = entry.service?.replace(/\s+/g, '').toUpperCase() || ''
  if (!/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(flight)) return
  return { flight, date: entry.date, direction, airport: airportCode(direction === 'arrivals' ? entry.arrivalPoint : entry.departurePoint) }
}
const keyFor = (query: Query) => [query.flight, query.date, query.direction, query.airport].join(':')

export function useFlightUpdates(entries: Arrival[], direction: TransportDirection) {
  const queries = entries.flatMap(entry => {
    const query = queryFor(entry, direction)
    return query ? [query] : []
  })
  const queryKey = JSON.stringify([...new Map(queries.map(query => [keyFor(query), query])).values()].slice(0, 12))
  const [data, setData] = useState<{ query: string; rows: Record<string, FlightUpdate | null> }>()
  useEffect(() => {
    if (!enabled || !cloud || queryKey === '[]') return
    let live = true
    const client = cloud
    const input = JSON.parse(queryKey) as Query[]
    const load = async () => {
      const results = await Promise.allSettled(input.map(async query => {
        const { data, error } = await client.functions.invoke<FlightUpdate | null>('flight-status', { body: query })
        return [keyFor(query), error ? null : data] as const
      }))
      if (live) setData({ query: queryKey, rows: Object.fromEntries(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])) })
    }
    void load()
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 5 * 60_000)
    return () => { live = false; clearInterval(timer) }
  }, [queryKey])
  return { enabled, forEntry: (entry: Arrival) => {
    const query = queryFor(entry, direction)
    return { flight: query?.flight, update: query && data?.query === queryKey ? data.rows[keyFor(query)] : undefined }
  } }
}
