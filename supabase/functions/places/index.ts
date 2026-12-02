import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const respond = (data: unknown, status = 200) => Response.json(data, { status, headers: cors })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return respond({ error: 'Method unavailable' }, 405)
  const key = Deno.env.get('GOOGLE_PLACES_API_KEY')
  const url = Deno.env.get('SUPABASE_URL')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!key || !url || !anon) return respond({ error: 'Places search is unavailable' }, 503)
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return respond({ error: 'Sign in to search' }, 401)
  const client = createClient(url, anon, { global: { headers: { Authorization: authorization } } })
  const { data: auth } = await client.auth.getUser(authorization.slice(7))
  if (!auth.user) return respond({ error: 'Sign in to search' }, 401)
  let query: unknown
  try { ({ query } = await request.json()) } catch { return respond({ error: 'Invalid request' }, 400) }
  if (typeof query !== 'string' || query.trim().length < 2 || query.length > 200) return respond({ error: 'Enter a search between 2 and 200 characters' }, 400)
  const { data: allowed, error } = await client.rpc('consume_places_request')
  if (error || !allowed) return respond({ error: 'Search limit reached. Try later.' }, 429)
  try {
    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.addressComponents' },
      body: JSON.stringify({ textQuery: query.trim(), pageSize: 6 }),
    })
    if (!response.ok) throw new Error('Provider error')
    const data = await response.json()
    return respond({ places: (data.places || []).map((place: { id: string; displayName?: { text: string }; formattedAddress?: string; addressComponents?: { longText?: string; types?: string[] }[] }) => ({
      id: place.id, name: place.displayName?.text || '', address: place.formattedAddress || '',
      neighborhood: place.addressComponents?.find(component => component.types?.includes('neighborhood'))?.longText
        || place.addressComponents?.find(component => component.types?.includes('sublocality_level_1'))?.longText || '',
    })) })
  } catch { return respond({ error: 'Couldn’t load places. Try again or add a place yourself.' }, 502) }
})
