import { photoPath } from './paths'
import { useState } from 'react'
import { addDays, addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Compass, Download, Globe, ImagePlus, MapPin, Plane, Play, Search, Share, Sparkles } from 'lucide-react'
import { dayBlocks, images, me, templates, tripTypes, vibes, type Person, type Template, type Trip, profileDefault } from './data'
import { Avatar, Badge, Cover, External, Header, Segmented, dates, flights, googleRoute, safeUrl, statusOf, readPhoto } from './ui'
import type { Notify, OpenSheet } from './Planner'
import { useStored } from './storage'
import { Emoji } from './Emoji'
import { FormLocationField } from './LocationField'
import { isOpenPoll } from './tripDetails'
import { flightPaths, WorldTripMap } from './WorldTripMap'
import { recapDestinations } from './travelPhotos'
import { shareTravelHighlights, shareTravelStory, TravelStory, type StoryPhoto } from './TravelStory'
import { driveFrom, exploreVibes, rankedTrips } from './exploreFeed'

export function Explore({ go, profile, trips }: { go: (path: string) => void; profile: Profile; trips: Trip[] }) {
  const [query, setQuery] = useState(() => sessionStorage.getItem('joliday-explore-query') || '')
  const [view, setView] = useState(() => sessionStorage.getItem('joliday-explore-view') || 'For you')
  const [filters, setFilters] = useState<string[]>(() => JSON.parse(sessionStorage.getItem('joliday-explore-filters') || '[]'))
  const photoTrips = trips.filter(trip => trip.photos?.length && statusOf(trip) !== 'Cancelled')
  const { results, origin } = rankedTrips({ query, selected: filters, city: profile.city, styles: profile.styles, history: photoTrips, trending: view === 'Trending near you' })
  function selectFilters(next: string[]) { setFilters(next); sessionStorage.setItem('joliday-explore-filters', JSON.stringify(next)) }
  function search(value: string) { setQuery(value); sessionStorage.setItem('joliday-explore-query', value) }
  return <div className="screen"><Header large title="Explore" />
    <Segmented label="Explore feed" options={['For you', 'Trending near you']} value={view} onChange={value => {
      setView(value); sessionStorage.setItem('joliday-explore-view', value)
    }} />
    <label className="search-box"><Search size={20} /><input type="search" aria-label="Search destinations and trip ideas" placeholder="e.g. Weekend road trips for a bachelorette" value={query} onChange={event => search(event.target.value)} /></label>
    <details className="card compact explore-filters"><summary>Trip vibe {filters.length ? '· ' + filters.length + ' selected' : '· Choose up to 3'}</summary>
      <div className="chips">{exploreVibes.map(vibe => <button key={vibe} className="chip" type="button" aria-pressed={filters.includes(vibe)}
        disabled={filters.length >= 3 && !filters.includes(vibe)} onClick={() => selectFilters(filters.includes(vibe) ? filters.filter(entry => entry !== vibe) : [...filters, vibe])}>{vibe}</button>)}</div>
    </details>
    {!!filters.length && <div className="chips">{filters.map(vibe => <button key={vibe} className="chip" aria-label={'Remove ' + vibe + ' filter'} aria-pressed="true" onClick={() => selectFilters(filters.filter(entry => entry !== vibe))}>{vibe} ×</button>)}</div>}
    {view === 'Trending near you' && profile.city && <p className="muted">Weekend getaways and curated trips from {profile.city}.</p>}
    {results.map(template => {
      const drive = driveFrom(template, origin)
      return <button key={template.id} className="card template-card" onClick={() => go('/world/' + template.id)}>
        <Cover photos={exploreCover(template, photoTrips)} small />
        <div><div className="row-between"><h2>{template.destination} · {template.tags.slice(0, 2).join(', ')}</h2><ChevronRight size={20} /></div>
          <p>{template.length} days · {template.group}</p>
          {drive ? <small>Typical drive from {origin} · {drive}</small> : origin && <small>Compare roundtrip flights from {origin}</small>}
          {template.budget !== 'Varies' && <small>Estimated ground costs · {template.budget} per person</small>}
        </div>
      </button>
    })}
    {!results.length && <div className="card empty"><Globe /><p>No trips match that search and filter selection.</p><button className="btn-outline" onClick={() => { search(''); selectFilters([]) }}>Clear search and filters</button></div>}
  </div>
}
export function exploreCover(template: Template, trips: Trip[]) {
  const destination = template.destination.toLowerCase()
  const city = (value: string) => value.split(',')[0].trim().toLowerCase().replace(/\bnyc\b|new york city/, 'new york')
  const photos = trips.filter(trip => statusOf(trip) !== 'Cancelled').flatMap(trip => (trip.photos || [])
    .filter(photo => city(photo.place || trip.destination) === city(destination)).map(photo => photo.src))
  const reference = recapDestinations.find(entry => city(entry.place) === city(destination))
  return [...new Set([...photos, ...(reference ? [reference.photo] : []), ...template.cover])].slice(0, 3)
}
export function TemplateScreen({ template, go, use, saveIdea, suggest, city }: { template: Template; go: (path: string) => void; use: () => void; saveIdea: () => void; suggest: () => void; city: string }) {
  const drive = driveFrom(template, city)
  return <div className="screen"><Header title={template.title} subtitle={template.length + ' days · ' + template.group} back={() => go('/world')} />
    <div className="card cover-card"><Cover photos={template.cover} /></div>
    <div className="stack"><p>{template.summary}</p><div className="chips">{template.tags.map(tag => <span key={tag} className="chip static">{tag}</span>)}</div></div>
    <div className="card compact stack"><div className="row-between"><span>Best time to travel</span><strong>{template.season}</strong></div><div className="row-between"><span>Typical ground costs</span><strong>{template.budget === 'Varies' ? 'Varies' : template.budget + ' / person'}</strong></div>{template.notes && <p className="muted">{template.notes}</p>}</div>
    {city && (drive ? <External href={googleRoute([city, template.destination])}>Typical drive from {city} · {drive}</External>
      : <External href={flights(city, template.destination)}>Compare roundtrip flights from {city}</External>)}
    <div className="button-row"><button className="primary" onClick={use}>Start planning with this itinerary</button><button className="btn-outline" onClick={saveIdea}>Save trip idea</button><button className="btn-outline" onClick={suggest}>Add activities to a trip</button></div>
    <h2 className="eyebrow">Sample itinerary</h2>
    <div className="stack">{Array.from({ length: template.length }, (_, day) => <section className="card compact stack" key={day}>
      <h3>Day {day + 1}</h3>{template.items.filter(item => item.day === day).sort((a, b) => dayBlocks.indexOf(a.block) - dayBlocks.indexOf(b.block)).map(item => <div key={item.id} className="template-stop"><span className="icon-tile"><MapPin size={15} /></span><div><strong>{item.title}</strong><small>{item.block} · {item.area || template.destination}</small></div></div>)}</section>)}</div>
  </div>
}
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function Plans({ trips, go, open, demo }: { trips: Trip[]; go: (path: string) => void; open: OpenSheet; demo: boolean }) {
  const now = new Date()
  const [view, setViewState] = useState(() => sessionStorage.getItem('joliday-calendar-view') || (demo ? 'Year' : 'Month'))
  const [month, setMonthState] = useState(() => {
    const saved = sessionStorage.getItem('joliday-calendar-month')
    return saved ? parseISO(saved) : demo ? new Date(2026, 5, 1) : startOfMonth(now)
  })
  const setView = (value: string) => { setViewState(value); sessionStorage.setItem('joliday-calendar-view', value) }
  const setMonth = (value: Date) => { setMonthState(value); sessionStorage.setItem('joliday-calendar-month', format(value, 'yyyy-MM-dd')) }
  const [mark, setMark] = useState(false)
  const [availability, setAvailability] = useState<string[]>(() => JSON.parse(localStorage.getItem('joliday-free') || '[]'))
  const year = month.getFullYear()
  const bucket = (y: number, m: number) => trips.filter(trip => {
    if (trip.start) {
      const start = trip.start.slice(0, 7)
      const end = (trip.end || trip.start).slice(0, 7)
      const key = format(new Date(y, m, 1), 'yyyy-MM')
      return start <= key && end >= key
    }
    const key = format(new Date(y, m, 1), 'yyyy-MM')
    return y === 2026 && trip.month === m || trip.polls.some(poll => isOpenPoll(poll) && poll.options.some(option => option.start && option.end && option.start.slice(0, 7) <= key && option.end.slice(0, 7) >= key))
  })
  const yearsTrips = [...new Map(Array.from({ length: 12 }, (_, index) => bucket(year, index)).flat().map(trip => [trip.id, trip])).values()]
  const monthEnd = endOfMonth(month)
  const start = startOfMonth(month)
  const calendar = Array.from({ length: Math.ceil((start.getDay() + monthEnd.getDate()) / 7) * 7 }, (_, index) => addDays(start, index - start.getDay()))
  const shift = (by: number) => setMonth(addMonths(month, by * (view === 'Year' ? 12 : 1)))
  const openTrip = (trip: Trip) => go('/trip/' + trip.id + (statusOf(trip) === 'Completed' ? '/recap' : ''))
  const countries = demo && year === 2026 && yearsTrips.length === 5 ? 4 : new Set(yearsTrips.map(trip => ['nyc', 'sf', 'austin'].includes(trip.id) ? 'United States' : trip.destination).filter(Boolean)).size
  return <div className="screen plans-screen"><Header large title="Calendar" action={<Segmented options={['Month', 'Year']} value={view} onChange={setView} />} />
    <div className="row-between plan-period"><div><button className="icon-button" aria-label="Previous period" onClick={() => shift(-1)}><ChevronLeft /></button><strong>{view === 'Year' ? year : format(month, 'MMMM yyyy')}</strong><button className="icon-button" aria-label="Next period" onClick={() => shift(1)}><ChevronRight /></button></div>
    {view === 'Year' ? <p className="muted">{yearsTrips.length} {yearsTrips.length === 1 ? 'trip' : 'trips'}, {countries} {demo && yearsTrips.length === 5 ? 'countries' : countries === 1 ? 'destination' : 'destinations'}</p> : <button className="text-button" onClick={() => setView(view === 'List' ? 'Month' : 'List')}>{view === 'List' ? 'Month view' : 'List view'}</button>}</div>
    {view === 'Year' && <><WorldTripMap trips={yearsTrips} go={go} /><div className="year-grid">{monthNames.map((name, index) => {
      const list = bucket(year, index)
      return <div className={list.length ? 'card month-tile' : 'month-tile'} key={name}>
        <button className="month-name" onClick={() => { setMonth(new Date(year, index, 1)); setView('Month') }}>{name}</button>
        {list.map(trip => <button key={trip.id} className={'month-trip ' + statusOf(trip).toLowerCase()} onClick={() => openTrip(trip)}><strong>{trip.label || trip.destination || trip.name}</strong><span>{trip.dateShort || dates(trip)}</span></button>)}
      </div>
    })}</div></>}
    {view === 'Month' && <><WorldTripMap trips={bucket(year, month.getMonth())} go={go} /><div className="card month-view"><div className="weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{calendar.map(day => {
        const key = format(day, 'yyyy-MM-dd')
        const relevant = trips.filter(trip => trip.start && trip.start <= key && (trip.end || trip.start) >= key)
        const proposed = trips.filter(trip => !relevant.includes(trip) && trip.polls.some(poll => !poll.closed && !(Date.parse(poll.deadline) <= Date.now())
          && poll.options.some(option => option.start && option.end && option.start <= key && option.end >= key)))
        const scheduled = [...relevant, ...proposed]
        return <button className={day.getMonth() !== month.getMonth() ? 'off-month' : ''} key={key} aria-pressed={mark ? availability.includes(key) : undefined} aria-label={format(day, 'MMMM d') + (scheduled.length ? ', ' + scheduled.map(t => t.name).join(', ') : '')} onClick={() => {
          if (mark) {
            const next = availability.includes(key) ? availability.filter(value => value !== key) : [...availability, key]
            setAvailability(next); localStorage.setItem('joliday-free', JSON.stringify(next)); return
          }
          open(format(day, 'EEEE, MMM d'), () => <div className="stack">{scheduled.length ? scheduled.map(trip => <button key={trip.id} className="card list-link" onClick={() => openTrip(trip)}><CalendarDays size={18} /><span>{trip.name}{proposed.includes(trip) && <small>Proposed dates</small>}</span><ChevronRight size={18} /></button>) : <p className="muted">No trips planned for this day.</p>}</div>)
        }}><span>{day.getDate()}</span>{scheduled.map(trip => <small className={proposed.includes(trip) ? 'planning' : statusOf(trip).toLowerCase()} key={trip.id}>{trip.label || trip.name}</small>)}</button>
      })}</div>
    </div><button className="btn-outline" aria-pressed={mark} onClick={() => setMark(!mark)}>{mark ? 'Done marking free dates' : 'Mark my free dates'}</button>
    <div className="stack">{bucket(year, month.getMonth()).map(trip => <button key={trip.id} className="card list-link" onClick={() => openTrip(trip)}><CalendarDays size={18} /><span><strong>{trip.name}</strong><small>{dates(trip)}</small></span><Badge status={statusOf(trip)} /></button>)}</div></>}
    {view === 'List' && <div className="stack">{bucket(year, month.getMonth()).sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999')).map(trip =>
      <button className="card list-link" key={trip.id} onClick={() => openTrip(trip)}><CalendarDays size={19} /><span><strong>{trip.name}</strong><small>{dates(trip)}</small></span><Badge status={statusOf(trip)} /></button>)}
      {!bucket(year, month.getMonth()).length && <p className="empty card">No trips in {format(month, 'MMMM yyyy')}.</p>}</div>}

  </div>
}
export type Profile = typeof profileDefault
export function ProfileScreen({ profile, person, trips, go, demo }: { profile: Profile; person: Person; trips: Trip[]; go: (path: string) => void; demo: boolean }) {
  const [all, setAll] = useState(false)
  const history = trips.filter(trip => statusOf(trip) === 'Completed')
  return <div className="screen profile-screen">
    <header className="profile-header">{profile.photo ? <img src={profile.photo} alt="" /> : <Avatar size="avatar-profile" person={person} plain />}<div><h1>{profile.name || 'Your profile'}</h1><p className="muted">{[profile.city, 'traveling since ' + profile.since].filter(Boolean).join(', ')}</p></div><button className="btn-outline" onClick={() => go('/you/settings')}>Settings</button></header>
    {profile.bio && <p>{profile.bio}</p>}
    <RewindCard trips={trips} go={go} />

    <div className="row-between"><h2 className="interface-title">Past trips</h2>{history.length > 0 && <button className="text-button" onClick={() => setAll(!all)}>{all ? 'Show less' : 'See all'}</button>}</div>
    <div className={all ? 'past-grid' : 'horizontal past-scroll'}>{history.map(trip => <button className="card past-card" key={trip.id} onClick={() => go('/trip/' + trip.id + '/recap')}><span>{trip.icon ? <Emoji value={trip.icon} /> : <MapPin />}</span><div><strong>{trip.name}</strong><small>{trip.start ? format(parseISO(trip.start), 'MMM yyyy') : ''}</small><b>View recap</b></div></button>)}</div>
    {!history.length && <p className="muted">Your completed trips will appear here.</p>}
    <div className="row-between"><h2 className="interface-title">Your travel style</h2><button className="text-button" onClick={() => go('/you/settings')}>Edit</button></div>
    <div className="chips">{profile.styles.map(style => <span className="chip static" key={style}>{style}</span>)}</div>
    <p className="muted">Your friends see this in “How your group travels.”</p>
    {demo && <><h2 className="interface-title">Who you travel with most</h2><div className="card travel-friends">{[['JR', 'Jessica', '4 trips'], ['AK', 'Ana', '3 trips'], ['HR', 'Hannah', '3 trips']].map(([initials, name, count]) => <div key={name}><Avatar person={{ ...me, initials, name }} /><span><strong>{name}</strong><small>{count}</small></span></div>)}</div></>}
  </div>
}
export function Settings({ profile, save, go, open, account }: {
  profile: Profile; save: (profile: Profile) => void; go: (path: string) => void; open: OpenSheet; account: React.ReactNode
}) {
  const edit = (section: 'info' | 'profile', title: string) => open(title, close => <ProfileForm section={section} profile={profile} save={value => { save(value); close() }} />)
  return <div className="screen"><Header title="Settings" large back={() => go('/you')} />
    <button className="card list-link" onClick={() => edit('info', 'My info')}><span><strong>My info</strong><small>Name, home city, birthday</small></span><ChevronRight size={18} /></button>
    <button className="card list-link" onClick={() => edit('profile', 'Profile')}><span><strong>Profile</strong><small>Photo, bio, and travel preferences</small></span><ChevronRight size={18} /></button>
    {account}
  </div>
}
export function ProfileForm({ profile, save, section }: { profile: Profile; save: (profile: Profile) => void; section?: 'info' | 'profile' }) {
  const [styles, setStyles] = useState(profile.styles)
  const [photo, setPhoto] = useState(profile.photo)
  const [error, setError] = useState('')
  const showInfo = section !== 'profile'
  const showProfile = section !== 'info'
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const get = (field: string) => String(data.get(field) || '').trim()
    const info = showInfo ? { name: get('name'), city: get('city'), birthday: get('birthday') } : {}
    const preferences = showProfile ? { styles, photo, bio: get('bio'), dietary: get('dietary'), accessibility: get('accessibility'), quiet: get('quiet') } : {}
    if (!showInfo || info.name) save({ ...profile, ...info, ...preferences })
  }}>
    {showInfo && <><label>Name<input name="name" defaultValue={profile.name} required maxLength={70} /></label>
      <FormLocationField label="Home city (optional)" mode="city" name="city" initial={profile.city} placeholder="Used to find flights from your city" />
      <label>Birthday (optional)<input type="date" name="birthday" autoComplete="bday" defaultValue={profile.birthday || ''} /></label></>}
    {showProfile && <><label>Profile photo<input type="file" accept="image/*" onChange={event => void readPhoto(event.target.files?.[0]).then(value => { setPhoto(value); setError('') }, fail => setError(fail.message))} /></label>
      {photo && <button type="button" className="text-button" onClick={() => setPhoto('')}>Remove photo</button>}
      <label>Bio<textarea name="bio" defaultValue={profile.bio || ''} rows={3} maxLength={300} /></label>
      <fieldset><legend>Preferred travel style</legend><div className="chips">{['Early bird', 'Night owl', 'Planner', 'Spontaneous', 'Packed days', 'Slow days', ...vibes].map(style => <button key={style} type="button" className="chip" aria-pressed={styles.includes(style)} onClick={() => setStyles(styles.includes(style) ? styles.filter(tag => tag !== style) : [...styles, style])}>{style}</button>)}</div></fieldset>
      <label>Dietary needs<input name="dietary" defaultValue={profile.dietary} maxLength={180} /></label>
      <label>Accessibility needs<input name="accessibility" defaultValue={profile.accessibility} maxLength={180} /></label>
      <label>Quiet hours<input name="quiet" defaultValue={profile.quiet} placeholder="e.g. 10 PM – 8 AM" maxLength={100} /></label></>}
    {error && <p role="alert">{error}</p>}<button className="primary" type="submit">{section === 'info' ? 'Save my info' : 'Save profile'}</button>
  </form>
}
function tripStoryPhotos(trip: Trip): StoryPhoto[] {
  return (trip.photos || []).map(photo => ({ src: photo.src, place: photo.place || trip.destination || trip.name, caption: photo.caption }))
}
const samplePhotos = recapDestinations.map(entry => ({ src: entry.photo, place: entry.place }))

