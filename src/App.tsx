import { appPath, currentRoute } from './paths'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, Download, Link2, Map, Plus, Share2, X } from 'lucide-react'
import { austin, blankTrip, images, lisbon, me, nyc, pastTrips, profileDefault, templates, tulum, type Person, type RSVP, type Template, type Trip } from './data'
import { ActivityScreen, Itinerary, mapSheet, patchPoll, type OpenSheet, type Notify, type PlannerProps } from './Planner'
import { Arrivals, Budget, Overview, Packing, People, PreviewTrip, Today, Votes, type TripProps } from './TripViews'
import { Explore, Plans, ProfileScreen, Recap, TemplateScreen } from './Discovery'
import { Header, Nav, Sheet, StatusBar, dates, statusOf } from './ui'
import Home from './Home'
import { CreateTrip } from './Create'
import { IdeasBoard } from './Ideas'
import { packingSuggestions, starterItinerary } from './planning'
import { useStored } from './storage'
import type { Session } from '@supabase/supabase-js'
import { AuthForm } from './Auth'
import { cloud, castCloudVote, changeCloudTrip, loadTrips, markCloudAvailability, saveCloudBudget, saveCloudProfile, sharedPayload, type CloudTrip } from './cloud'

const demo = !cloud
const demoTrips = [nyc, austin, lisbon, ...pastTrips]
const validImage = (url: string) => Object.values(images).includes(url)
function previewShape(trip: Trip, details: boolean): Trip {
  const cover = trip.cover.filter(validImage)
  return { ...blankTrip(trip.id, trip.name), inviteCode: undefined, destination: trip.destination, type: trip.type,
    status: trip.status, start: trip.start, end: trip.end, length: trip.length, cover: cover.length === 3 ? cover : nyc.cover,
    people: trip.people.map(person => ({ initials: person.initials, name: person.name, rsvp: person.rsvp, role: person.role })),
    items: details ? trip.items.filter(item => item.day >= 0).map(item => ({ id: item.id, title: item.title, day: item.day, block: item.block, time: item.time, address: item.address, area: item.area, duration: item.duration, kind: item.kind })) : [],
  }
}
function readSnapshot(code: string): Trip | undefined {
  try {
    const data = location.hash.slice(1)
    if (!data) return
    const trip = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(data), character => character.charCodeAt(0)))) as Trip
    if (typeof trip.name !== 'string' || !Array.isArray(trip.cover) || !Array.isArray(trip.people) || !Array.isArray(trip.items) || !Number.isInteger(trip.length) || trip.length < 1 || trip.length > 60) return
    if (![trip.start, trip.end].every(date => typeof date === 'string' && (!date || /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(Date.parse(date))))) return
    if (typeof trip.destination !== 'string' || typeof trip.type !== 'string'
      || !['Confirmed', 'Planning', 'Idea', 'Completed', 'Happening', 'Cancelled'].includes(trip.status)
      || !trip.people.every(person => person && typeof person.name === 'string' && typeof person.initials === 'string'
        && ['confirmed', 'in', 'maybe', 'invited', 'out'].includes(person.rsvp) && (person.role == null || typeof person.role === 'string'))
      || !trip.items.every(item => item && Number.isInteger(item.day) && typeof item.title === 'string'
        && typeof item.id === 'string' && ['Morning', 'Midday', 'Afternoon', 'Evening', 'Late night'].includes(item.block)
        && [item.time, item.address, item.area, item.kind].every(value => value == null || typeof value === 'string'))) return
    return { ...previewShape(trip, true), id: code }
  } catch { return undefined }
}
function makeSnapshot(trip: Trip, details: boolean) {
  const data = new TextEncoder().encode(JSON.stringify(previewShape(trip, details)))
  return btoa(Array.from(data, byte => String.fromCharCode(byte)).join(''))
}
function shareDialog(open: OpenSheet, notify: Notify, title: string, url: string, note?: string) {
  open(title, () => <div className="form-stack">
    {note && <p className="muted">{note}</p>}
    <label>Link<input readOnly value={url} onFocus={event => event.target.select()} /></label>
    <div className="button-row"><button className="primary" onClick={() => void navigator.clipboard.writeText(url).then(() => notify('Link copied.'), () => notify('Select and copy the link above.'))}><Link2 size={17} /> Copy link</button>
    {!!navigator.share && <button className="btn-outline" onClick={() => void navigator.share({ title, url }).catch(() => {})}><Share2 size={17} /> Share</button>}</div>
  </div>)
}
const titles: Record<string, string> = { ideas: 'Ideas board', inspo: 'Ideas board', budget: 'Trip budget', packing: 'Packing list', today: 'Today’s plan' }

