import { photoPath } from './paths'
import { useMemo, useState, type FormEvent } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowUpRight, CalendarDays, CalendarPlus, Camera, Check, ChevronRight, Clipboard, Compass, Download, ExternalLink, ImagePlus, Link2, MapPin, Navigation, Plane, Plus, Share, SlidersHorizontal, Wallet } from 'lucide-react'
import { coverFor, images, me, uid, type Poll, type Trip } from './data'
import { Avatar, AvatarStack, Badge, Cover, External, Header, calendarUrl, dates, dayName, downloadCalendar, flights, googleSearch, readPhoto, safeUrl, statusOf, timeLabel } from './ui'
import { PollCard, cast, patchPoll, planB, SingleInput, suggestOption, type ChangeTrip, type Notify, type PlannerProps } from './Planner'

export type TripProps = PlannerProps & { share: (mode: 'join' | 'view') => Promise<void>; isOrganizer: boolean; budget: string; saveBudget: (value: string) => void; budgetBand?: number | null; profileCity: string; roster?: Trip['people']; onAvailability?: (day: string, state?: 'free' | 'maybe' | 'busy') => void; availabilityCounts?: Record<string, {free: number; maybe: number; busy: number}>; memberAvailability?: Record<string, NonNullable<Trip['availability']>> }
export function Overview({ trip, change, open, notify, go, share, isOrganizer, profileCity, onAvailability, availabilityCounts, memberAvailability }: TripProps) {
  const status = statusOf(trip)
  const publish = () => {
    if (!trip.destination || !trip.start || !trip.end) { open('Choose dates and a destination', close => <TripForm trip={trip} save={update => { change(update); close() }} />); return }
    change(current => ({ ...current, status: 'Confirmed' })); notify('Trip locked in.')
  }
  return <div className="stack">
    <div className={'card cover-card ' + (status === 'Confirmed' ? 'confirmed-cover' : '')}><Cover photos={trip.cover} /></div>
    <div className="row-between"><div><p><strong>{trip.destination || 'Destination TBD'}</strong></p><p className="muted">{dates(trip)}</p></div><Badge status={status} /></div>
    <AvatarStack people={trip.people} onClick={() => go('/trip/' + trip.id + '/people')} />
    <div className="button-row">
      {status === 'Happening' && <button className="primary" onClick={() => go('/trip/' + trip.id + '/today')}>Open today’s plan</button>}
      {['Planning', 'Idea'].includes(status) && isOrganizer && <button className="rose" onClick={publish}>Lock it in</button>}
      <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/plan')}>Open itinerary</button>
      <button className="btn-outline" onClick={() => void share('join')}><Share size={17} /> Invite friends</button>
    </div>
    <section className="card compact stack"><h3>Decisions</h3>
      {([['Destination', trip.destination], ['Dates', trip.start ? dates(trip) : ''], ['Stay', trip.stay], ['Travel', trip.flightBudget]] as [string, string | undefined][]).map(([label, value]) => <div className="row-between rule" key={label}><span>{label}</span><strong className={value ? 'success-text' : 'muted'}>{value ? <><Check size={16} className="inline-icon" /> {value}</> : 'Still open'}</strong></div>)}
      {isOrganizer && <button className="text-button" onClick={() => open('Edit trip', close => <TripForm trip={trip} save={update => { change(update); notify('Trip updated.'); close() }} />)}><SlidersHorizontal size={17} /> Edit trip details</button>}
    </section>
    <Availability trip={trip} change={change} open={open} notify={notify} onAvailability={onAvailability} availabilityCounts={availabilityCounts} memberAvailability={memberAvailability} />
    {trip.note && <div className="card compact stack"><h3>Pinned note</h3><p>{trip.note}</p></div>}
    {trip.polls.some(poll => !poll.closed && !(Date.parse(poll.deadline) <= Date.now())) && <button className="card list-link" onClick={() => go('/trip/' + trip.id + '/votes')}><Check size={19} /><span><strong>Open votes</strong><small>Help make a decision</small></span><ChevronRight size={19} /></button>}
    <div className="button-row">
      <External href={trip.destination ? flights(profileCity || 'your city', trip.destination, trip.start, trip.end) : undefined}><Plane size={17} /> Google Flights</External>
      <External href={calendarUrl(trip)}><CalendarPlus size={17} /> Google Calendar</External>
      {trip.start && <button className="btn-outline" onClick={() => downloadCalendar(trip)}><Download size={17} /> Download .ics</button>}
      {trip.arrivals && <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/arrivals')}><Plane size={17} /> Arrivals</button>}
      {trip.id === 'nyc' || status === 'Completed' ? <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/recap')}>View recap</button> : null}
      {isOrganizer && <button className="btn-outline" onClick={() => void share('view')}><Link2 size={16} /> Share itinerary</button>}
      {isOrganizer && trip.shareCode && <button className="text-button" onClick={() => { change(current => ({ ...current, shareCode: undefined })); notify('Read-only link turned off.') }}>Turn off itinerary link</button>}
      {isOrganizer && <button className="text-button" onClick={() => open('Archive trip?', close => <div className="stack"><p>Archived trips disappear from your main views.</p><button className="primary" onClick={() => { change(current => ({ ...current, archived: true })); close(); go('/'); notify('Trip archived.', () => change(current => ({ ...current, archived: false }))) }}>Archive trip</button></div>)}>Archive trip</button>}
    </div>
  </div>
}
function TripForm({ trip, save }: { trip: Trip; save: (fn: (trip: Trip) => Trip) => void }) {
  const [error, setError] = useState('')
  const [cover, setCover] = useState(trip.cover)
  const [start, setStart] = useState(trip.start)
  const [end, setEnd] = useState(trip.end)
  const attach = (file: File | undefined) => void readPhoto(file).then(photo => setCover([photo, ...cover].slice(0, 3)), fail => setError(fail.message))
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const get = (field: string) => String(data.get(field) || '').trim()
    const name = get('name')
    if (!name) { setError('Enter a trip name.'); return }
    if ((!start && end) || (start && end && (end < start || differenceInCalendarDays(parseISO(end), parseISO(start)) > 59))) { setError('Choose a valid range of up to 60 days.'); return }
    const destination = get('destination')
    save(current => {
      const length = start && end ? differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 : current.length
      return { ...current, name, destination, cover, start, end: end || start, length, dateLabel: undefined, dateShort: undefined, month: undefined,
        stay: get('stay'), flightBudget: get('flightBudget'), note: get('note'), status: current.status === 'Idea' && (start || destination) ? 'Planning' : current.status === 'Confirmed' && (!start || !destination) ? 'Planning' : current.status,
        items: current.items.map(item => item.day >= length ? { ...item, day: -1 } : item) }
    })
  }}>
    <label>Trip name<input required name="name" maxLength={100} defaultValue={trip.name} /></label>
    <label>Destination<input name="destination" maxLength={100} defaultValue={trip.destination} onBlur={event => { if (event.target.value && event.target.value !== trip.destination && cover === trip.cover) setCover(coverFor(event.target.value)) }} /></label>
    <div className="form-grid"><label>Start date<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label><label>End date<input type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label></div>
    <label>Where you’re staying<input name="stay" defaultValue={trip.stay} maxLength={120} /></label>
    <label>Roundtrip flight budget<input name="flightBudget" defaultValue={trip.flightBudget} maxLength={100} placeholder="e.g. $450–600" /></label>
    <label>Pinned note<textarea name="note" defaultValue={trip.note} maxLength={600} /></label>
    <Cover photos={cover} small /><div className="button-row"><button className="btn-outline" type="button" onClick={() => setCover([...cover.slice(1), cover[0]])}>Shuffle cover</button>
    <label className="btn-outline file-button"><ImagePlus size={18} /> Upload photo<input type="file" accept="image/*" onChange={event => attach(event.target.files?.[0])} /></label></div>
    {error && <p role="alert" className="form-error">{error}</p>}<button className="primary" type="submit">Save changes</button>
  </form>
}
export function Availability({ trip, change, open, notify, onAvailability, availabilityCounts, memberAvailability }: Pick<TripProps, 'trip' | 'change' | 'open' | 'notify' | 'onAvailability' | 'availabilityCounts' | 'memberAvailability'>) {
  const [month, setMonth] = useState(() => trip.start ? parseISO(trip.start) : new Date())
  const days = useMemo(() => Array.from({ length: 21 }, (_, index) => addDays(month, index)), [month])
  const members = memberAvailability ? Object.values(memberAvailability) : [trip.availability || {}]
  const count = days.map((day, index) => {
    const window = days.slice(index, index + Math.min(trip.length, 21))
    const keys = window.map(date => format(date, 'yyyy-MM-dd'))
    return {
      start: day, end: window.at(-1)!, length: window.length,
      free: members.filter(availability => keys.every(key => availability[key] === 'free')).length,
      maybe: members.reduce((total, availability) => total + keys.filter(key => availability[key] === 'maybe').length, 0),
    }
  }).filter(window => window.length === trip.length && window.free > 0).sort((a, b) => b.free - a.free || a.maybe - b.maybe).slice(0, 3)
  return <section className="card compact stack"><div className="row-between"><h3>Date availability</h3><button className="text-button" onClick={() => open('Choose a date', close => <form className="form-stack" onSubmit={event => { event.preventDefault(); const value = String(new FormData(event.currentTarget).get('date')); if (value) setMonth(parseISO(value)); close() }}><label>Start from<input type="date" name="date" required /></label><button className="primary">Show dates</button></form>)}><CalendarDays size={16} /> {format(month, 'MMM yyyy')}</button></div>
    <p className="muted">Tap a date to cycle through Free, Maybe, and Busy.</p><div className="availability">{days.map(day => {
      const key = format(day, 'yyyy-MM-dd')
      const value = trip.availability?.[key]
      return <button key={key} className={'availability-day ' + (value || '')} aria-label={format(day, 'MMMM d') + ', ' + (value || 'unmarked') + (availabilityCounts?.[key] ? ', ' + availabilityCounts[key].free + ' travelers free' : '')} title={availabilityCounts?.[key] ? availabilityCounts[key].free + ' free · ' + availabilityCounts[key].maybe + ' maybe' : undefined} onClick={() => {
        const next = value === 'busy' ? undefined : value === 'free' ? 'maybe' : value === 'maybe' ? 'busy' : 'free'
        if (onAvailability) { onAvailability(key, next); return }
        change(current => {
        const availability = { ...current.availability }
        if (value === 'busy') delete availability[key]
        else availability[key] = value === 'free' ? 'maybe' : value === 'maybe' ? 'busy' : 'free'
        return { ...current, availability }
      })}}><small>{format(day, 'EEEEE')}</small><strong>{day.getDate()}</strong>{availabilityCounts?.[key]?.free ? <span className="free-count">{availabilityCounts[key].free}</span> : null}</button>
    })}</div>
    {count.length > 0 && <><p className="muted">{availabilityCounts ? 'Best windows for the group' : 'Best windows from your availability'}</p><div className="chips">{count.map(window => <span className="chip static" key={window.start.toISOString()}>{format(window.start, 'MMM d')}–{format(window.end, 'd')}</span>)}</div>
    <button className="btn-outline" onClick={() => { change(current => ({ ...current, polls: [...current.polls, { id: uid(), question: 'Which dates work?', deadline: new Date(Date.now() + 172800000).toISOString(), options: count.map(window => ({ label: format(window.start, 'MMM d') + ' – ' + format(window.end, 'MMM d'), start: format(window.start, 'yyyy-MM-dd'), end: format(window.end, 'yyyy-MM-dd'), votes: 0 })) }] })); notify('Date vote created.') }}>Create a vote from these dates</button></>}
  </section>
}
export function Votes({ trip, change, open, notify, isOrganizer, go, vote }: TripProps) {
  return <div className="stack">
    {trip.polls.map(poll => <div className="stack" key={poll.id}>
      <PollCard poll={poll} vote={index => vote ? vote(poll, index) : cast(change, poll.id, index)} suggest={() => suggestOption(open, change, poll, notify)} pick={isOrganizer ? index => {
        const { start, end } = poll.options[index]
        change(current => {
          const polls = current.polls.map(entry => entry.id === poll.id ? { ...entry, winner: index } : entry)
          if (!start || !end) return { ...current, polls }
          const length = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1
          return { ...current, polls, start, end, length, dateLabel: undefined, dateShort: undefined, status: current.status === 'Idea' ? 'Planning' : current.status,
            items: current.items.map(item => item.day >= length ? { ...item, day: -1 } : item) }
        })
        notify(start ? 'Winning dates added to the trip.' : 'Option selected.')
      } : undefined} />
      {isOrganizer && !poll.closed && <button className="text-button left" onClick={() => { patchPoll(change, poll.id, current => ({ ...current, closed: true })); notify('Vote closed.') }}>Close vote</button>}
    </div>)}
    {!trip.polls.length && <div className="card empty"><Clipboard /><h3>No votes yet</h3><p>Make a decision together.</p></div>}
    <div className="button-row"><button className="primary" onClick={() => open('Create a vote', close => <PollForm save={poll => {
      change(current => ({ ...current, polls: [...current.polls, poll] })); close(); notify('Vote created.')
    }} />)}><Plus size={17} /> Create vote</button>
    {trip.arrivals && <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/arrivals')}><Plane size={17} /> See arrivals</button>}</div>
  </div>
}
export function PollForm({ save }: { save: (poll: Poll) => void }) {
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); const f = new FormData(event.currentTarget); const question = String(f.get('question')).trim()
    const options = [...new Set(String(f.get('options')).split('\n').map(label => label.trim()).filter(Boolean))].slice(0, 12)
    const deadline = f.get('deadline') ? new Date(String(f.get('deadline'))) : new Date(Date.now() + 172800000)
    if (!question || options.length < 2 || deadline.getTime() <= Date.now()) { setError('Enter a question, two different options, and a future deadline.'); return }
    save({ id: uid(), question, options: options.map(label => ({ label, votes: 0 })), deadline: deadline.toISOString(), multiple: f.has('multiple'), anonymous: f.has('anonymous'), reveal: f.has('reveal') })
  }}>
    <label>Question<input name="question" required maxLength={140} placeholder="Where should we stay?" /></label>
    <label>Options, one per line<textarea name="options" rows={4} required maxLength={900} placeholder={'Option 1\nOption 2'} /></label>
    <label>Deadline (defaults to 48 hours)<input type="datetime-local" name="deadline" /></label>
    <label className="checkbox"><input type="checkbox" name="multiple" /> Allow multiple choices</label>
    <label className="checkbox"><input type="checkbox" name="anonymous" /> Anonymous ballot</label>
    <label className="checkbox"><input type="checkbox" name="reveal" /> Hide counts until the vote closes</label>
    {error && <p className="form-error" role="alert">{error}</p>}<button className="primary">Create vote</button>
  </form>
}
const rsvp = { confirmed: 'Confirmed', in: 'In', maybe: 'Maybe', invited: 'Invited', out: 'Can’t make it' }
export function People({ trip, change, open, notify, share, go, roster }: TripProps) {
  return <div className="stack"><div className="button-row"><button className="primary" onClick={() => void share('join')}><Share size={18} /> Invite friends</button>
    {trip.arrivals && <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/arrivals')}><Plane size={17} /> Arrivals</button>}</div>
    <div className="card divided">{(roster || trip.people).map(person => <div className="person-row" key={person.name}><Avatar person={person} /><div><strong>{person.name}</strong><small>{[person.city, person.role].filter(Boolean).join(' · ')}</small></div><span className="muted">{rsvp[person.rsvp]}</span></div>)}</div>
    <button className="btn-outline" onClick={() => open('Your travel details', close => <SingleInput label="Your departure city" initial={trip.people.find(p => p.name === 'You')?.city} submitLabel="Save city" submit={city => {
      change(current => ({ ...current, people: current.people.map(person => person.name === 'You' ? { ...person, city } : person) })); close(); notify('Departure city saved.')
    }} />)}>Edit my departure city</button>
  </div>
}
export function Arrivals({ trip, go, change, open, notify }: PlannerProps) {
  const list = [...trip.arrivals || []].sort((a, b) => a.minutes - b.minutes)
  const ride = list.filter(entry => entry.status.startsWith('AUS') && Math.abs(entry.minutes - 300) <= 10)
  const suggested = ride.length === 3 && ride.map(entry => entry.person.initials).join(',') === 'JL,DW,AK'
  return <div className="screen arrivals-screen"><Header title={trip.name} subtitle={trip.id === 'austin' ? 'Arrivals, Fri Sep 18' : 'Arrivals'} back={() => go('/trip/' + trip.id + '/people')}
    action={<button className="icon-button" aria-label="Add arrival" onClick={() => open('Add an arrival', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget); const name = String(data.get('name')).trim(); const route = String(data.get('route')).trim(); const time = String(data.get('time'))
      if (!name || !time) return
      const [hour, minute] = time.split(':').map(Number)
      const entry = { person: { ...me, name, initials: name.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase() }, route, time: timeLabel(time), status: String(data.get('status')).trim(), minutes: hour * 60 + minute - 720 }
      change(current => ({ ...current, arrivals: [...current.arrivals || [], entry] })); close(); notify('Arrival added.')
    }}><label>Traveler<input name="name" required maxLength={80} /></label><label>Origin and flight or transport<input name="route" required maxLength={120} /></label><label>Local arrival time<input type="time" name="time" required /></label><label>Airport or status<input name="status" maxLength={80} placeholder="AUS, on time" /></label><button className="primary">Add arrival</button></form>)}><Plus /></button>} />
    <div className="card arrivals-chart compact"><h2 className="eyebrow">Who lands when</h2><div className="arrival-line">{list.map((arrival, index) => {
      const prev = list[index - 1]
      const left = Math.min(95, Math.max(6, arrival.minutes / 4.2))
      const overlap = prev && arrival.minutes - prev.minutes < 35
      return <span className="arrival-marker" key={arrival.person.name + index} style={{ left: (overlap ? Math.min(92, left + (index === 3 ? 8 : 3)) : left) + '%' }}><Avatar person={arrival.person} /></span>
    })}</div><div className="row-between muted"><span>12 PM</span><span>3 PM</span><span>7 PM</span></div></div>
    {suggested && <div className="sage-card compact stack ride-card"><p>You, Daniel, and Ana land at AUS within 15 minutes of each other.</p><button className="primary" onClick={() => open('Share a ride', () => <div className="stack"><p>Meet Daniel and Ana at Austin–Bergstrom after baggage claim.</p><External href={googleSearch('Austin-Bergstrom International Airport rideshare pickup')}><MapPin size={18} /> Find pickup on Google Maps</External><a className="btn-outline" href={'sms:?body=' + encodeURIComponent('Want to meet at AUS after baggage claim and share a ride? We all land around 5 PM.')}>Draft a text to the group</a></div>)}>Share a ride from the airport</button></div>}
    <div className="card divided">{list.map((arrival, index) => <div className="arrival-row" key={arrival.person.name + index}><Avatar person={arrival.person} /><div><strong>{arrival.person.name}</strong><small>{arrival.route}</small></div><div className="arrival-time"><strong>{arrival.time}</strong><small className={arrival.status.includes('late') ? 'warn-text' : arrival.status.includes('on time') ? 'success-text' : ''}>{arrival.status}</small></div></div>)}
    {trip.id === 'austin' && <div className="arrival-row reminder-row"><AvatarStack people={trip.people.filter(person => ['PS', 'TN'].includes(person.initials))} /><p className="muted">Priya and Tessa haven’t added travel yet</p><button className="btn-outline" onClick={() => open('Remind Priya and Tessa', () => <div className="stack"><p>Ask them to add their arrival details when they have a moment.</p><a className="primary" href={'sms:?body=' + encodeURIComponent('When you have a chance, could you add your Austin arrival details to Joliday?')}>Open messages</a></div>)}>Remind</button></div>}
    </div>
  </div>
}
export function Inspo({ trip, change, open, notify, go }: PlannerProps) {
  return <div className="stack"><p className="muted">Save the places, photos, and ideas you want to come back to.</p>
    <div className="button-row"><button className="primary" onClick={() => open('Add an inspiration link', close => <PinForm save={pin => { change(current => ({ ...current, pins: [...current.pins, { ...pin, id: uid() }] })); close(); notify('Saved to your board.') }} />)}><Link2 size={18} /> Paste a link</button>
    <label className="btn-outline file-button"><Camera size={18} /> Upload photo<input type="file" accept="image/*" onChange={event => {
      const file = event.target.files?.[0]; if (!file) return
      void readPhoto(file).then(photo => {
        change(current => ({ ...current, pins: [...current.pins, { id: uid(), title: file.name.replace(/\.[^.]+$/, ''), photo, source: 'Photo' }] })); notify('Photo saved.')
      }, error => notify(error.message))
    }} /></label></div>
    {!trip.pins.length ? <div className="card empty"><Compass /><h3>Your board is empty</h3><p>Try saving a restaurant from Beli or a video from TikTok.</p></div> : <div className="recap-grid pin-grid">{trip.pins.map(pin => <article className="card pin-card" key={pin.id}>{pin.photo && <img src={photoPath(pin.photo)} alt="" loading="lazy" />}<div className="compact stack"><small>{pin.source}</small><strong>{pin.title}</strong>
      <div className="button-row">{pin.url && <External href={safeUrl(pin.url)}><ExternalLink size={15} /> Open</External>}<button className="text-button" onClick={() => { change(current => ({ ...current, items: [...current.items, { id: uid(), title: pin.title, photo: pin.photo, url: pin.url, day: -1, block: 'Morning' }] })); notify('Added to Ideas.'); go('/trip/' + trip.id + '/plan/day/-1') }}>Add to Ideas</button></div>
      {pin.photo && <button className="text-button left" onClick={() => { change(current => ({ ...current, cover: [pin.photo!, ...current.cover.filter(photo => photo !== pin.photo)].slice(0, 3) })); notify('Cover updated.') }}>Use as cover</button>}
      <button className="text-button left" onClick={() => { change(current => ({ ...current, pins: current.pins.filter(entry => entry.id !== pin.id) })); notify('Pin removed.') }}>Remove</button></div></article>)}</div>}
  </div>
}
function PinForm({ save }: { save: (pin: Trip['pins'][number]) => void }) {
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const url = safeUrl(String(data.get('url')))
    if (!url) { setError('Enter a link beginning with https://.'); return }
    const host = new URL(url).hostname.replace(/^www\./, '')
    const source = ({ 'tiktok.com': 'TikTok', 'instagram.com': 'Instagram', 'pinterest.com': 'Pinterest', 'pin.it': 'Pinterest', 'beliapp.com': 'Beli' } as Record<string, string>)[host.split('.').slice(-2).join('.')] || 'Web'
    save({ id: uid(), title: String(data.get('title')).trim() || host, url, source })
  }}><label>Link<input name="url" type="url" required placeholder="https://…" /></label><label>Title (optional)<input name="title" maxLength={110} /></label>{error && <p role="alert">{error}</p>}<button className="primary">Save pin</button></form>
}
export function Packing({ trip, change, open, notify }: PlannerProps) {
  return <div className="stack">{[false, true].map(personal => <section className="card compact stack" key={String(personal)}><h3>{personal ? 'Personal items' : 'Shared items'}</h3>
    {trip.packing.map((item, index) => !!item.personal === personal && <label className="checkbox rule" key={index}><input type="checkbox" checked={item.done} onChange={() => change(current => ({ ...current, packing: current.packing.map((entry, i) => i === index ? { ...entry, done: !entry.done } : entry) }))} /><span>{item.label}{item.assigned && <small>{item.assigned}</small>}</span></label>)}
    <button className="text-button left" onClick={() => open(personal ? 'Add a personal item' : 'Add a shared item', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget); const label = String(data.get('item')).trim()
      if (!label) return
      change(current => ({ ...current, packing: [...current.packing, { label, done: false, personal, assigned: personal ? undefined : String(data.get('assigned') || '').trim() }] })); close(); notify('Packing item added.')
    }}><label>Item<input name="item" required maxLength={100} /></label>{!personal && <label>Assign to<select name="assigned"><option value="">Anyone</option>{trip.people.map(person => <option key={person.name}>{person.name}</option>)}</select></label>}<button className="primary">Add packing item</button></form>)}><Plus size={17} /> Add item</button>
  </section>)}</div>
}
export function Budget({ trip, change, open, notify, budget, saveBudget, budgetBand, profileCity, isOrganizer }: TripProps) {
  const currency = trip.currency || 'USD'
  const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0)
  const travelers = trip.people.filter(person => person.rsvp !== 'out').map(person => person.name)
  const balances = travelers.map(name => ({
    name,
    balance: trip.expenses.reduce((sum, expense) => sum + (expense.payer === name ? expense.amount : 0) - (expense.split ? expense.split[name] ?? 0 : expense.amount / travelers.length), 0),
  }))
  const addExpense = (event: FormEvent<HTMLFormElement>, close: () => void) => {
    event.preventDefault(); const data = new FormData(event.currentTarget)
    const label = String(data.get('label')).trim(); const payer = String(data.get('payer')); const amount = Number(data.get('amount'))
    if (!label || !Number.isFinite(amount) || amount <= 0) return
    change(current => ({ ...current, expenses: [...current.expenses, { label, amount, payer }] })); close(); notify('Expense added.')
  }
  return <div className="stack">
    <div className="card compact stack"><h3>Roundtrip flights</h3><p>{trip.flightBudget || 'Set a flight budget after comparing prices from your departure city.'}</p>
      <div className="button-row"><External href={trip.destination ? flights(profileCity || 'your city', trip.destination, trip.start, trip.end) : undefined}><Plane size={17} /> Compare Google Flights</External><External href="https://travel.capitalone.com/">Capital One Travel <ArrowUpRight size={15} /></External></div>
      {isOrganizer && <button className="text-button left" onClick={() => open('Flight budget', close => <SingleInput label="Estimated roundtrip price per person" initial={trip.flightBudget} submitLabel="Save estimate" submit={flightBudget => { change(current => ({ ...current, flightBudget })); close(); notify('Flight budget saved.') }} />)}>Edit flight budget</button>}</div>
    <section className="card compact stack"><h3>Private budget comfort</h3><p className="muted">Only you see your number. The group sees an anonymous comfort range after at least three members respond.</p>
      {budgetBand != null && <p><strong>Group comfort range</strong> · Up to {money(budgetBand)} per person</p>}
      <form className="form-stack" onSubmit={event => { event.preventDefault(); saveBudget(String(new FormData(event.currentTarget).get('amount') || '')) }}>
        <label>Your maximum per person ({currency})<input key={budget} name="amount" type="number" min="0" max="1000000" defaultValue={budget} /></label><button className="btn-outline">Save private budget</button>
      </form></section>
    <section className="card compact stack"><div className="row-between"><h3>Shared expenses</h3><strong>{money(total)}</strong></div>{trip.expenses.map((expense, index) => <div key={index} className="row-between rule"><div><strong>{expense.label}</strong><small>Paid by {expense.payer} · split equally</small></div><span>{money(expense.amount)}</span></div>)}
      {!trip.expenses.length && <p className="muted">No expenses added yet.</p>}
      <button className="text-button left" onClick={() => open('Add shared expense', close => <form className="form-stack" onSubmit={event => addExpense(event, close)}><label>What was it for?<input name="label" required maxLength={100} /></label><label>Amount ({currency})<input name="amount" type="number" required min=".01" max="1000000" step=".01" /></label><label>Paid by<select name="payer">{travelers.map(name => <option key={name}>{name}</option>)}</select></label><p className="muted">Split equally among {travelers.length} travelers.</p><button className="primary"><Wallet size={18} /> Add expense</button></form>)}><Plus size={17} /> Add expense</button>
    </section>
    {!!trip.expenses.length && <section className="card compact stack"><h3>Settle up</h3>{balances.map(({ name, balance }) => <div key={name} className="row-between rule"><span>{name}</span><span className={balance > 0 ? 'success-text' : 'muted'}>{balance > 0.005 ? 'Gets ' + money(balance) : balance < -0.005 ? 'Owes ' + money(-balance) : 'Settled'}</span></div>)}<div className="button-row"><External href="https://venmo.com/">Venmo</External><External href="https://www.paypal.com/">PayPal</External><External href="https://cash.app/">Cash App</External></div></section>}
  </div>
}
export function Today({ trip, change, open, notify, go }: PlannerProps) {
  const day = trip.start ? Math.max(0, Math.min(trip.length - 1, differenceInCalendarDays(new Date(), parseISO(trip.start)))) : 0
  const items = trip.items.filter(item => item.day === day)
  const next = items.find(item => !item.time || item.time >= format(new Date(), 'HH:mm')) || items[0]
  return <div className="stack"><div className="sage-card compact stack"><h3>{dayName(trip, day)} · Next up</h3>{next ? <><strong>{next.title}</strong><External href={googleSearch(next.address || next.title + ', ' + trip.destination)}><Navigation size={17} /> Directions</External></> : <p>No activities planned for this day.</p>}</div>
    {items.map(item => <div className="card compact stack" key={item.id}><strong>{item.title}</strong><small>{timeLabel(item.time) || item.block} · {item.area || trip.destination}</small><div className="button-row"><button className="btn-outline" onClick={() => go('/activity/' + trip.id + '/' + item.id)}>Details</button><button className="btn-outline" onClick={() => planB(open, item, change, notify, trip.destination)}>Something changed?</button></div></div>)}
    <External href={trip.destination ? 'https://www.google.com/search?q=' + encodeURIComponent(trip.destination + ' weather') : undefined}>Local forecast <ArrowUpRight size={15} /></External>
  </div>
}
export function PreviewTrip({ trip }: { trip: Trip }) {
  return <div className="stack"><div className="card cover-card"><Cover photos={trip.cover.length ? trip.cover : [images.nyc, images.coffee, images.pizza]} /></div><div className="row-between"><p>{trip.destination || 'Destination TBD'} · {dates(trip)}</p><Badge status={statusOf(trip)} /></div></div>
}