export function Recap({ trip, story, go, back, notify, next, share, remix }: { trip: Trip; story: boolean; go: (path: string) => void; back: () => void; notify: Notify; next: () => void; share: () => void; remix: () => void }) {
  const [destination, setDestination] = useState('')
  const [view, setView] = useState(trip.photos?.length ? 'Board' : 'Highlights')
  const top = trip.items.filter(item => item.day >= 0 && !item.draft && !['Travel', 'Stay'].includes(item.kind || ''))
    .sort((a, b) => Number(!!b.booked) - Number(!!a.booked) || (b.votes || 0) - (a.votes || 0) || a.day - b.day).slice(0, 7)
  const highlights = top.map(item => ({ title: item.title, detail: item.area || item.address || trip.destination || dates(trip) }))
  const allPictures = tripStoryPhotos(trip)
  const locations = [...new Set(allPictures.map(photo => photo.place))]
  const selectedPlace = locations.includes(destination) ? destination : ''
  const pictures = selectedPlace ? allPictures.filter(photo => photo.place === selectedPlace) : allPictures
  const count = trip.length + ' days · ' + trip.people.filter(member => member.rsvp !== 'out').length + ' travelers · ' + trip.items.filter(item => item.day >= 0).length + ' spots'
  const route = '/trip/' + trip.id
  const title = selectedPlace || trip.name
  const subtitle = selectedPlace ? pictures.length + (pictures.length === 1 ? ' photo' : ' photos') + ' · ' + dates(trip) : count
  async function shareStory() {
    try {
      const saved = (pictures.length > 0 && view !== 'Highlights') || story
        ? await shareTravelStory(title, subtitle, pictures, 'joliday-story.png')
        : await shareTravelHighlights(trip.name, count, highlights)
      if (saved) notify('Story image saved.')
    } catch { notify('Couldn’t save the story image.') }
  }

  return <div className={'screen ' + (story ? 'trip-story-screen' : '')}>
    <Header title={story ? 'Trip story' : trip.name} subtitle={story ? undefined : count} back={back}
      action={pictures.length || highlights.length ? <button className="icon-button" aria-label="Share recap" onClick={() => void shareStory()}><Share /></button> : undefined} />
    {pictures.length > 0 && <div className="row-between recap-modes"><Segmented options={['Highlights', 'Board', 'Story']} value={story ? 'Story' : view} onChange={value => {
        setView(value === 'Story' ? 'Board' : value)
        if (story || value === 'Story') go(route + (value === 'Story' ? '/story' : '/recap'))
      }} />
      {locations.length > 1 && (story || view === 'Board') && <select className="rewind-year recap-destination" aria-label="Recap destination" value={selectedPlace} onChange={event => setDestination(event.target.value)}>
        <option value="">All destinations</option>{locations.map(place => <option key={place}>{place}</option>)}</select>}</div>}
    {story ? <TravelStory title={title} subtitle={subtitle} photos={pictures} />
      : !(view === 'Board' && pictures.length) ? <section className="travel-story stack" aria-label="Trip highlights">
          <header><h2>Trip highlights</h2><p>{trip.destination || dates(trip)}</p></header>
          {highlights.length ? <div className="stack">{highlights.map((item, index) => <article key={index} className="card compact stack">
            <h3>{item.title}</h3><small>{item.detail}</small>
          </article>)}</div> : <p>Itinerary stops will appear here once you’ve added them.</p>}
        </section>
      : <TravelStory title={title} subtitle={subtitle} photos={pictures} captions />}
    <div className="button-row">
      {(pictures.length > 0 || highlights.length > 0) && <button className={story ? 'primary' : 'btn-outline'} onClick={() => void shareStory()}><Download size={17} /> {story ? 'Share to Stories' : 'Save story image'}</button>}
      {story ? <button className="btn-outline" onClick={next}>Where next?</button> : <>
        <button className="btn-outline" onClick={() => go(route + '/photos')}>{pictures.length ? 'Edit Photo board' : 'Add photos'}</button>
        <button className="btn-outline" onClick={() => go(route + '/plan')}>View itinerary</button><button className="btn-outline" onClick={share}>Share itinerary</button><button className="primary" onClick={remix}>Remix itinerary</button>
      </>}
    </div>
  </div>
}