export default function App() {
  const [path, setPath] = useState(currentRoute)
  const [trips, saveTrips] = useStored<Trip[]>('joliday-trips-v1', demoTrips)
  const [localProfile, saveLocalProfile] = useStored('joliday-profile-v1', profileDefault)
  const [session, setSession] = useState<Session | null>()
  const [cloudTrips, setCloudTrips] = useState<CloudTrip[]>([])
  const [cloudProfile, setCloudProfile] = useState<typeof profileDefault>()
  const [cloudState, setCloudState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attemptedRsvp, setAttemptedRsvp] = useState<string | undefined>(() => sessionStorage.getItem('joliday-pending-rsvp') || undefined)
  const [externalPreview, setExternalPreview] = useState<{ key: string; trip?: Trip; organizer?: string; count?: number }>()
  const profile = demo ? localProfile : cloudProfile || { ...profileDefault, name: typeof session?.user.user_metadata.full_name === 'string' ? session.user.user_metadata.full_name : 'Traveler', city: '', styles: [], since: String(new Date().getFullYear()) }
  const syncGeneration = useRef(0)
  const cloudUser = session?.user.id
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [personalPacking, savePersonalPacking] = useStored<Record<string, Trip['packing']>>('joliday-personal-packing', {})
  const [budgets, saveBudgets] = useStored<Record<string, string>>('joliday-private-budgets', {})
  const [response, saveResponse] = useStored<RSVP>('joliday-demo-invite', 'invited')
  const [sheet, setSheet] = useState<{ title: string; render: (close: () => void) => ReactNode }>()
  const [toast, setToast] = useState<{ message: string; undo?: () => void }>()
  const [create, setCreate] = useState<{ template?: Template; previous?: Trip }>()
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
  const go = (target: string) => {
    const url = appPath(target)
    if (location.pathname + location.hash !== url) history.pushState({}, '', url)
    setPath(currentRoute()); close(); setCreate(undefined); scroll.current?.scrollTo({ top: 0 })
  }
  useEffect(() => {
    const pop = () => { setPath(currentRoute()); setCreate(undefined); close(); scroll.current?.scrollTo({ top: 0 }) }
    const limited = () => say('Browser storage is full. Remove a large photo and try again.')
    addEventListener('popstate', pop); addEventListener('joliday-storage-error', limited)
    return () => { removeEventListener('popstate', pop); removeEventListener('joliday-storage-error', limited); clearTimeout(timeout.current) }
  }, [])

  useEffect(() => {
    if (!cloud) return
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_event, session) => setSession(session))
    return () => subscription.unsubscribe()
  }, [])
  async function refreshCloud(userId: string) {
    const generation = ++syncGeneration.current
    const next = await loadTrips(userId)
    if (generation === syncGeneration.current) { setCloudTrips(next); setCloudState('ready') }
  }
  function cloudError(error: unknown) {
    const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Couldn’t save those changes. Try again.'
    say(message)
  }
  useEffect(() => {
    const client = cloud
    if (!client || !cloudUser) { setCloudTrips([]); setCloudProfile(undefined); return }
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
    if (!cloud || location.hash || !/^\/(join|shared)\/[a-f0-9-]{36}$/i.test(path)) return
    let alive = true
    const [, kind, code] = path.split('/')
    void cloud.rpc('preview_trip', { code, itinerary: kind === 'shared' }).then(({ data }) => {
      if (!alive) return
      if (!data) { setExternalPreview({ key: path }); return }
      const trip = { ...blankTrip(data.id, data.name), ...data, inviteCode: undefined, people: [], items: data.items }
      setExternalPreview({ key: path, trip, organizer: data.organizer, count: data.count })
    })
    return () => { alive = false }
  }, [path])
  function saveProfile(next: typeof profileDefault) {
    if (demo) { saveLocalProfile(next); return }
    if (cloudUser) void saveCloudProfile(cloudUser, next).then(() => setCloudProfile(next), cloudError)
  }
  function startCreate(template?: Template, previous?: Trip) {
    createFrom.current = path
    history.pushState({}, '', appPath('/create'))
    setPath('/create'); setCreate({ template, previous }); close(); scroll.current?.scrollTo({ top: 0 })
  }
  async function shareTrip(trip: Trip, mode: 'join' | 'view') {
    if (cloud && cloudUser) {
      try {
        let code = trip.inviteCode
        if (mode === 'view') {
          const result = await cloud.rpc('set_itinerary_share', { tid: trip.id, enabled: true })
          if (result.error) throw result.error
          code = result.data
          void refreshCloud(cloudUser).catch(cloudError)
        }
        shareDialog(open, say, mode === 'join' ? 'Invite friends' : 'Share itinerary', location.origin + appPath((mode === 'join' ? '/join/' : '/shared/') + code),
          mode === 'join' ? 'Friends can preview your trip and RSVP from their browser.' : 'Anyone with this link can see the scheduled places and times.')
      } catch (error) { cloudError(error) }
      return
    }
    const path = mode === 'join' ? '/join/' : '/shared/'
    const url = location.origin + appPath(path + (mode === 'join' ? trip.inviteCode || trip.id : trip.shareCode || trip.id)) + '#' + makeSnapshot(trip, mode === 'view')
    shareDialog(open, say, mode === 'join' ? 'Invite friends' : 'Share itinerary', url, mode === 'join'
      ? 'This demo link gives friends a copy of the trip preview. Their response is saved in their browser.'
      : 'This link shares a read-only snapshot of the current itinerary.')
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
    saveTrips(current => current.some(trip => trip.id === id) ? current.map(trip => trip.id === id ? change(trip) : trip) : id === 'tulum'
      ? [...current, change({ ...tulum, people: [...tulum.people, { ...person, rsvp: response, role: undefined }] })] : current)
  }
  const sourceTrips = demo ? trips : cloudTrips.map(({ trip }) => ({ ...trip, packing: [...trip.packing, ...personalPacking[cloudUser + ':' + trip.id] || []] }))
  const visible = sourceTrips.filter(trip => !trip.archived).map(trip => ({ ...trip, people: trip.people.map(member => member.name === 'You' ? { ...member, initials: person.initials, city: member.city || person.city } : member) }))
  const all = demo && response !== 'out' && !visible.some(trip => trip.id === 'tulum') ? [...visible, { ...tulum, people: [...tulum.people, { ...person, rsvp: response, role: undefined }], status: response === 'maybe' ? 'Idea' as const : tulum.status }] : visible
  const [base, id, section, , dayIndex] = path.split('/').filter(Boolean)
  const routeTrip = all.find(trip => trip.id === id)
  const recap = base === 'trip' && (section === 'recap' || section === 'story')
  const story = recap && section === 'story'
  const active = base === 'plans' ? '/plans' : base === 'world' ? '/world' : base === 'you' ? '/you' : '/'
  const selectedTemplate = templates.find(template => template.id === id)

  async function saveTrip(initial: Trip, budget: string) {
    const items = initial.items.length ? initial.items : starterItinerary(initial, budget)
    const trip = { ...initial, items }
    trip.packing = [...trip.packing, ...packingSuggestions(trip, sourceTrips)]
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
    go('/trip/' + trip.id + (trip.items.length ? '/plan' : '')); say('Trip created.')
  }
  let page: ReactNode
  if (!demo && base !== 'join' && base !== 'shared' && !session) {
    page = <div className="screen"><Header title="Joliday" large />{session === undefined ? <p className="muted">Loading Joliday…</p> : <AuthForm title="Sign in to Joliday" />}</div>
  } else if (!demo && session && cloudState !== 'ready' && base !== 'join' && base !== 'shared') {
    page = <div className="screen"><Header title="Your trips" large />{cloudState === 'loading' ? <p className="muted">Loading your trips…</p> : <button className="primary" onClick={() => { setCloudState('loading'); void refreshCloud(session.user.id).catch(error => { setCloudState('error'); cloudError(error) }) }}>Retry loading trips</button>}</div>
  } else if (base === 'create') {
    page = <CreateTrip template={create?.template} previous={create?.previous} person={person} close={() => go(createFrom.current)} save={saveTrip} />
  } else if (!base) {
    page = <Home trips={demo && response === 'invited' ? visible : all} person={person} photo={profile.photo} demo={demo} pending={demo && response === 'invited'} respond={rsvp => { saveResponse(rsvp); say(rsvp === 'in' ? 'You’re in!' : rsvp === 'maybe' ? 'Marked as maybe.' : 'Response saved.') }} go={go} create={() => startCreate()} />
  } else if (base === 'plans') {
    page = <Plans trips={all} go={go} open={open} demo={demo} />
  } else if (base === 'world' && !id) {
    page = <Explore go={go} profile={profile} />
  } else if (base === 'world' && selectedTemplate) {
    page = <TemplateScreen template={selectedTemplate} go={go} use={() => startCreate(selectedTemplate)} suggest={() => open('Suggest to a trip', finish => <form className="form-stack" onSubmit={event => {
      event.preventDefault(); const id = String(new FormData(event.currentTarget).get('trip')); if (!id) return
      updateTrip(id, trip => {
        const destinationPoll = trip.polls.find(poll => !poll.closed && poll.question === 'Where should we go?')
        const option = { label: selectedTemplate.title, detail: selectedTemplate.budget + ' per person', votes: 0 }
        return { ...trip, polls: destinationPoll ? trip.polls.map(poll => destinationPoll.id === poll.id ? { ...poll, options: [...poll.options, option] } : poll) : [...trip.polls, { id: crypto.randomUUID(), question: 'Use this itinerary?', deadline: new Date(Date.now() + 172800000).toISOString(), options: [option, { label: 'Keep planning', votes: 0 }] }] }
      })
      finish(); go('/trip/' + id + '/votes'); say('Template suggested.')
    }}><label>Trip<select name="trip" required><option value="">Choose a trip</option>{visible.filter(trip => statusOf(trip) !== 'Completed').map(trip => <option key={trip.id} value={trip.id}>{trip.name}</option>)}</select></label><button className="primary">Suggest template</button></form>)} />
  } else if (base === 'you') {
    page = <ProfileScreen profile={profile} person={person} trips={visible} save={saveProfile} go={go} open={open} notify={say} demo={demo} account={
      <section className="card compact stack"><h3>Settings</h3><div className="button-row"><button className="btn-outline" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? 'Dark mode' : 'Light mode'}</button>
      <button className="btn-outline" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ profile, trips: sourceTrips, privateBudgets: demo ? budgets : Object.fromEntries(cloudTrips.map(({ trip, meta }) => [trip.id, meta.budget])) }, null, 2)], { type: 'application/json' }))
        Object.assign(document.createElement('a'), { href: url, download: 'joliday-data.json' }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
      }}><Download size={17} /> Export my data</button></div>{demo ? <p className="muted">Demo changes are saved in this browser.</p> : <div className="button-row"><button className="btn-outline" onClick={() => { void cloud?.auth.signOut().then(() => go('/')) }}>Sign out</button><button className="text-button" onClick={() => open('Delete your account?', finish => <div className="stack"><p>This permanently removes your account and trips you organize.</p><button className="primary" onClick={() => {
        void cloud?.rpc('delete_my_account').then(result => { if (result.error) { cloudError(result.error); return }; void cloud?.auth.signOut({ scope: 'local' }); finish(); go('/'); say('Account deleted.') })
      }}>Permanently delete account</button></div>)}>Delete account</button></div>}</section>
    } />
  } else if (base === 'shared' || base === 'join') {
    const remotePreview = externalPreview?.key === path ? externalPreview : undefined
    const localSnapshot = demo ? readSnapshot(id) : undefined
    const preview = (demo ? localSnapshot : undefined) || remotePreview?.trip || all.find(trip => (base === 'join' ? trip.inviteCode : trip.shareCode) === id)
    page = <div className="screen">{preview ? <><Header title={preview.name} subtitle={base === 'join' ? 'You’re invited' : 'Shared itinerary'} back={() => go('/')} /><PreviewTrip trip={preview} />
      {base === 'join' && cloud && !cloudUser && attemptedRsvp?.startsWith(id + ':') ? <AuthForm title="Sign in to respond" /> : base === 'join' ? <>
        <p className="muted">{remotePreview?.organizer || (preview.people.find(member => member.role === 'Organizer')?.name === 'You' ? 'A friend' : preview.people.find(member => member.role === 'Organizer')?.name || 'A friend')} invited you · {remotePreview?.count ?? preview.people.filter(member => member.rsvp !== 'out').length} travelers</p>
        <div className="button-row">{([['in', 'I’m in'], ['maybe', 'Maybe'], ['out', 'Can’t make it']] as const).map(([rsvp, label]) => <button key={rsvp} className={rsvp === 'in' ? 'primary' : 'btn-outline'} onClick={() => {
          if (cloud && !cloudUser) { const pending = id + ':' + rsvp; sessionStorage.setItem('joliday-pending-rsvp', pending); setAttemptedRsvp(pending); return }
          open('Your response', finish => <form className="form-stack" onSubmit={event => {
          event.preventDefault(); const form = new FormData(event.currentTarget); const name = String(form.get('name')).trim(); const city = String(form.get('city')).trim()
          if (!name) return
          if (cloud && cloudUser) {
            void Promise.resolve(cloud.rpc('join_trip', { code: id, reply: rsvp, name, city })).then(async result => {
              if (result.error) throw result.error
              await refreshCloud(cloudUser)
              sessionStorage.removeItem('joliday-pending-rsvp'); setAttemptedRsvp(undefined)
              finish(); go(rsvp === 'out' ? '/' : '/trip/' + result.data); say('Response saved.')
            }).catch(cloudError)
            return
          }
          if (rsvp !== 'out') {
            const joined = { ...preview, status: rsvp === 'maybe' ? 'Idea' as const : preview.status, people: [...preview.people.map(person => person.name === 'You' ? { ...person, name: 'Organizer' } : person), { name: 'You', initials: name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(), rsvp, city }] }
            saveTrips(current => current.some(trip => trip.id === joined.id) ? current : [...current, joined])
          }
          finish(); go(rsvp === 'out' ? '/' : '/trip/' + preview.id); say('Response saved in this browser.')
        }}><label>Your name<input name="name" required maxLength={80} defaultValue={cloudUser && profile.name !== 'Traveler' ? profile.name : ''} /></label><label>Departure city<input name="city" maxLength={100} defaultValue={cloudUser ? profile.city : ''} /></label>{!cloudUser && <label className="checkbox"><input type="checkbox" required /> I’m 18 or older</label>}<button className="primary">Save response</button></form>)
        }}>{label}</button>)}</div>
      </> : <><button className="btn-outline" onClick={() => mapSheet(open, preview)}><Map size={18} /> Itinerary map</button>{Array.from({ length: preview.length }, (_, day) => <section className="card compact stack" key={day}><h3>Day {day + 1}</h3>
        {preview.items.filter(item => item.day === day).map(item => <div key={item.id}><strong>{item.title}</strong><small>{item.address || item.area}</small></div>)}
        {!preview.items.some(item => item.day === day) && <p className="muted">Nothing scheduled.</p>}
      </section>)}</>}
    </> : <><Header title={cloud && !remotePreview && /^[a-f0-9-]{36}$/i.test(id) ? 'Opening trip…' : 'Link unavailable'} back={() => go('/')} />{(!cloud || remotePreview || !/^[a-f0-9-]{36}$/i.test(id)) && <p>This invitation or itinerary link is incomplete or expired.</p>}</>}</div>
  } else if ((base === 'trip' || base === 'activity') && routeTrip) {
    const trip = routeTrip
    const meta = cloudTrips.find(entry => entry.trip.id === id)?.meta
    const planner: PlannerProps = { trip, change: change => updateTrip(trip.id, change), open, notify: say, go,
      budget: demo ? budgets[trip.id] || '' : meta?.budget || '', budgetBand: meta?.band,
      vote: cloudUser ? (poll, index) => { void castCloudVote(trip.id, poll, index).then(() => refreshCloud(cloudUser)).catch(cloudError) } : undefined }
    const props: TripProps = { ...planner, isOrganizer: demo ? trip.people.some(person => person.name === 'You' && person.role === 'Organizer') : meta?.role !== 'member',
      availabilityCounts: meta?.availabilityCounts, memberAvailability: meta?.memberAvailability,
      onAvailability: cloudUser ? (day, state) => { void markCloudAvailability(trip.id, cloudUser, day, state).then(() => refreshCloud(cloudUser)).catch(cloudError) } : undefined,
      saveBudget: value => {
        if (cloudUser) { void saveCloudBudget(trip.id, cloudUser, value).then(() => refreshCloud(cloudUser)).then(() => say('Private budget saved.')).catch(cloudError); return }
        saveBudgets(current => ({ ...current, [trip.id]: value })); say('Private budget saved.')
      }, profileCity: trip.people.find(person => person.name === 'You')?.city || profile.city, share: mode => shareTrip(trip, mode) }
    const route = '/trip/' + trip.id
    if (recap) {
      page = <Recap key={trip.id + section} trip={trip} story={story} go={go} notify={say} next={() => startCreate(undefined, trip)} />
    } else if (base === 'activity') {
      const item = trip.items.find(item => item.id === section)
      const back = () => go(route + '/plan/day/' + (item?.day ?? 0))
      page = <div className="screen"><Header title={item?.title || 'Activity unavailable'} subtitle={trip.name} back={back} action={item ? <button className="icon-button" aria-label="Share activity" onClick={() => shareDialog(open, say, 'Share activity', location.href)}> <Share2 /></button> : undefined} />
        {item && <><ActivityScreen {...planner} item={item} /><button className="text-button" onClick={() => {
          const index = trip.items.indexOf(item)
          updateTrip(trip.id, current => ({ ...current, items: current.items.filter(entry => entry.id !== item.id) })); back(); say('Activity removed.', () => updateTrip(trip.id, current => ({ ...current, items: [...current.items.slice(0, index), item, ...current.items.slice(index)] })))
        }}>Remove activity</button></>}
      </div>
    } else if (section === 'arrivals') page = <Arrivals {...planner} />
    else if (section && titles[section]) {
      page = <div className="screen"><Header title={titles[section]} subtitle={trip.name} back={() => go(route + '/plan')} />
        {(section === 'ideas' || section === 'inspo') && <IdeasBoard key={trip.id} {...planner} />}{section === 'packing' && <Packing {...planner} history={sourceTrips} />}
        {section === 'budget' && <Budget {...props} />}{section === 'today' && <Today {...planner} />}
      </div>
    } else {
      const tabs = [['Overview', ''], ['Itinerary', '/plan'], ['Votes', '/votes'], ['People', '/people']]
      const current = section || ''
      const attending = trip.people.filter(member => ['in', 'confirmed'].includes(member.rsvp)).length
      page = <div className="screen trip-screen">
        <Header title={trip.name} subtitle={dates(trip) + ', ' + (trip.id === 'nyc' ? 7 : attending) + ' going'} back={() => go('/')}
          action={<button className="icon-button" aria-label="Open itinerary map" onClick={() => mapSheet(open, trip)}><Map /></button>} />
        <div className="trip-tabs" aria-label="Trip navigation">{tabs.map(([label, suffix]) => <button key={label} aria-current={suffix.slice(1) === current ? 'page' : undefined} onClick={() => go(route + suffix)}>{label}</button>)}</div>
        {current === 'plan' ? <Itinerary key={trip.id + (dayIndex ?? '')} {...planner} initialDay={dayIndex != null && Number.isInteger(Number(dayIndex)) && Number(dayIndex) >= -1 && Number(dayIndex) < trip.length ? Number(dayIndex) : undefined} />
          : current === 'votes' ? <Votes {...props} /> : current === 'people' ? <People {...props} /> : <Overview {...props} />}
        {current === 'plan' && trip.id === 'nyc' && <button className="text-button" onClick={() => go(route + '/recap')}>View trip recap <ArrowUpRight size={17} /></button>}
      </div>
    }
  } else {
    page = <div className="screen"><Header title="Page unavailable" back={() => go('/')} /><p>Open your trips or explore a template.</p><button className="primary" onClick={() => go('/')}>Back to Home</button></div>
  }
  return <div className={'app-shell' + (story ? ' app-story' : '')} data-theme={theme}>
    <StatusBar />
    <main className="app-content" ref={scroll}>{page}</main>
    {(demo || session) && !story && base !== 'create' && base !== 'join' && base !== 'shared' && <Nav active={active} go={go} add={() => startCreate()} />}
    {sheet && <Sheet key={sheet.title} title={sheet.title} close={close}>{sheet.render(close)}</Sheet>}
    {toast && <div className="toast" role="status"><Check size={18} /><span>{toast.message}</span>{toast.undo && <button onClick={() => { toast.undo?.(); setToast(undefined) }}>Undo</button>}<button aria-label="Dismiss notification" onClick={() => setToast(undefined)}><X size={16} /></button></div>}
  </div>
}
