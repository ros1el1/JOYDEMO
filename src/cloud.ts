import { createClient } from '@supabase/supabase-js'
import type { Arrival, Person, Poll, Trip } from './data'
import type { Profile } from './Discovery'

const endpoint = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const cloud = endpoint && publicKey ? createClient(endpoint, publicKey) : undefined
export const placesEnabled = !!cloud && import.meta.env.VITE_ENABLE_PLACES_SEARCH === 'true'
export type CloudMeta = { version: number; userId: string; role: string; budget: string; band: number | null; availabilityCounts: Record<string, { free: number; maybe: number; busy: number }>; memberAvailability: Record<string, NonNullable<Trip['availability']>> }
export type CloudTrip = { trip: Trip; meta: CloudMeta }
type MemberRow = { user_id: string; role: string; rsvp: Trip['people'][number]['rsvp']; display_name: string; departure_city: string }
type Row = { id: string; version: number; data: Trip; invite_code: string; share_code: string | null; trip_members: MemberRow[] }
type Ballot = { id: string; mine: number[]; totals: Record<string, number> }

function transportReferences(entries?: Arrival[]) {
  const reference = (person: Person): Person => person.id ? { id: person.id, name: 'Traveler', initials: '?', rsvp: 'confirmed' } : person
  return entries?.map(entry => ({ ...entry, person: reference(entry.person), companions: entry.companions?.map(reference) }))
}
export function sharedPayload(trip: Trip) {
  const { people: _people, inviteCode: _invite, shareCode: _share, availability: _availability, inviteSnapshotItemIds: _snapshot, ...fields } = trip
  return {
    ...fields,
    arrivals: transportReferences(trip.arrivals), departures: transportReferences(trip.departures),
    polls: trip.polls.map(({ choice: _choice, choices: _choices, ...poll }) => ({ ...poll, options: poll.options.map(option => ({ ...option, votes: 0 })) })),
    packing: trip.packing.filter(item => !item.personal),
  }
}
export const makeInitials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
export async function hydrate(row: Row, userId: string): Promise<CloudTrip> {
  const ownMember = row.trip_members.find(member => member.user_id === userId)
  const [votes, budget, band, availability, profiles] = await Promise.all([
    cloud!.rpc('get_poll_totals', { tid: row.id }),
    cloud!.from('member_budgets').select('max_total').eq('trip_id', row.id).eq('user_id', userId).maybeSingle(),
    cloud!.rpc('get_budget_band', { tid: row.id }),
    cloud!.from('availability').select('day,user_id,state').eq('trip_id', row.id),
    cloud!.rpc('get_trip_traveler_profiles', { tid: row.id }),
  ])
  const pollMap = new Map(((votes.data || []) as Ballot[]).map(ballot => [ballot.id, ballot]))
  const polls = row.data.polls.map(poll => {
    const ballot = pollMap.get(poll.id)
    if (!ballot) return poll
    return { ...poll, choice: !poll.multiple ? ballot.mine[0] : undefined, choices: poll.multiple ? ballot.mine : undefined,
      options: poll.options.map((option, index) => ({ ...option, votes: Math.max(0, (ballot.totals[index] || 0) - Number(ballot.mine.includes(index))) })) }
  })
  const marks: NonNullable<Trip['availability']> = {}
  const availabilityCounts: CloudMeta['availabilityCounts'] = {}
  const memberAvailability: CloudMeta['memberAvailability'] = {}
  for (const row of availability.data || []) {
    const state = row.state as 'free' | 'maybe' | 'busy'
    if (row.user_id === userId) marks[row.day] = state
    const memberDays = memberAvailability[row.user_id] ??= {}
    memberDays[row.day] = state
    const counts = availabilityCounts[row.day] ??= { free: 0, maybe: 0, busy: 0 }
    counts[state] += 1
  }
  const travelerProfiles = new Map(((profiles.data || []) as { user_id: string; profile: Pick<Person, 'photo' | 'city' | 'styles' | 'instagram' | 'timezone' | 'tripCount' | 'connections'> }[])
    .map(profile => [profile.user_id, profile.profile]))
  const people: Person[] = row.trip_members.map(member => {
    const profile = travelerProfiles.get(member.user_id)
    return { ...profile, id: member.user_id, name: member.user_id === userId ? 'You' : member.display_name,
      initials: makeInitials(member.display_name), rsvp: member.rsvp, city: profile?.city || member.departure_city,
      role: member.role === 'organizer' ? 'Organizer' : member.role === 'co_organizer' ? 'Co-organizer' : 'Member' }
  })
  const byId = new Map(people.map(person => [person.id, person]))
  const restorePerson = (person: Person) => person.id ? byId.get(person.id) || person : person
  const transport = (entries?: Arrival[]) => entries?.map(entry => ({
    ...entry, person: restorePerson(entry.person), companions: entry.companions?.map(restorePerson),
  }))
  return {
    trip: { ...row.data, polls, inviteCode: row.invite_code, shareCode: row.share_code || undefined, availability: marks, people,
      arrivals: transport(row.data.arrivals), departures: transport(row.data.departures) },
    meta: { version: row.version, userId, role: ownMember?.role || 'member', budget: budget.data?.max_total?.toString() || '', band: band.data, availabilityCounts, memberAvailability },
  }
}
export async function loadTrips(userId: string) {
  const result = await cloud!.from('trips').select('id,version,data,invite_code,share_code,trip_members(*)').order('created_at')
  if (result.error) throw result.error
  return await Promise.all((result.data as Row[]).map(row => hydrate(row, userId)))
}
export async function loadTrip(id: string, userId: string) {
  const result = await cloud!.from('trips').select('id,version,data,invite_code,share_code,trip_members(*)').eq('id', id).single()
  if (result.error) throw result.error
  return await hydrate(result.data as Row, userId)
}
export async function changeCloudTrip(id: string, userId: string, transform: (trip: Trip) => Trip) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { trip, meta } = await loadTrip(id, userId)
    const next = transform(trip)
    if (trip.shareCode && !next.shareCode) {
      const share = await cloud!.rpc('set_itinerary_share', { tid: id, enabled: false })
      if (share.error) throw share.error
    }
    const city = next.people.find(person => person.name === 'You')?.city
    if (city !== trip.people.find(person => person.name === 'You')?.city) {
      const result = await cloud!.rpc('set_departure_city', { tid: id, city: city || '' })
      if (result.error) throw result.error
    }
    const payload = sharedPayload(next)
    if (JSON.stringify(payload) === JSON.stringify(sharedPayload(trip))) return
    const result = await cloud!.rpc('save_trip', { tid: id, expected_version: meta.version, payload })
    if (result.error) throw result.error
    if (result.data) return
  }
  throw new Error('The trip changed while you were editing it. Try again.')
}
export async function saveCloudProfile(userId: string, profile: Profile) {
  const result = await cloud!.from('profiles').upsert({ user_id: userId, data: profile })
  if (result.error) throw result.error
}
export async function saveCloudBudget(tripId: string, userId: string, value: string) {
  const result = value ? await cloud!.from('member_budgets').upsert({ user_id: userId, trip_id: tripId, max_total: Number(value) })
    : await cloud!.from('member_budgets').delete().eq('user_id', userId).eq('trip_id', tripId)
  if (result.error) throw result.error
}
export async function markCloudAvailability(tripId: string, userId: string, day: string, state?: 'free' | 'maybe' | 'busy') {
  const result = state ? await cloud!.from('availability').upsert({ trip_id: tripId, user_id: userId, day, state })
    : await cloud!.from('availability').delete().eq('trip_id', tripId).eq('user_id', userId).eq('day', day)
  if (result.error) throw result.error
}
export async function castCloudVote(tripId: string, poll: Poll, index: number) {
  const choices = poll.multiple ? poll.choices?.includes(index) ? poll.choices.filter(choice => choice !== index) : [...poll.choices || [], index] : poll.choice === index ? [] : [index]
  const result = await cloud!.rpc('cast_vote', { tid: tripId, pid: poll.id, choices })
  if (result.error) throw result.error
}

export async function submitCloudBallot(tripId: string, poll: Poll, options: number[]) {
  const result = await cloud!.rpc('cast_vote', { tid: tripId, pid: poll.id, choices: options })
  if (result.error) throw result.error
}
