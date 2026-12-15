import { appPath, currentRoute, sharePagePath } from './paths'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Download, Link2, Map, Plus, Share2, X } from 'lucide-react'
import { austin, blankTrip, coverFor, images, lisbon, me, nyc, pastTrips, profileDefault, templates, tulum, type Person, type RSVP, type Template, type Trip } from './data'
import { ActivityScreen, confirmRemove, Itinerary, mapSheet, SingleInput, type OpenSheet, type Notify, type PlannerProps } from './Planner'
import { Budget, Overview, Packing, People, PreviewTrip, Today, ToDos, openRsvp, type TripProps } from './TripViews'
import { Explore, exploreCover, Plans, ProfileForm, ProfileScreen, Recap, Rewind, Settings, TemplateScreen } from './Discovery'
import { Header, Nav, PlanningAccess, Sheet, dates, dayName, statusOf, timeLabel } from './ui'
import Home from './Home'
import { Emoji } from './Emoji'
import { travelPhotoPaths } from './travelPhotos'
import { itineraryStops } from './itineraryStops'
import { activityDuration } from './reservations'
import { CreateTrip } from './Create'
import { IdeasBoard } from './Ideas'
import { PhotoBoard, Playlist } from './TripExtras'
import { FormLocationField } from './LocationField'
import { DatesPanel, Stays, Travel } from './Logistics'
import { Recommended } from './Recommended'
import { travelerProfile, TravelerProfile } from './TravelerProfile'
import { TripPrompts } from './TripPrompts'
import { TripPlaces } from './TripPlaces'
import { isRemixable, monthLabel, remixItems } from './tripDetails'
import { packingSuggestions } from './planning'
import { useStored } from './storage'
import type { Session } from '@supabase/supabase-js'
import { AuthForm } from './Auth'
import { cloud, castCloudVote, submitCloudBallot, changeCloudTrip, loadTrips, saveCloudBudget, saveCloudProfile, sharedPayload, type CloudTrip } from './cloud'

