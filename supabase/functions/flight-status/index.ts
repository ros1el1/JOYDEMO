import { createClient } from 'npm:@supabase/supabase-js@2'

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (value: unknown, status = 200) => Response.json(value, { status, headers })
type Query = { flight: string; date: string; direction: 'arrivals' | 'departures'; airport: string }
type Flight = {
  status?: string; cancelled?: boolean; diverted?: boolean
  origin?: { code_iata?: string; timezone?: string }; destination?: { code_iata?: string; timezone?: string }
  scheduled_out?: string; scheduled_in?: string; estimated_out?: string; estimated_in?: string
  actual_out?: string; actual_in?: string; departure_delay?: number; arrival_delay?: number
}
type Update = { status: string; date?: string; time?: string; delayMinutes?: number }

const cache = new Map<string, { until: number; data: Update | null }>()
function localClock(value: string | undefined, zone: string | undefined) {
  if (!value) return
  const instant = new Date(value)
  if (isNaN(instant.getTime())) return
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(instant).map(part => [part.type, part.value]))
    return { date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute }
  } catch { return undefined }
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers })
  if (request.method !== 'POST') return json(null, 405)
  const url = Deno.env.get('SUPABASE_URL')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  const key = Deno.env.get('FLIGHTAWARE_API_KEY')
  if (!key || !url || !anon) return json(null, 503)
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return json(null, 401)
  const client = createClient(url, anon, { global: { headers: { Authorization: authorization } } })
  const { data: auth } = await client.auth.getUser(authorization.slice(7))
  if (!auth.user) return json(null, 401)
  let body: Partial<Query> | null
  try { body = await request.json() } catch { return json(null, 400) }
  const flight = body?.flight
  const date = body?.date
  const direction = body?.direction
  const airport = body?.airport || ''
  if (typeof flight !== 'string' || !/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(flight) ||
      typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      (direction !== 'arrivals' && direction !== 'departures') || !/^(?:[A-Z]{3})?$/.test(airport)) return json(null, 400)
  const day = Date.parse(date + 'T00:00:00Z')
  const now = Date.now()
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date) return json(null, 400)
  if (day < now - 3 * 86_400_000 || day > now + 5 * 86_400_000) return json(null)
  const cacheKey = [flight, date, direction, airport].join(':')
  const hit = cache.get(cacheKey)
  if (hit && hit.until > now) return json(hit.data)
  const limit = await client.rpc('consume_flight_status_request')
  if (limit.error || !limit.data) return json(null, 429)
  const endpoint = new URL('https://aeroapi.flightaware.com/aeroapi/flights/' + flight)
  endpoint.search = new URLSearchParams({ start: new Date(day - 86_400_000).toISOString(), end: new Date(day + 2 * 86_400_000).toISOString(), max_pages: '1' }).toString()
  try {
    const result = await fetch(endpoint, { headers: { 'x-apikey': key, accept: 'application/json' }, signal: AbortSignal.timeout(7000) })
    if (!result.ok) return json(null, 502)
    const body = await result.json() as { flights?: Flight[] }
    const inbound = direction === 'arrivals'
    const flights = Array.isArray(body.flights) ? body.flights : []
    const candidates = flights.filter(entry => {
      const point = inbound ? entry.destination : entry.origin
      return (!airport || point?.code_iata === airport) &&
        localClock(inbound ? entry.scheduled_in : entry.scheduled_out, point?.timezone)?.date === date
    })
    const match = candidates.length === 1 ? candidates[0] : undefined
    const point = inbound ? match?.destination : match?.origin
    const time = match && localClock(inbound ? match.actual_in || match.estimated_in : match.actual_out || match.estimated_out, point?.timezone)
    const delay = Math.round((inbound ? match?.arrival_delay || 0 : match?.departure_delay || 0) / 60)
    const status = match?.cancelled ? 'Cancelled' : match?.diverted ? 'Diverted' : match?.status || (delay > 0 ? 'Delayed' : 'Scheduled')
    const update = match ? { ...time, status: status.slice(0, 100), delayMinutes: delay > 0 ? delay : undefined } : null
    if (cache.size >= 500) cache.delete(cache.keys().next().value!)
    cache.set(cacheKey, { until: now + 4 * 60_000, data: update })
    return json(update)
  } catch { return json(null, 502) }
})
