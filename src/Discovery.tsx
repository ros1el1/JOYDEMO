import { photoPath } from './paths'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addDays, addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Compass, Download, Globe, ImagePlus, MapPin, Play, Search, Share, Sparkles, X } from 'lucide-react'
import { dayBlocks, images, me, templates, tripTypes, vibes, type Person, type Template, type Trip, profileDefault } from './data'
import { Avatar, Badge, Cover, External, Header, Segmented, dates, safeUrl, statusOf, readPhoto, PlaneMark } from './ui'
import type { Notify, OpenSheet } from './Planner'
import { useStored } from './storage'
import { Emoji } from './Emoji'
import { isOpenPoll } from './tripDetails'
import worldDots from './world-dots.json'

export function Explore({ go, profile, trips }: { go: (path: string) => void; profile: Profile; trips: Trip[] }) {
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const matching = templates.filter(t => (!tag || t.tags.includes(tag)) && [t.title, t.destination, ...t.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const ordered = [...matching].sort((a, b) => b.tags.filter(tag => profile.styles.includes(tag)).length - a.tags.filter(tag => profile.styles.includes(tag)).length)
  const solo = trips.filter(trip => statusOf(trip) === 'Completed' && trip.type === 'Solo').length > trips.filter(trip => statusOf(trip) === 'Completed' && trip.type !== 'Solo').length
  const city = profile.city.trim()
  const hubs: Record<string, string[]> = {
    'new york': ['guatemala', 'lisbon'],
    'san francisco': ['new-york', 'guatemala'],
    austin: ['new-york', 'guatemala'],
    boston: ['lisbon', 'new-york'],
    london: ['lisbon', 'new-york'],
  }
  const hub = Object.keys(hubs).find(name => city.toLowerCase().includes(name))
  const suggested = hub ? hubs[hub].flatMap(id => templates.filter(template => template.id === id)) : templates.slice(0, 2)
  const cards = (entries: Template[]) => <div className="stack">{entries.map(t => <button key={t.id} className="card template-card" onClick={() => go('/world/' + t.id)}>
    <Cover photos={t.cover} small /><div><div className="row-between"><h2>{t.destination} · {t.tags.slice(0, 2).join(', ')}</h2><ChevronRight size={20} /></div><p>{t.length} days · {t.budget} per person</p><small>Best months · {t.season}</small></div>
  </button>)}</div>
  return <div className="screen"><Header large title="Explore" />
    <label className="search-box"><Search size={20} /><input type="search" aria-label="Search destinations and trip ideas" placeholder="Find a destination or trip idea" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="horizontal filters">{['All', 'Adventure', 'Food', 'Culture', 'Outdoors'].map(vibe => <button key={vibe} className="chip" aria-pressed={(tag || 'All') === vibe} onClick={() => setTag(vibe === 'All' ? '' : vibe)}>{vibe}</button>)}</div>
    <h2 className="eyebrow">{query || tag ? 'Matching trips' : 'For you'}</h2>
    {cards(ordered)}
    {!ordered.length && <div className="card empty"><Globe /><p>No trips match that search.</p><button className="btn-outline" onClick={() => { setQuery(''); setTag('') }}>Clear filters</button></div>}
    {!query && !tag && <>
      <section className="stack"><h2 className="eyebrow">Trending near you</h2><p className="muted">{city ? 'Curated getaway ideas for travelers based in ' + city + '.' : 'Add your home city in your profile for departure ideas.'}</p>
        {cards(suggested.slice(0, 2))}
        {city && <External href={'https://www.google.com/travel/explore?q=' + encodeURIComponent('Flights from ' + city)}>Explore flights from {city}</External>}</section>
      <section className="stack"><h2 className="eyebrow">{solo ? 'Popular solo destinations' : 'Popular friend trips'}</h2>{cards(solo ? templates.filter(template => template.id === 'lisbon') : templates.slice(0, 2))}</section>
    </>}
    <h2 className="eyebrow">Trip types</h2><div className="chips">{tripTypes.filter(type => type !== 'TBD').map(type => <button className="chip" key={type} onClick={() => { setTag(''); setQuery(type === 'Friends' ? 'New York' : type === 'Family' || type === 'Couples' ? 'Culture' : type === 'Solo' ? 'Lisbon' : 'Guatemala') }}>{type}</button>)}</div>
  </div>
}
export function TemplateScreen({ template, go, use, saveIdea, suggest }: { template: Template; go: (path: string) => void; use: () => void; saveIdea: () => void; suggest: () => void }) {
  return <div className="screen"><Header title={template.title} subtitle={template.length + ' days · ' + template.group} back={() => go('/world')} />
    <div className="card cover-card"><Cover photos={template.cover} /></div>
    <div className="stack"><p>{template.summary}</p><div className="chips">{template.tags.map(tag => <span key={tag} className="chip static">{tag}</span>)}</div></div>
    <div className="card compact stack"><div className="row-between"><span>Best time to travel</span><strong>{template.season}</strong></div><div className="row-between"><span>Typical ground costs</span><strong>{template.budget} / person</strong></div>{template.notes && <p className="muted">{template.notes}</p>}</div>
    <div className="button-row"><button className="primary" onClick={use}>Use this template</button><button className="btn-outline" onClick={saveIdea}>Save trip idea</button><button className="btn-outline" onClick={suggest}>Add activities to a trip</button></div>
    <h2 className="eyebrow">Sample itinerary</h2>
    <div className="stack">{Array.from({ length: template.length }, (_, day) => <section className="card compact stack" key={day}>
      <h3>Day {day + 1}</h3>{template.items.filter(item => item.day === day).sort((a, b) => dayBlocks.indexOf(a.block) - dayBlocks.indexOf(b.block)).map(item => <div key={item.id} className="template-stop"><span className="icon-tile"><MapPin size={15} /></span><div><strong>{item.title}</strong><small>{item.block} · {item.area || template.destination}</small></div></div>)}</section>)}</div>
  </div>
}
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const coordinates: Record<string, [number, number]> = { nyc: [-74, 40.7], austin: [-97.7, 30.3], tulum: [-87.5, 20.2], sf: [-122.4, 37.8], asia: [100.5, 13.8], paris: [2.35, 48.86], lisbon: [-9.14, 38.72], guatemala: [-90.5, 14.6] }
function pinLocation(trip: Trip) {
  return coordinates[trip.id] || Object.entries(coordinates).find(([identity]) => trip.destination.toLowerCase().includes(identity))?.[1]
}
function YearMap({ trips, go }: { trips: Trip[]; go: (path: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const gc = canvas.current?.getContext('2d')
    if (!gc) return
    gc.clearRect(0, 0, 720, 276); gc.fillStyle = '#9EA698'
    for (const [x, y] of worldDots) { gc.beginPath(); gc.arc(x * 2, y * 2, 1.7, 0, 2 * Math.PI); gc.fill() }
  }, [])
  return <div className="card year-map"><div className="map-art"><canvas ref={canvas} width={720} height={276} aria-label="World map showing your trips" />
    {trips.map(trip => {
      const location = pinLocation(trip)
      if (!location) return null
      const [lng, lat] = location
      return <button key={trip.id} className={'map-pin ' + statusOf(trip).toLowerCase()} style={{ left: (lng + 180) / 3.6 + '%', top: (83 - lat) / 1.449 + '%' }} aria-label={'Open ' + trip.name} onClick={() => go('/trip/' + trip.id + (statusOf(trip) === 'Completed' ? '/recap' : ''))} />
    })}</div><div className="map-legend"><span><i /> Upcoming</span><span><i /> Past trips</span></div></div>
}
export function Plans({ trips, go, open, demo }: { trips: Trip[]; go: (path: string) => void; open: OpenSheet; demo: boolean }) {
  const now = new Date()
  const [view, setView] = useState(demo ? 'Year' : 'Month')
  const [month, setMonth] = useState(demo ? new Date(2026, 5, 1) : startOfMonth(now))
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
    {view === 'Year' && <><YearMap trips={yearsTrips} go={go} /><div className="year-grid">{monthNames.map((name, index) => {
      const list = bucket(year, index)
      return <div className={list.length ? 'card month-tile' : 'month-tile'} key={name}>
        <button className="month-name" onClick={() => { setMonth(new Date(year, index, 1)); setView('Month') }}>{name}</button>
        {list.map(trip => <button key={trip.id} className={'month-trip ' + statusOf(trip).toLowerCase()} onClick={() => openTrip(trip)}><strong>{trip.label || trip.destination || trip.name}</strong><span>{trip.dateShort || dates(trip)}</span></button>)}
      </div>
    })}</div></>}
    {view === 'Month' && <><div className="card month-view"><div className="weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div>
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
export function ProfileScreen({ profile, person, trips, save, go, open, notify, demo, account }: { profile: Profile; person: Person; trips: Trip[]; save: (profile: Profile) => void; go: (path: string) => void; open: OpenSheet; notify: Notify; demo: boolean; account: React.ReactNode }) {
  const [all, setAll] = useState(false)
  const history = trips.filter(trip => statusOf(trip) === 'Completed')
  const edit = () => open('Edit profile', close => <ProfileForm profile={profile} save={next => { save(next); close(); notify('Profile updated.') }} />)
  return <div className="screen profile-screen">
    <header className="profile-header">{profile.photo ? <img src={profile.photo} alt="" /> : <Avatar size="avatar-profile" person={person} plain />}<div><h1>{profile.name || 'Your profile'}</h1><p className="muted">{[profile.city, 'traveling since ' + profile.since].filter(Boolean).join(', ')}</p></div><button className="btn-outline" onClick={edit}>Edit</button></header>
    <RewindCard trips={trips} go={go} />

    <div className="row-between"><h2 className="interface-title">Past trips</h2>{history.length > 0 && <button className="text-button" onClick={() => setAll(!all)}>{all ? 'Show less' : 'See all'}</button>}</div>
    <div className={all ? 'past-grid' : 'horizontal past-scroll'}>{history.map(trip => <button className="card past-card" key={trip.id} onClick={() => go('/trip/' + trip.id + '/recap')}><span>{trip.icon ? <Emoji value={trip.icon} /> : <MapPin />}</span><div><strong>{trip.name}</strong><small>{trip.start ? format(parseISO(trip.start), 'MMM yyyy') : ''}</small><b>View recap</b></div></button>)}</div>
    {!history.length && <p className="muted">Your completed trips will appear here.</p>}
    <div className="row-between"><h2 className="interface-title">Your travel style</h2><button className="text-button" onClick={edit}>Edit</button></div>
    <div className="chips">{profile.styles.map(style => <span className="chip static" key={style}>{style}</span>)}</div>
    <p className="muted">Your friends see this in “How your group travels.”</p>
    {demo && <><h2 className="interface-title">Who you travel with most</h2><div className="card travel-friends">{[['JR', 'Jessica', '4 trips'], ['AK', 'Ana', '3 trips'], ['HR', 'Hannah', '3 trips']].map(([initials, name, count]) => <div key={name}><Avatar person={{ ...me, initials, name }} /><span><strong>{name}</strong><small>{count}</small></span></div>)}</div></>}
    {account}
  </div>
}
export function ProfileForm({ profile, save }: { profile: Profile; save: (profile: Profile) => void }) {
  const [styles, setStyles] = useState(profile.styles)
  const [photo, setPhoto] = useState(profile.photo)
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const name = String(data.get('name') || '').trim()
    if (name) save({ ...profile, name, styles, photo, city: String(data.get('city') || '').trim(), dietary: String(data.get('dietary') || ''), accessibility: String(data.get('accessibility') || ''), quiet: String(data.get('quiet') || '') })
  }}>
    <label>Name<input name="name" defaultValue={profile.name} required maxLength={70} /></label>
    <label>Home city<input placeholder="Used to find flights from your city" name="city" defaultValue={profile.city} maxLength={100} /></label>
    <label>Profile photo<input type="file" accept="image/*" onChange={event => void readPhoto(event.target.files?.[0]).then(setPhoto, fail => setError(fail.message))} /></label>
    {photo && <button type="button" className="text-button" onClick={() => setPhoto('')}>Remove photo</button>}
    <fieldset><legend>Preferred travel style</legend><div className="chips">{['Early bird', 'Night owl', 'Planner', 'Spontaneous', 'Packed days', 'Slow days', ...vibes].map(style => <button key={style} type="button" className="chip" aria-pressed={styles.includes(style)} onClick={() => setStyles(styles.includes(style) ? styles.filter(tag => tag !== style) : [...styles, style])}>{style}</button>)}</div></fieldset>
    <label>Dietary needs<input name="dietary" defaultValue={profile.dietary} maxLength={180} /></label><label>Accessibility needs<input name="accessibility" defaultValue={profile.accessibility} maxLength={180} /></label><label>Quiet hours<input name="quiet" defaultValue={profile.quiet} placeholder="e.g. 10 PM – 8 AM" /></label>
    {error && <p role="alert">{error}</p>}<button className="primary" type="submit">Save profile</button>
  </form>
}
export function Recap({ trip, story, go, notify, next, share, remix }: { trip: Trip; story: boolean; go: (path: string) => void; notify: Notify; next: () => void; share: () => void; remix: () => void }) {
  const [slide, setSlide] = useState(0)
  const isNYC = trip.id === 'nyc'
  const pictures = isNYC ? [images.nyc, images.rooftop, images.pizza, images.coffee] : [...new Set([...trip.cover, ...trip.pins.map(pin => pin.photo).filter(Boolean) as string[]])]
  const count = isNYC ? '4 days, 7 friends, 11 spots' : trip.length + ' days, ' + trip.people.length + ' travelers, ' + trip.items.filter(item => item.day >= 0).length + ' spots'
  async function shareStory() {
    try {
      const image = new Image(); image.src = photoPath(pictures[slide] || pictures[0]); await image.decode()
      const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#1f2b25'; ctx.fillRect(0, 0, 1080, 1920)
      ctx.fillStyle = '#f2f4ef'; ctx.font = '55px sans-serif'; ctx.fillText('joliday', 90, 158)
      ctx.font = '70px Georgia'; ctx.fillText(trip.name, 90, 300, 900)
      ctx.font = '38px sans-serif'; ctx.fillText(dates(trip), 90, 375, 900)
      const scale = Math.max(900 / image.width, 960 / image.height)
      ctx.save(); ctx.beginPath(); ctx.roundRect(90, 470, 900, 960, 50); ctx.clip()
      ctx.drawImage(image, 90 + (900 - image.width * scale) / 2, 470 + (960 - image.height * scale) / 2, image.width * scale, image.height * scale); ctx.restore()
      ctx.font = '54px Georgia'; ctx.fillText(count, 90, 1570, 900)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
      if (!blob) throw new Error()
      const file = new File([blob], 'joliday-story.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
      else { const url = URL.createObjectURL(file); Object.assign(document.createElement('a'), { href: url, download: file.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); notify('Story image saved.') }
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) notify('Couldn’t save the story image.') }
  }
  if (story) return <div className="screen story-screen"><div className="story-progress">{pictures.map((_, index) => <button key={index} aria-label={'Show slide ' + (index + 1)} aria-current={index === slide ? 'step' : undefined} onClick={() => setSlide(index)} />)}</div>
    <div className="story-brand"><span><PlaneMark size={17} />joliday</span><button className="icon-button" aria-label="Close story" onClick={() => go('/trip/' + trip.id + '/recap')}><X /></button></div>
    <Header large title={trip.name} subtitle={dates(trip) + (isNYC ? ', 2026' : '')} />
    <div className="story-photo"><img src={photoPath(pictures[slide] || pictures[0])} alt={trip.destination} /><button aria-label="Previous slide" onClick={() => setSlide((slide + pictures.length - 1) % pictures.length)}><ArrowLeft size={18} /></button><button aria-label="Next slide" onClick={() => setSlide((slide + 1) % pictures.length)}><ArrowRight size={18} /></button></div>
    <h2>{count}{isNYC ? ', and one very good pizza.' : '.'}</h2>
    {isNYC && <><div className="story-highlight"><img src={photoPath(images.pizza)} alt="" /><div><small>Best bite</small><strong>L’industrie pepperoni slices</strong><small>Loved by 6 of 7</small></div></div><dl><div><dt>MVP navigator</dt><dd>Jessica</dd></div><div><dt>Most likely to be late</dt><dd>Tessa</dd></div></dl></>}
    <div className="button-row story-actions"><button className="rose" onClick={() => void shareStory()}>Share to Stories</button><button className="btn-outline" onClick={next}>Where next?</button></div>
  </div>
  return <div className="screen"><Header title={trip.name} subtitle={count} back={() => go(isNYC ? '/trip/nyc/plan' : '/you')} action={<button className="icon-button" aria-label="Share recap" onClick={() => void shareStory()}><Share /></button>} />
    <Segmented options={['Board', 'Story']} value="Board" onChange={value => { if (value === 'Story') go('/trip/' + trip.id + '/story') }} />
    {isNYC ? <div className="recap-grid"><div>
      <figure><img className="tall" src={photoPath(images.rooftop)} alt="Manhattan skyline at sunset" /><figcaption><small>Best view</small><strong>Sunset from the rooftop, night two</strong></figcaption></figure>
      <section className="card compact stack"><p className="muted">Song on repeat</p><h2>“Empire State of Mind”</h2><p className="muted">Jay-Z and Alicia Keys, played 14 times</p></section>
      <section className="card compact stack"><p className="muted">Group awards</p><div className="row-between"><span>MVP navigator</span><strong>Jessica</strong></div><div className="row-between rule"><span>Always late</span><strong>Tessa</strong></div></section>
    </div><div>
      <figure><img src={photoPath(images.pizza)} alt="Pepperoni pizza with basil" /><figcaption><small>Best bite</small><strong>L’industrie pepperoni slices</strong><small>Loved by 6 of 7</small></figcaption></figure>
      <section className="sage-card compact stack"><p className="muted">Best adventure</p><h2>Biking the Brooklyn Bridge at sunrise</h2><p className="muted">5 of 7 made it out of bed</p></section>
      <figure><img src={photoPath(images.coffee)} alt="Iced coffee and pastry" /><figcaption><small>Best coffee</small><strong>West Village mornings</strong></figcaption></figure>
    </div></div> : <div className="recap-grid">{pictures.map((src, index) => <figure key={src}><img src={photoPath(src)} alt={trip.destination} /><figcaption><strong>{index === 0 ? trip.destination : trip.pins.find(pin => pin.photo === src)?.title || 'Trip moments'}</strong></figcaption></figure>)}</div>}
    <div className="button-row"><button className="btn-outline" onClick={() => void shareStory()}><Download size={17} /> Save story image</button><button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/plan')}>View itinerary</button><button className="btn-outline" onClick={share}>Share itinerary</button><button className="primary" onClick={remix}>Remix itinerary</button></div>
  </div>
}

function yearlyTrips(trips: Trip[], year: number) {
  const all = trips.filter(trip => trip.start && Number(trip.start.slice(0, 4)) === year && statusOf(trip) !== 'Cancelled')
  const past = all.filter(trip => statusOf(trip) === 'Completed')
  const destinations = new Set(past.flatMap(trip => trip.destination.split(',').map(part => part.trim()).filter(Boolean)))
  const companions = new Set(past.flatMap(trip => trip.people.filter(person => person.name !== 'You' && person.rsvp !== 'out' && person.rsvp !== 'invited').map(person => person.id || person.name)))
  return { all, past, destinations: destinations.size, companions: companions.size, days: past.reduce((total, trip) => total + trip.length, 0) }
}

function RewindCard({ trips, go }: { trips: Trip[]; go: (path: string) => void }) {
  const year = new Date().getFullYear()
  const stats = yearlyTrips(trips, year)
  const cover = [...stats.past.slice(0, 3).map(trip => trip.cover[0]), images.nyc, images.pizza, images.coffee].slice(0, 3)
  return <section className="rewind"><Cover photos={cover} small /><div><h2>Your {year} rewind</h2>
    <p>{stats.past.length} completed {stats.past.length === 1 ? 'trip' : 'trips'} · {stats.destinations} {stats.destinations === 1 ? 'destination' : 'destinations'}</p>
    <div className="button-row"><button className="rose" onClick={() => go('/rewind')}><Play size={16} fill="currentColor" /> View rewind</button>
      <button className="btn-outline" onClick={() => go('/saved-ideas')}><Globe size={17} /> {year + 1} inspo</button></div>
  </div></section>
}

export function Rewind({ trips, go, notify }: { trips: Trip[]; go: (path: string) => void; notify: Notify }) {
  const now = new Date().getFullYear()
  const years = [...new Set([now, ...trips.filter(trip => trip.start).map(trip => Number(trip.start.slice(0, 4)))])].sort((a, b) => b - a)
  const [year, setYear] = useState(now)
  const [covers, saveCovers] = useStored<Record<number, string>>('joliday-rewind-covers', {})
  const chosen = covers[year] || ''
  const setChosen = (photo: string) => saveCovers(current => ({ ...current, [year]: photo }))
  const [view, setView] = useState('Board')
  const stats = yearlyTrips(trips, year)
  const candidates = [...new Set(stats.past.flatMap(trip => [trip.cover[0], ...trip.pins.flatMap(pin => pin.photo ? [pin.photo] : [])]))].filter(Boolean)
  const photos = [...new Set([chosen || candidates[0], ...candidates, images.nyc, images.coffee, images.pizza].filter(Boolean))]
  const title = year + ' travel rewind'
  const caption = stats.past.length + ' trips · ' + stats.days + ' travel days · ' + stats.destinations + ' destinations'
  async function share() {
    try {
      const pictures = await Promise.all(photos.slice(0, 3).map(async source => { const photo = new Image(); photo.src = photoPath(source); await photo.decode(); return photo }))
      const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920
      const context = canvas.getContext('2d')!
      context.fillStyle = '#1f2b25'; context.fillRect(0, 0, 1080, 1920)
      context.fillStyle = '#f2f4ef'; context.font = '70px Georgia'; context.fillText(title, 70, 165, 940)
      context.font = '42px sans-serif'; context.fillText(caption, 70, 247, 940)
      const slots = [[70, 330, 940, 650], [70, 1004, 455, 560], [555, 1004, 455, 560]]
      pictures.forEach((photo, index) => {
        const [x, y, w, h] = slots[index]
        const scale = Math.max(w / photo.width, h / photo.height)
        context.save(); context.beginPath(); context.roundRect(x, y, w, h, 32); context.clip()
        context.drawImage(photo, x + (w - photo.width * scale) / 2, y + (h - photo.height * scale) / 2, photo.width * scale, photo.height * scale)
        context.restore()
      })
      context.font = '42px Georgia'; context.fillText(stats.companions + ' travel companions', 70, 1675, 940)
      context.font = '36px sans-serif'; context.fillText('Joliday', 70, 1770, 940)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
      if (!blob) throw new Error()
      const file = new File([blob], 'joliday-rewind-' + year + '.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
      else { const url = URL.createObjectURL(file); Object.assign(document.createElement('a'), { href: url, download: file.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); notify('Rewind story downloaded.') }
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) notify('Couldn’t create the rewind story.') }
  }
  return <div className={'screen ' + (view === 'Story' ? 'rewind-story' : '')}><Header title={title} back={() => go('/you')} />
    <div className="row-between"><Segmented options={['Board', 'Story']} value={view} onChange={setView} /><select aria-label="Rewind year" className="rewind-year" value={year} onChange={event => setYear(Number(event.target.value))}>{years.map(value => <option key={value}>{value}</option>)}</select></div>
    <div className="card cover-card"><Cover photos={photos.slice(0, 3)} /></div>
    <section className="card compact stack"><h3>{caption}</h3><p>{stats.companions} travel companions{stats.all.length > stats.past.length ? ' · ' + (stats.all.length - stats.past.length) + ' other trips on your calendar' : ''}</p>
      <button className="primary left" onClick={() => void share()}><Share size={17} /> Share rewind story</button></section>
    {view === 'Board' && <>
      <div className="button-row"><label className="btn-outline file-button"><ImagePlus size={17} /> Upload cover<input type="file" accept="image/*" onChange={event => {
        const file = event.target.files?.[0]
        if (file) void readPhoto(file).then(setChosen, error => notify(error.message))
      }} /></label><button className="btn-outline" onClick={() => { const choices = [...candidates, images.nyc, images.lisbon, images.guatemala]; setChosen(choices[(choices.indexOf(photos[0]) + 1) % choices.length]) }}><Sparkles size={17} /> Generate collage</button></div>
      {!!candidates.length && <div className="horizontal rewind-choices">{candidates.slice(0, 10).map((source, index) => <button key={source} aria-label={'Use photo ' + (index + 1)} aria-pressed={photos[0] === source} onClick={() => setChosen(source)}><img src={photoPath(source)} alt="" /></button>)}</div>}
      <h2 className="interface-title">Trips from {year}</h2>
      {stats.past.map(trip => <button className="card list-link" key={trip.id} onClick={() => go('/trip/' + trip.id + '/recap')}><MapPin size={18} /><span><strong>{trip.name}</strong><small>{dates(trip)}</small></span><ChevronRight size={18} /></button>)}
      {!stats.past.length && <p className="muted">Completed trips from this year will appear here.</p>}
    </>}
  </div>
}