const demo = !cloud
const publicOrigin = (import.meta.env.VITE_PUBLIC_ORIGIN || location.origin).replace(/\/$/, '')
const demoTrips = [nyc, austin, lisbon, ...pastTrips]
const validImage = (url: string) => Object.values(images).includes(url) || travelPhotoPaths.has(url)
function previewShape(trip: Trip, mode: 'join' | 'view') {
  const invited = mode === 'join'
  const cover = [...new Set([...trip.cover.filter(validImage), ...coverFor(trip.destination)])].slice(0, 3)
  return { name: trip.name, destination: trip.destination, type: trip.type,
    status: trip.status, planningMode: trip.planningMode === 'host' ? 'host' as const : 'collaborate' as const,
    start: trip.start, end: trip.end, length: trip.length, cover, icon: trip.icon,
    people: invited ? trip.people.map(({ initials, name, rsvp, role }) => ({ initials, name, rsvp, role })) : [],
    items: itineraryStops(trip).flatMap((item, position) => {
      if (item.day < 0 || item.day >= trip.length || (!invited && (item.source || !isRemixable(item)))) return []
      const { id, title, day, block, time, duration, kind } = item
      const privateLogistics = /^(stay|lodging|hotel)$/i.test(kind || '') || !!item.source
      return [{ id: item.source ? 'invite-logistics-' + position : id, title, day, block, time, duration, kind,
        address: privateLogistics ? undefined : item.address, area: privateLogistics ? undefined : item.area,
        notes: invited && !privateLogistics ? item.notes : undefined }]
    }),
  }
}
function readSnapshot(code: string, mode: 'join' | 'view', hash: string): Trip | undefined {
  try {
    if (!hash) return
    const encoded = hash.slice(1).replaceAll('-', '+').replaceAll('_', '/')
    const trip = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), character => character.charCodeAt(0)))) as Trip
    if (typeof trip.name !== 'string' || (trip.icon != null && (typeof trip.icon !== 'string' || trip.icon.length > 32)) || !Array.isArray(trip.cover) || !Array.isArray(trip.people) || !Array.isArray(trip.items) || !Number.isInteger(trip.length) || trip.length < 1 || trip.length > 60) return
    if (![trip.start, trip.end].every(date => typeof date === 'string' && (!date || /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date).toISOString().slice(0, 10) === date))) return
    if (typeof trip.destination !== 'string' || typeof trip.type !== 'string'
      || !['Confirmed', 'Planning', 'Idea', 'Completed', 'Happening', 'Cancelled'].includes(trip.status)
      || !trip.people.every(person => person && typeof person.name === 'string' && typeof person.initials === 'string'
        && ['confirmed', 'in', 'maybe', 'invited', 'out'].includes(person.rsvp) && (person.role == null || typeof person.role === 'string'))
      || !trip.items.every(item => item && Number.isInteger(item.day) && typeof item.title === 'string'
        && typeof item.id === 'string' && ['Morning', 'Midday', 'Afternoon', 'Evening', 'Late night'].includes(item.block)
        && [item.time, item.address, item.area, item.kind, item.notes].every(value => value == null || typeof value === 'string')
        && (item.duration == null || (Number.isFinite(item.duration) && item.duration >= 0)))) return
    const safe = previewShape({ ...blankTrip(code, trip.name), ...trip, stays: [], arrivals: [], departures: [], hiddenItineraryStops: [] }, mode)
    return { ...blankTrip(code, trip.name), ...safe, inviteCode: code }
  } catch { return undefined }
}
function makeSnapshot(trip: Trip, mode: 'join' | 'view') {
  const data = new TextEncoder().encode(JSON.stringify(previewShape(trip, mode)))
  return btoa(Array.from(data, byte => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function ShareLink({ url, title, note }: { url: string; title: string; note?: string }) {
  const [copied, setCopied] = useState<boolean>()
  const input = useRef<HTMLInputElement>(null)
  async function copy() {
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(url); setCopied(true); return } catch { /* Select the link for a manual copy. */ }
    }
    input.current?.focus()
    input.current?.select()
    try { setCopied(document.execCommand('copy')) } catch { setCopied(false) }
  }
  return <div className="form-stack">
    {note && <p className="muted">{note}</p>}
    <label>Link<input ref={input} readOnly value={url} onFocus={event => event.target.select()} /></label>
    <div className="button-row"><button className="primary" onClick={() => void copy()}>{copied ? <Check size={17} /> : <Link2 size={17} />} {copied ? 'Copied!' : 'Copy link'}</button>
    {!!navigator.share && <button className="btn-outline" onClick={() => void navigator.share({ title, url }).catch(() => {})}><Share2 size={17} /> Share</button>}</div>
    {copied !== undefined && <p role="status">{copied ? 'Link copied. It’s ready to paste into a message.' : 'The link is selected. Use your device’s Copy command.'}</p>}
  </div>
}
function shareDialog(open: OpenSheet, title: string, url: string, note?: string) {
  open(title, () => <ShareLink key={url} title={title} url={url} note={note} />)
}
function SharedPlan({ trip }: { trip: Trip }) {
  const stops = itineraryStops(trip)
  return <section className="stack" aria-label="Shared itinerary">
    <h2 className="interface-title">Itinerary</h2>
    {Array.from({ length: trip.length }, (_, day) => {
      const items = stops.filter(item => item.day === day)
      return <section className="card compact stack" key={day}><h3>{dayName(trip, day)}</h3>
        {items.map(item => <div className="rule shared-stop" key={item.id}>
          <strong>{item.title}</strong>
          <small>{[timeLabel(item.time) || item.block, activityDuration(item), item.area, item.address].filter(Boolean).join(' · ')}</small>
          {item.notes && <p className="pin-note">{item.notes}</p>}
        </div>)}
        {!items.length && <p className="muted">Nothing scheduled.</p>}
      </section>
    })}
  </section>
}

const titles: Record<string, string> = { ideas: 'Ideas', inspo: 'Ideas', recommended: 'Recommended', dates: 'Dates', stay: 'Stay', travel: 'Travel', budget: 'Trip budget', packing: 'Packing list', playlist: 'Playlist', photos: 'Photo board', today: 'Today’s plan' }

function normalizeDemoTrip(trip: Trip): Trip {
  if (trip.id === 'lisbon' && trip.name === 'Lisbon post-grad reunion' && trip.status === 'Idea') return { ...trip, name: lisbon.name, targetMonth: lisbon.targetMonth, planningBy: lisbon.planningBy }
  if (trip.id === 'nyc') return { ...trip, tags: trip.tags.join(',') === 'Food,Shopping,Culture' ? nyc.tags : trip.tags,
    polls: trip.polls.map(poll => poll.id === 'nyc-lunch' && poll.day === undefined ? { ...poll, kind: 'activity' as const, day: 1, time: '12:30' } : poll) }
  if (trip.id === 'austin') return { ...trip, arrivals: trip.arrivals?.map(entry => {
    const original = austin.arrivals?.find(seed => seed.person.name === entry.person.name && seed.route === entry.route && seed.time === entry.time)
    return original && !entry.id ? { ...original, ...entry } : entry
  }), polls: trip.polls.map(poll => poll.id === 'austin-dates' && !poll.multiple ? { ...poll, kind: 'dates' as const, multiple: true, choices: poll.choice === undefined ? [] : [poll.choice] } : poll) }
  const seed = pastTrips.find(entry => entry.id === trip.id)
  if (seed && !trip.items.length) return { ...trip, length: seed.length, items: seed.items, cover: seed.cover, people: seed.people }
  if (trip.id === 'tulum') return { ...trip, status: trip.status === 'Idea' ? 'Planning' as const : trip.status, planningMode: trip.planningMode || tulum.planningMode }
  return trip
}

export default function App() {
  const [path, setPath] = useState(() => currentRoute())
  const [hash, setHash] = useState(() => location.hash)
  const [trips, saveTrips] = useStored<Trip[]>('joliday-trips-v1', demoTrips)
  const [localProfile, saveLocalProfile] = useStored('joliday-profile-v1', profileDefault)
  const [session, setSession] = useState<Session | null>()
  const [cloudTrips, setCloudTrips] = useState<CloudTrip[]>([])
  const [declined, setDeclined] = useState<{ id: string; name: string }[]>([])
  const [cloudProfile, setCloudProfile] = useState<typeof profileDefault>()
  const [cloudState, setCloudState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attemptedRsvp, setAttemptedRsvp] = useState<string | undefined>(() => sessionStorage.getItem('joliday-pending-rsvp') || undefined)
  const [externalPreview, setExternalPreview] = useState<{ key: string; trip?: Trip; organizer?: string; count?: number; failed?: boolean }>()
  const profile = demo ? localProfile : cloudProfile || { ...profileDefault, name: typeof session?.user.user_metadata.full_name === 'string' ? session.user.user_metadata.full_name : 'Traveler', city: '', styles: [], since: String(new Date().getFullYear()) }
  const syncGeneration = useRef(0)
  const cloudUser = session?.user.id
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [personalPacking, savePersonalPacking] = useStored<Record<string, Trip['packing']>>('joliday-personal-packing', {})
  const [budgets, saveBudgets] = useStored<Record<string, string>>('joliday-private-budgets', {})
  const [response, saveResponse] = useStored<RSVP>('joliday-demo-invite', 'invited')
  const [sheet, setSheet] = useState<{ title: string; render: (close: () => void) => ReactNode }>()
  const [toast, setToast] = useState<{ message: string; undo?: () => void }>()
  const [create, setCreate] = useState<{ template?: Template; previous?: Trip; initialMode?: 'idea' | 'planning' }>()
  const [theme, setTheme] = useStored<'light' | 'dark'>('joliday-theme', 'light')
  const scroll = useRef<HTMLElement>(null)
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const createFrom = useRef('/')
  const person: Person = { ...me, initials: profile.name.trim().split(/\s+/).slice(0, 2).map(value => value[0]).join('').toUpperCase() || 'JL', city: profile.city }
  const say: Notify = (message, undo) => {
    clearTimeout(timeout.current); setToast({ message, undo })
    timeout.current = setTimeout(() => setToast(undefined), undo ? 6500 : 3900)
  }
  const open: OpenSheet = (title, render) => setSheet({ title, render })
  const close = () => setSheet(undefined)
  const go = (target: string, replace = false) => {
    const share = /^\/(join|shared)\/([a-z0-9-]+)(#.*)?$/i.exec(target)
    const url = share ? sharePagePath(share[1] === 'join' ? 'join' : 'shared', share[2]) + (share[3] || '') : appPath(target)
    if (location.pathname + location.search + location.hash !== url) {
      if (replace) history.replaceState(history.state, '', url)
      else history.pushState({ jolidayPrevious: true }, '', url)
    }
    setPath(currentRoute()); setHash(location.hash); close(); setCreate(undefined); scroll.current?.scrollTo({ top: 0 })
  }
  const backFrom = (fallback: string) => {
    if (history.state?.jolidayPrevious) history.back()
    else go(fallback)
  }
  useEffect(() => {
    const pop = () => { setPath(currentRoute()); setHash(location.hash); setCreate(undefined); close(); scroll.current?.scrollTo({ top: 0 }) }
    const limited = () => say('Browser storage is full. Remove a large photo and try again.')
    const hashChanged = () => setHash(location.hash)
    addEventListener('hashchange', hashChanged); addEventListener('popstate', pop); addEventListener('joliday-storage-error', limited)
    return () => { removeEventListener('hashchange', hashChanged); removeEventListener('popstate', pop); removeEventListener('joliday-storage-error', limited); clearTimeout(timeout.current) }
  }, [])

  useEffect(() => {
    if (!cloud) return
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_event, session) => setSession(session))
    return () => subscription.unsubscribe()
  }, [])
  async function refreshCloud(userId: string) {
    const generation = ++syncGeneration.current
    const [next, declinedTrips] = await Promise.all([loadTrips(userId), cloud!.rpc('list_declined_trip_rsvps')])
    if (generation === syncGeneration.current) { setCloudTrips(next); setDeclined(declinedTrips.data || []); setCloudState('ready') }
  }
  function cloudError(error: unknown) {
    const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Couldn’t save those changes. Try again.'
    say(message)
  }
  useEffect(() => {
    const client = cloud
    if (!client || !cloudUser) { setCloudTrips([]); setDeclined([]); setCloudProfile(undefined); return }
    let alive = true
    let debounce: ReturnType<typeof setTimeout> | undefined
    setCloudState('loading')
    const load = () => void refreshCloud(cloudUser).catch(error => { if (alive) { setCloudState('error'); cloudError(error) } })
    const refresh = () => { clearTimeout(debounce); debounce = setTimeout(load, 180) }
    load()
    void client.from('profiles').select('data').eq('user_id', cloudUser).maybeSingle().then(result => {
      if (alive && result.data) setCloudProfile(result.data.data as typeof profileDefault)
    })
    const events = client.channel('joliday-trip-changes-' + cloudUser)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'availability' }, refresh).subscribe()
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => { alive = false; ++syncGeneration.current; clearTimeout(debounce); void client.removeChannel(events); window.removeEventListener('focus', onFocus) }
  }, [cloudUser])
  useEffect(() => {
    if (!cloud || !/^\/(join|shared)\/[a-f0-9-]{36}$/i.test(path)) return
    let alive = true
    const [, kind, code] = path.split('/')
    void cloud.rpc('preview_trip', { code, itinerary: kind === 'shared' }).then(({ data, error }) => {
      if (!alive) return
      if (error) { setExternalPreview({ key: path, failed: true }); return }
      if (!data) { setExternalPreview({ key: path }); return }
      const trip: Trip = { ...blankTrip(data.id, data.name), ...data, inviteCode: undefined, people: [],
        cover: [...new Set([...(data.cover || []).filter(validImage), ...coverFor(data.destination || '')])].slice(0, 3) }
      setExternalPreview({ key: path, trip, organizer: data.organizer, count: data.count })
    })
    return () => { alive = false }
  }, [path])
  function saveProfile(next: typeof profileDefault) {
    if (demo) { saveLocalProfile(next); return }
    if (cloudUser) void saveCloudProfile(cloudUser, next).then(() => setCloudProfile(next), cloudError)
  }
  function startCreate(template?: Template, previous?: Trip, initialMode?: 'idea' | 'planning') {
    createFrom.current = path
    history.pushState({ jolidayPrevious: true }, '', appPath('/create'))
    setPath('/create'); setCreate({ template, previous, initialMode }); close(); scroll.current?.scrollTo({ top: 0 })
  }
  async function shareTrip(trip: Trip, mode: 'join' | 'view') {
    const kind = mode === 'join' ? 'join' : 'shared'
    const role = cloudTrips.find(entry => entry.trip.id === trip.id)?.meta.role
    if (cloud && cloudUser && (mode === 'join' || role === 'organizer' || role === 'co_organizer')) {
      try {
        await queue.current
        let code = trip.inviteCode
        if (mode === 'view') {
          const result = await cloud.rpc('set_itinerary_share', { tid: trip.id, enabled: true })
          if (result.error) throw result.error
          code = result.data
          void refreshCloud(cloudUser).catch(cloudError)
        }
        if (!code) throw new Error('The trip link could not be created. Try again.')
        shareDialog(open, mode === 'join' ? 'Invite friends' : 'Share itinerary', publicOrigin + sharePagePath(kind, code),
          mode === 'join' ? 'Anyone with the link can preview scheduled activities and activity notes before signing in to join.' : 'Share this link with a friend so they can view or remix the activity plan. Stay and travel details are omitted.')
      } catch (error) { cloudError(error) }
      return
    }
    const code = mode === 'join' ? trip.inviteCode || trip.id : trip.shareCode || trip.id
    const url = publicOrigin + sharePagePath(kind, code) + '#' + makeSnapshot(trip, mode)
    shareDialog(open, mode === 'join' ? 'Invite friends' : 'Share itinerary', url, mode === 'join'
      ? 'Anyone with the link can preview scheduled activities and activity notes. Copy the full link, and create a new one after editing the itinerary.'
      : 'Friends can view or remix this snapshot. Stay details, travel details, and booking notes are omitted.')
  }
  function updateTrip(id: string, change: (trip: Trip) => Trip) {
    if (cloudUser) {
      const localKey = cloudUser + ':' + id
      const remote = cloudTrips.find(entry => entry.trip.id === id)?.trip
      if (remote) {
        const local = personalPacking[localKey] || []
        const updated = change({ ...remote, packing: [...remote.packing, ...local] }).packing.filter(item => item.personal)
        if (JSON.stringify(updated) !== JSON.stringify(local)) savePersonalPacking(current => ({ ...current, [localKey]: updated }))
      }
      queue.current = queue.current.then(async () => {
        await changeCloudTrip(id, cloudUser, trip => change({ ...trip, packing: [...trip.packing, ...personalPacking[localKey] || []] }))
        await refreshCloud(cloudUser)
      }).catch(cloudError)
      return
    }
    saveTrips(current => current.some(trip => trip.id === id) ? current.map(trip => trip.id === id ? change(normalizeDemoTrip(trip)) : trip) : id === 'tulum'
      ? [...current, change({ ...tulum, people: [...tulum.people, { ...person, rsvp: response, role: undefined }] })] : current)
  }
  function setRsvpForTrip(id: string, rsvp: RSVP) {
    if (cloud && cloudUser) {
      queue.current = queue.current.then(async () => {
        const result = await cloud!.rpc('set_trip_rsvp', { tid: id, reply: rsvp })
        if (result.error) throw result.error
        await refreshCloud(cloudUser)
        if (rsvp === 'out') go('/')
        say('Response saved.')
      }).catch(cloudError)
      return
    }
    if (id === 'tulum') saveResponse(rsvp)
    updateTrip(id, trip => ({ ...trip, people: trip.people.map(member => member.name === 'You' ? { ...member, rsvp } : member) }))
    say('Response saved.')
  }
  const sourceTrips = demo ? trips.map(normalizeDemoTrip) : cloudTrips.map(({ trip }) => ({ ...trip, packing: [...trip.packing, ...personalPacking[cloudUser + ':' + trip.id] || []] }))
  const visible = sourceTrips.filter(trip => !trip.archived).map(trip => ({ ...trip, people: trip.people.map(member => member.name === 'You' ? { ...member, initials: person.initials, city: member.city || person.city, photo: profile.photo, styles: profile.styles, timezone: profile.timezone } :
    demo ? { ...member, styles: travelerProfile(member, [], true).styles } : member) }))
  const all = demo && response !== 'out' && !visible.some(trip => trip.id === 'tulum') ? [...visible, { ...tulum, people: [...tulum.people, { ...person, rsvp: response, role: undefined }] }] : visible
  function showTraveler(member: Person) {
    if (member.name === 'You') { go('/you'); return }
    const details = travelerProfile(member, visible, demo)
    open(member.name, () => <TravelerProfile person={details} />)
  }
  const [base, id, section, , dayIndex] = path.split('/').filter(Boolean)
  const routeTrip = all.find(trip => trip.id === id)
  const recap = base === 'trip' && (section === 'recap' || section === 'story')
  const story = recap && section === 'story' && !!routeTrip?.photos?.length
  const active = base === 'plans' || base === 'calendar' ? '/plans' : base === 'world' ? '/world' : (base === 'you' || base === 'rewind') ? '/you' : '/'
  const privateTestRoute = import.meta.env.DEV && import.meta.env.VITE_ENABLE_PRIVATE_GUATEMALA_TEST === 'true'
    && demo && path === '/private-test/guatemala-2027'
  const [privateTemplate, setPrivateTemplate] = useState<Template>()
  const [privateTemplateError, setPrivateTemplateError] = useState(false)
  useEffect(() => {
    if (import.meta.env.DEV && privateTestRoute) {
      void import('./guatemala2027').then(module => setPrivateTemplate(module.guatemala2027), () => setPrivateTemplateError(true))
    }
  }, [privateTestRoute])
  const selectedTemplate = templates.find(template => template.id === id)

  async function saveTrip(initial: Trip, budget: string) {
    const trip = { ...initial }
    if (trip.status !== 'Idea') trip.packing = [...trip.packing, ...packingSuggestions(trip, sourceTrips)]
    if (cloud && cloudUser) {
      try {
        const result = await cloud.rpc('create_trip', { tid: trip.id, payload: sharedPayload(trip), display_name: profile.name, city: profile.city })
        if (result.error) throw result.error
        const personal = trip.packing.filter(item => item.personal)
        if (personal.length) savePersonalPacking(current => ({ ...current, [cloudUser + ':' + trip.id]: personal }))
        if (budget) await saveCloudBudget(trip.id, cloudUser, budget).catch(cloudError)
        await refreshCloud(cloudUser)
      } catch (error) { cloudError(error); return }
    } else {
      saveTrips(current => [...current, trip])
      if (budget) saveBudgets(current => ({ ...current, [trip.id]: budget }))
    }
    go(trip.status === 'Idea' ? '/saved-ideas' : '/trip/' + trip.id + (trip.items.length ? '/plan' : ''), true); say(trip.status === 'Idea' ? 'Trip idea saved.' : 'Trip created.')
  }
  function remix(trip: Trip) {
    if (cloud && !cloudUser) { open('Sign in to remix', () => <AuthForm />); return }
    const destination = trip.destination || trip.name
    startCreate({ id: trip.id, destination, title: trip.name + ' remix', cover: trip.cover.filter(validImage).length === 3 ? trip.cover : nyc.cover,
      length: trip.length, summary: '', budget: '', season: '', group: '', tags: trip.tags, items: remixItems(trip.items) }, undefined, 'planning')
  }
  function joinFromLink() {
    open('Join a trip', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault()
      const value = String(new FormData(event.currentTarget).get('invite') || '').trim()
      try {
        const url = new URL(value, location.origin)
        const route = currentRoute(url.pathname, url.search)
        if (![location.origin, publicOrigin].includes(url.origin) || !/^\/join\/[a-z0-9-]+$/i.test(route)) throw new Error()
        close(); go(route + url.hash)
      } catch { say('Paste a Joliday invitation link.') }
    }}><label>Invite link<input name="invite" type="url" required /></label><button className="primary">Open invite</button></form>)
  }
  let page: ReactNode
  if (!demo && base !== 'join' && base !== 'shared' && !session) {
    page = <div className="screen"><Header title="Joliday" large />{session === undefined ? <p className="muted">Loading Joliday…</p> : <AuthForm title="Sign in to Joliday" />}</div>
  } else if (!demo && session && cloudState !== 'ready' && base !== 'join' && base !== 'shared') {
    page = <div className="screen"><Header title="Your trips" large />{cloudState === 'loading' ? <p className="muted">Loading your trips…</p> : <button className="primary" onClick={() => { setCloudState('loading'); void refreshCloud(session.user.id).catch(error => { setCloudState('error'); cloudError(error) }) }}>Retry loading trips</button>}</div>
  } else if (base === 'create') {
    page = <CreateTrip template={create?.template} previous={create?.previous} initialMode={create?.initialMode} person={person} join={joinFromLink} close={() => backFrom(createFrom.current)} save={saveTrip} />
  } else if (!base || base === 'saved-ideas') {
    page = <Home trips={demo && response === 'invited' ? visible : all} person={person} photo={profile.photo} prompts={<TripPrompts trips={visible} go={go} owner={cloudUser} />} ideasOnly={base === 'saved-ideas'} demo={demo} declined={demo ? visible.filter(trip => trip.people.some(member => member.name === 'You' && member.rsvp === 'out')).concat(response === 'out' && !visible.some(trip => trip.id === 'tulum') ? [tulum] : []) : declined} revise={tripId => openRsvp(open, 'Can’t make it', value => setRsvpForTrip(tripId, value))} pending={demo && response === 'invited'} respond={rsvp => { saveResponse(rsvp); say(rsvp === 'in' ? 'You’re in!' : rsvp === 'maybe' ? 'Marked as maybe.' : 'Response saved.') }} go={go} create={() => startCreate()} />
  } else if (base === 'plans' || base === 'calendar') {
    page = <Plans trips={all.filter(trip => !trip.people.some(member => member.name === 'You' && member.rsvp === 'out'))} go={go} open={open} demo={demo} />
  } else if (privateTestRoute) {
    page = privateTemplate ? <div className="screen stack">
      <Header title={privateTemplate.title} subtitle="Personal test trip" back={() => go('/')} />
      <p>Create a copy in this browser to test your itinerary.</p>
      <button className="primary left" onClick={() => startCreate(privateTemplate, undefined, 'planning')}>Create personal test trip</button>
    </div> : <div className="screen"><Header title={privateTemplateError ? 'Personal test trip unavailable' : 'Opening personal test trip…'} back={() => go('/')} /></div>
  } else if (base === 'world' && !id) {
    page = <Explore go={go} profile={profile} trips={visible} />
  } else if (base === 'world' && selectedTemplate) {
    const available = remixItems(selectedTemplate.items)
    const template = { ...selectedTemplate, cover: exploreCover(selectedTemplate, visible) }
    page = <TemplateScreen template={template} city={profile.city} go={go} use={() => startCreate(template, undefined, 'planning')}
      saveIdea={() => startCreate(template, undefined, 'idea')} suggest={() => open('Add activities to a trip', finish => <form className="form-stack" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const target = String(form.get('trip') || '')
        const selections = new Set(form.getAll('activity'))
        if (!target || !selections.size) { say('Choose a trip and at least one activity.'); return }
        const activities = available.filter(item => selections.has(item.id))
        updateTrip(target, trip => {
          const titles = new Set(trip.items.map(item => item.title.toLowerCase()))
          return { ...trip, items: [...trip.items, ...activities.filter(item => !titles.has(item.title.toLowerCase())).map(item => ({ ...item, day: -1 }))] }
        })
        finish(); go('/trip/' + target + '/ideas'); say('Selected activities added to Ideas.')
      }}><label>Trip<select aria-label="Trip" name="trip" required><option value="">Choose a trip</option>{visible.filter(trip => ['Planning', 'Confirmed', 'Happening'].includes(statusOf(trip))).map(trip => <option key={trip.id} value={trip.id}>{trip.name}</option>)}</select></label>
      <p>Choose the activities you’d like to save as ideas.</p>
      {available.map(item => <label className="checkbox" key={item.id}><input type="checkbox" name="activity" value={item.id} /> {item.title}</label>)}
      <button className="primary">Add selected activities</button></form>)} />
  } else if (base === 'rewind') {
    page = <Rewind trips={visible} go={go} notify={say} showTraveler={showTraveler} />
  } else if (base === 'you') {
    page = id !== 'settings' ? <ProfileScreen profile={profile} person={person} trips={visible} go={go} demo={demo} showTraveler={showTraveler} /> : <Settings profile={profile} save={saveProfile} go={go} open={open} account={
      <><section className="card compact stack"><h3>Display</h3><button className="btn-outline left" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? 'Dark mode' : 'Light mode'}</button></section>
      <section className="card compact stack"><h3>Privacy</h3><label className="checkbox"><input type="checkbox" checked={!!profile.shareTravelProfile} onChange={event => saveProfile({ ...profile, shareTravelProfile: event.target.checked })} /> Share your travel profile with trip members</label>
      <button className="btn-outline left" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ profile, trips: sourceTrips, privateBudgets: demo ? budgets : Object.fromEntries(cloudTrips.map(({ trip, meta }) => [trip.id, meta.budget])) }, null, 2)], { type: 'application/json' }))
        Object.assign(document.createElement('a'), { href: url, download: 'joliday-data.json' }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
      }}><Download size={17} /> Export my data</button></section><section className="card compact stack"><h3>Account</h3>{demo ? <div className="stack"><p className="muted">Demo changes are saved in this browser.</p>
        <button className="text-button left" onClick={() => open('Delete demo data?', () => <div className="stack"><p>This permanently clears the trips, photos, and preferences you saved in this browser.</p><button className="primary" onClick={() => {
          for (const key of Object.keys(localStorage).filter(key => key.startsWith('joliday-'))) localStorage.removeItem(key)
          location.assign(appPath('/'))
        }}>Delete demo data</button></div>)}>Delete demo data</button></div> : <div className="button-row"><button className="btn-outline" onClick={() => { void cloud?.auth.signOut().then(() => go('/')) }}>Sign out</button><button className="text-button" onClick={() => open('Delete your account?', finish => <div className="stack"><p>This permanently removes your account and trips you organize.</p><button className="primary" onClick={() => {
        void cloud?.rpc('delete_my_account').then(result => { if (result.error) { cloudError(result.error); return }; void cloud?.auth.signOut({ scope: 'local' }); finish(); go('/'); say('Account deleted.') })
      }}>Permanently delete account</button></div>)}>Delete account</button></div>}</section></>
    } />
  } else if (base === 'shared' || base === 'join') {
    const remotePreview = externalPreview?.key === path ? externalPreview : undefined
    const localSnapshot = demo || base === 'shared' ? readSnapshot(id, base === 'join' ? 'join' : 'view', hash) : undefined
    const cached = all.find(trip => (base === 'join' ? trip.inviteCode : trip.shareCode) === id)
    const preview = localSnapshot || remotePreview?.trip || (cached ? { ...blankTrip(cached.id, cached.name), ...previewShape(cached, base === 'join' ? 'join' : 'view') } : undefined)
    const travelerCount = remotePreview?.count ?? preview?.people.filter(member => member.rsvp !== 'out').length ?? 0
    const organizer = remotePreview?.organizer || preview?.people.find(member => member.role === 'Organizer')?.name
    page = <div className="screen">{preview ? <><Header title={preview.name} subtitle={base === 'join' ? 'You’re invited' : 'Shared itinerary'} back={() => go('/')} /><PreviewTrip trip={preview} />
      {base === 'join' && cloud && cloudUser && !cloudProfile ? <ProfileForm profile={{ ...profile, name: profile.name === 'Traveler' ? '' : profile.name }} save={saveProfile} /> : base === 'join' && cloud && !cloudUser && attemptedRsvp?.startsWith(id + ':') ? <AuthForm title="Sign in to respond" /> : base === 'join' ? <>
        <p className="muted">{organizer && organizer !== 'You' ? organizer : 'A friend'} invited you · {travelerCount} {travelerCount === 1 ? 'traveler' : 'travelers'}</p>
        <div className="button-row">{([['in', 'Going'], ['maybe', 'Tentative'], ['out', 'Can’t make it']] as const).map(([rsvp, label]) => <button key={rsvp} className={rsvp === 'in' ? 'primary' : 'btn-outline'} onClick={() => {
          if (cloud && !cloudUser) { const pending = id + ':' + rsvp; sessionStorage.setItem('joliday-pending-rsvp', pending); setAttemptedRsvp(pending); return }
          open('Your response', finish => <form className="form-stack" onSubmit={event => {
          event.preventDefault(); const form = new FormData(event.currentTarget); const name = String(form.get('name')).trim(); const city = String(form.get('city')).trim()
          if (!name) return
          if (cloud && cloudUser) {
            void Promise.resolve(cloud.rpc('join_trip', { code: id, reply: rsvp, name, city })).then(async result => {
              if (result.error) throw result.error
              await refreshCloud(cloudUser)
              sessionStorage.removeItem('joliday-pending-rsvp'); setAttemptedRsvp(undefined)
              finish(); go(rsvp === 'out' ? '/' : '/trip/' + result.data + '/plan/day/0'); say('Response saved.')
            }).catch(cloudError)
            return
          }
          const guest: Person = { name: 'You', initials: name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(), rsvp, city }
          if (rsvp !== 'out') saveLocalProfile({ ...profile, name, city })
          saveTrips(current => {
            const existing = current.find(trip => trip.id === preview.id)
            if (existing?.people.some(member => member.name === 'You' && member.role === 'Organizer')) return current
            if (!existing && rsvp === 'out') return current
            const incomingIds = preview.items.map(item => item.id)
            const imported = new Set([...(existing?.inviteSnapshotItemIds || []), ...incomingIds])
            const joined: Trip = { ...preview, ...existing,
              status: existing?.status || 'Planning',
              items: [...preview.items, ...(existing?.items || []).filter(item => !imported.has(item.id))],
              inviteSnapshotItemIds: incomingIds,
              people: [...preview.people.map(person => person.name === 'You' ? { ...person, name: 'Organizer' } : person), guest],
            }
            return existing ? current.map(trip => trip.id === joined.id ? joined : trip) : [...current, joined]
          })
          finish(); go(rsvp === 'out' ? '/' : '/trip/' + preview.id + '/plan/day/0'); say('Response saved in this browser.')
        }}><label>Your name<input name="name" required maxLength={80} defaultValue={cloudUser && profile.name !== 'Traveler' ? profile.name : ''} /></label><FormLocationField label="Departure city" mode="city" name="city" initial={cloudUser ? profile.city : ''} />{!cloudUser && <label className="checkbox"><input type="checkbox" required /> I’m 18 or older</label>}<button className="primary">Save response</button></form>)
        }}>{label}</button>)}</div>
      </> : <div className="button-row"><button className="btn-outline" onClick={() => mapSheet(open, preview)}><Map size={18} /> Itinerary map</button><button className="primary" onClick={() => remix(preview)}>Remix itinerary</button></div>}
      <SharedPlan trip={preview} />
    </> : <>
      <Header title={cloud && !remotePreview && /^[a-f0-9-]{36}$/i.test(id) ? 'Opening trip…' : 'Link unavailable'} back={() => go('/')} />
      {remotePreview?.failed ? <div className="stack">
        <p>Couldn’t load the trip. Check your connection and try again.</p>
        <button className="btn-outline left" onClick={() => location.reload()}>Try again</button>
      </div> : demo ? <p>Ask the organizer to copy and resend the full link from Joliday.</p>
        : (remotePreview || !/^[a-f0-9-]{36}$/i.test(id)) && <p>This invitation or itinerary link is incomplete or expired.</p>}
    </>}</div>
  } else if ((base === 'trip' || base === 'activity') && routeTrip) {
    const trip = routeTrip
    const meta = cloudTrips.find(entry => entry.trip.id === id)?.meta
    const role = demo ? trip.people.find(member => member.name === 'You')?.role : meta?.role
    const isInitiator = role === 'Organizer' || role === 'organizer'
    const isOrganizer = isInitiator || role === 'Co-organizer' || role === 'co_organizer'
    const canEdit = trip.planningMode !== 'host' || isOrganizer
    const planner: PlannerProps = { trip, canEdit, shortcutOwner: cloudUser, change: change => updateTrip(trip.id, change), open, notify: say, go,
      budget: demo ? budgets[trip.id] || '' : meta?.budget || '', budgetBand: meta?.band,
      ballot: cloudUser ? (poll, options) => { void submitCloudBallot(trip.id, poll, options).then(() => refreshCloud(cloudUser)).catch(cloudError) } : undefined,
      vote: cloudUser ? (poll, index) => { void castCloudVote(trip.id, poll, index).then(() => refreshCloud(cloudUser)).catch(cloudError) } : undefined }
    const props: TripProps = { ...planner, showTraveler, isOrganizer, isInitiator, setRsvp: value => setRsvpForTrip(trip.id, value),
      setHost: (member, enabled) => {
        if (!isInitiator) return
        if (cloud && cloudUser && member.id) {
          void Promise.resolve(cloud.rpc('set_trip_host', { tid: trip.id, member: member.id, enabled })).then(result => {
            if (result.error) throw result.error
            return refreshCloud(cloudUser)
          }).then(() => say(enabled ? 'Host added.' : 'Host removed.')).catch(cloudError)
        } else {
          updateTrip(trip.id, current => ({ ...current, people: current.people.map(person => person.name === member.name ? { ...person, role: enabled ? 'Co-organizer' : 'Member' } : person) }))
          say(enabled ? 'Host added.' : 'Host removed.')
        }
      },
      saveBudget: value => {
        if (cloudUser) { void saveCloudBudget(trip.id, cloudUser, value).then(() => refreshCloud(cloudUser)).then(() => say('Private budget saved.')).catch(cloudError); return }
        saveBudgets(current => ({ ...current, [trip.id]: value })); say('Private budget saved.')
      }, profileCity: profile.city, share: mode => shareTrip(trip, mode) }
    const route = '/trip/' + trip.id
    if (recap) {
      page = !['Idea', 'Cancelled'].includes(statusOf(trip)) || trip.photos?.length
        ? <Recap key={trip.id} trip={trip} owner={cloudUser} story={story && !!trip.photos?.length} go={go} back={() => backFrom(story ? route + '/recap' : route)} notify={say} next={() => startCreate(undefined, trip)}
          share={() => void shareTrip(trip, 'view')} remix={() => remix(trip)} />
        : <div className="screen"><Header title="Trip recap" back={() => backFrom(route)} /><p>Your recap will be ready after the trip.</p></div>
    } else if (base === 'activity') {
      const item = trip.items.find(item => item.id === section)
      const back = () => backFrom(route + '/plan/day/' + Math.max(0, item?.day ?? 0))
      page = <div className="screen"><Header title={item?.title || 'Activity unavailable'} subtitle={trip.name} back={back} action={item ? <button className="icon-button" aria-label="Share activity" onClick={() => shareDialog(open, 'Share activity', location.href)}> <Share2 /></button> : undefined} />
        {item && <><ActivityScreen {...planner} readOnly={!canEdit && item.day >= 0} item={item} />{(canEdit || item.day < 0) && <button className="text-button" onClick={() => confirmRemove(open, trip, planner.change, say, [item.id], back)}>Remove activity</button>}</>}
      </div>
    } else if (section === 'places') {
      page = <TripPlaces trip={trip} back={() => backFrom(route)} />
    } else if (section && titles[section]) {
      page = <div className="screen"><Header title={titles[section]} subtitle={trip.name} back={() => backFrom(route + (['dates', 'stay', 'travel'].includes(section) ? '' : '/plan'))} />
        {(section === 'ideas' || section === 'inspo') && <IdeasBoard key={trip.id} {...planner} preferredDay={dayIndex != null && /^\d+$/.test(dayIndex) && Number(dayIndex) < trip.length ? Number(dayIndex) : undefined} />}{section === 'packing' && <Packing {...planner} history={sourceTrips} />}
        {section === 'recommended' && <Recommended {...planner} />}
        {section === 'playlist' && <Playlist {...planner} />}{section === 'photos' && <PhotoBoard {...planner} />}
        {section === 'budget' && <Budget {...props} />}{section === 'today' && <Today {...planner} />}
        {section === 'dates' && <DatesPanel {...props} city={profile.city} />}
        {section === 'stay' && <Stays {...planner} canEdit={isOrganizer} />}
        {section === 'travel' && <Travel {...planner} city={profile.city}
          editEstimate={isOrganizer ? () => open('Flight estimate', close =>
            <SingleInput label="Estimated roundtrip price per person" initial={trip.flightBudget} submitLabel="Save estimate" submit={flightBudget => {
              updateTrip(trip.id, current => ({ ...current, flightBudget })); close(); say('Flight estimate saved.')
            }} />) : undefined} />}
      </div>
    } else {
      const tabs = [['Overview', ''], ['Itinerary', '/plan'], ['To-Dos', '/votes'], ['People', '/people']]
      const current = section === 'arrivals' || section === 'departures' ? 'people' : section || ''
      const attending = trip.people.filter(member => ['in', 'confirmed'].includes(member.rsvp)).length
      page = <div className="screen trip-screen">
        <Header title={trip.name} subtitle={statusOf(trip) === 'Idea' ? monthLabel(trip.targetMonth) || 'Saved for later' : dates(trip) + ', ' + (attending) + ' going'} back={() => backFrom(current ? route : '/')}
          action={<>{trip.icon && <span className="trip-header-emoji"><Emoji value={trip.icon} /></span>}<button className="icon-button" aria-label={current ? 'Open itinerary map' : 'Open trip places'} onClick={() => current ? mapSheet(open, trip) : go(route + '/places')}><Map /></button></>} />
        <div className="trip-tabs" aria-label="Trip navigation">{tabs.map(([label, suffix]) => <button key={label} aria-current={suffix.slice(1) === current ? 'page' : undefined} onClick={() => go(route + suffix)}>{label}</button>)}</div>
        <PlanningAccess mode={trip.planningMode} onChange={isOrganizer ? mode => updateTrip(trip.id, current =>
          current.planningMode === mode ? current : { ...current, planningMode: mode }) : undefined} />
        {current === 'plan' ? <Itinerary key={trip.id + (dayIndex ?? '')} {...planner} initialDay={dayIndex != null && Number.isInteger(Number(dayIndex)) && Number(dayIndex) >= -1 && Number(dayIndex) < trip.length ? Number(dayIndex) : undefined} />
          : current === 'votes' ? <ToDos {...props} /> : current === 'people' ? <People key={trip.id + section} {...props} /> : <Overview {...props} />}
      </div>
    }
  } else {
    page = <div className="screen"><Header title="Page unavailable" back={() => go('/')} /><p>Open your trips or explore a template.</p><button className="primary" onClick={() => go('/')}>Back to Home</button></div>
  }
  return <div className="app-shell" data-theme={theme}>
    <main className="app-content" ref={scroll}>{page}</main>
    {(demo || session) && !story && base !== 'create' && base !== 'join' && base !== 'shared' && <Nav active={active} go={go} add={() => startCreate()} />}
    {sheet && <Sheet key={sheet.title} title={sheet.title} close={close}>{sheet.render(close)}</Sheet>}
    {toast && <div className="toast" role="status"><Check size={18} /><span>{toast.message}</span>{toast.undo && <button onClick={() => { toast.undo?.(); setToast(undefined) }}>Undo</button>}<button aria-label="Dismiss notification" onClick={() => setToast(undefined)}><X size={16} /></button></div>}
  </div>
}