function yearlyTrips(trips: Trip[], year: number) {
  const all = trips.filter(trip => trip.start && Number(trip.start.slice(0, 4)) === year && statusOf(trip) !== 'Cancelled')
  const past = all.filter(trip => statusOf(trip) === 'Completed' || (trip.photos?.length && trip.end && trip.end < format(new Date(), 'yyyy-MM-dd')))
  const destinations = new Set(past.flatMap(trip => {
    const places = (trip.photos || []).flatMap(photo => photo.place ? [photo.place] : [])
    return places.length ? places : [trip.destination || trip.name]
  }).map(place => place.trim().toLowerCase()))
  const people = new Map<string, { person: Person; trips: number }>()
  for (const trip of past) {
    for (const person of trip.people.filter(person => person.name !== 'You' && ['confirmed', 'in'].includes(person.rsvp))) {
      const key = person.id || person.name
      people.set(key, { person, trips: (people.get(key)?.trips || 0) + 1 })
    }
  }
  return { past, destinations: destinations.size, companions: people.size, people: [...people.values()].sort((a, b) => b.trips - a.trips) }
}

function rewindPhotos(trips: Trip[]) {
  const boards = trips.map(tripStoryPhotos)
  const favorites = Array.from({ length: 5 }, (_, index) => boards.flatMap(board => board[index] ? [board[index]] : [])).flat()
  return [...new Map(favorites.map(photo => [photo.src, photo])).values()]
}

function RewindCard({ trips, go }: { trips: Trip[]; go: (path: string) => void }) {
  const year = new Date().getFullYear()
  const stats = yearlyTrips(trips, year)
  const cover = [...rewindPhotos(stats.past), ...samplePhotos].slice(0, 3).map(photo => photo.src)
  return <section className="rewind"><Cover photos={cover} small /><div><h2>Your {year} rewind</h2>
    <p>{stats.past.length} completed {stats.past.length === 1 ? 'trip' : 'trips'} · {stats.destinations} {stats.destinations === 1 ? 'destination' : 'destinations'}</p>
    <div className="button-row"><button className="rose" onClick={() => go('/rewind')}><Play size={16} fill="currentColor" /> View rewind</button>
      <button className="btn-outline" onClick={() => go('/world')}><Globe size={17} /> {year + 1} inspo</button></div>
  </div></section>
}

export function Rewind({ trips, go, notify }: { trips: Trip[]; go: (path: string) => void; notify: Notify }) {
  const now = new Date().getFullYear()
  const years = [...new Set([now, ...trips.filter(trip => trip.start).map(trip => Number(trip.start.slice(0, 4)))])].sort((a, b) => b - a)
  const [year, setYear] = useState(now)
  const [covers, saveCovers] = useStored<Record<number, string>>('joliday-rewind-covers', {})
  const [view, setView] = useState('Board')
  const [offset, setOffset] = useState(0)
  const [labels, setLabels] = useState('Locations')
  const stats = yearlyTrips(trips, year)
  const routes = flightPaths(stats.past)
  const own = rewindPhotos(stats.past)
  const chosen = covers[year]
  const candidates = chosen ? [{ src: chosen, place: 'Travel memories' }, ...own.filter(photo => photo.src !== chosen)] : own
  const example = !candidates.length
  const pool: StoryPhoto[] = example ? samplePhotos : candidates
  const start = offset % pool.length
  const labelsFromCaptions = labels === 'Captions' && view === 'Board'
  const photos = [...pool.slice(start), ...pool.slice(0, start)].slice(0, 6).map(photo =>
    labelsFromCaptions && photo.caption ? { ...photo, place: photo.caption } : photo)
  const title = (example ? 2026 : year) + ' Travel Recap'
  const subtitle = example ? '6 trips · 11 cities · 12 travel buddies' :
    stats.past.length + ' trips · ' + stats.destinations + ' destinations · ' + stats.companions + ' travel buddies'
  async function share() {
    try {
      if (await shareTravelStory(title, subtitle, photos, 'joliday-rewind-' + (example ? 2026 : year) + '.png', view === 'Stamps')) notify('Rewind story downloaded.')
    } catch { notify('Couldn’t create the rewind story.') }
  }
  return <div className="screen"><Header title="Travel rewind" back={() => go('/you')} />
    <div className="row-between"><Segmented options={['Board', 'Stamps', 'Flights']} value={view} onChange={setView} /><select aria-label="Rewind year" className="rewind-year" value={year} onChange={event => { setYear(Number(event.target.value)); setOffset(0) }}>{years.map(value => <option key={value}>{value}</option>)}</select></div>
    {view === 'Flights' ? <div className="stack">
      <WorldTripMap trips={stats.past} go={go} flights={routes} label="Flight map" />
      {routes.length ? <div className="chips" aria-label="Logged flight routes">{routes.map(leg => <span key={leg.key} className="chip static"><Plane size={14} /> {leg.from} → {leg.to}</span>)}</div>
        : <p className="muted">Flights with airport codes from completed trips appear here.</p>}
      <section className="card compact stack"><h3>Travel buddies</h3>{stats.people.length ? <div className="flight-seats">{stats.people.map(({ person, trips }) => <div key={person.id || person.name} className="flight-seat">
        <Avatar person={person} /><strong>{person.name}</strong><small>{trips} {trips === 1 ? 'trip' : 'trips'}</small>
      </div>)}</div> : <p className="muted">Travel companions appear here after a trip together.</p>}</section>
    </div> : <>
      {example && <p className="muted">Sample recap. Add photos to completed trips to make it yours.</p>}
      {view === 'Board' && own.some(photo => photo.caption) && <Segmented label="Photo labels" options={['Locations', 'Captions']} value={labels} onChange={setLabels} />}
      <TravelStory title={title} subtitle={subtitle} photos={photos} stamps={view === 'Stamps'} />
      <div className="button-row"><button className="primary" onClick={() => void share()}><Share size={17} /> Share rewind story</button>
        {pool.length > 1 && <button className="btn-outline" onClick={() => setOffset(value => value + 1)}><Sparkles size={17} /> Shuffle photos</button>}</div>
    </>}
    {view === 'Board' && <>
      <label className="btn-outline file-button left"><ImagePlus size={17} /> Upload cover<input type="file" accept="image/*" onChange={event => {
        const file = event.target.files?.[0]
        if (file) void readPhoto(file).then(photo => { saveCovers(current => ({ ...current, [year]: photo })); setOffset(0) }, error => notify(error.message))
      }} /></label>
      <h2 className="interface-title">Trips from {year}</h2>
      {stats.past.map(trip => <button className="card list-link" key={trip.id} onClick={() => go('/trip/' + trip.id + '/recap')}><MapPin size={18} /><span><strong>{trip.name}</strong><small>{dates(trip)}</small></span><ChevronRight size={18} /></button>)}
      {!stats.past.length && <p className="muted">Completed trips from this year will appear here.</p>}
    </>}
  </div>
}
