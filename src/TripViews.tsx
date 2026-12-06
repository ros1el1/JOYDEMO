import { useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowUpRight, CalendarDays, CalendarPlus, Check, ChevronRight, Clipboard, Hotel, Link2, Map, MapPin, Navigation, Plane, Plus, Share, SlidersHorizontal, Sparkles } from 'lucide-react'
import { coverFor, images, uid, type PackingItem, type Person, type Poll, type RSVP, type Trip } from './data'
import { Avatar, AvatarStack, Badge, Cover, External, Header, calendarUrl, dates, dayName, googleSearch, statusOf, timeLabel } from './ui'
import { addDateOption, openTravel, TripForm } from './Logistics'
import { TripWeather } from './TripWeather'
import { itineraryStops, placeHref } from './itineraryStops'
import { tripStays } from './stayDetails'
import { editTransport, TransportList } from './Transport'
import { isDatePoll, isOpenPoll, isTemplatePoll, monthLabel, setTripDates } from './tripDetails'
import { starterItinerary, budgetSummary, highestEstimate, money, packingSection, packingSuggestions } from './planning'
import { PollCard, cast, patchPoll, planB, SingleInput, suggestOption, type OpenSheet, type PlannerProps } from './Planner'

export type TripProps = PlannerProps & {
  share: (mode: 'join' | 'view') => Promise<void>; isOrganizer: boolean; isInitiator: boolean;
  saveBudget: (value: string) => void; setRsvp: (status: RSVP) => void; profileCity: string; setHost: (person: Person, enabled: boolean) => void;
}
export function openRsvp(open: OpenSheet, attendance: string, setRsvp: (status: RSVP) => void) {
  open('Confirm your attendance?', close => <div className="stack">
    {([['in', 'Going'], ['maybe', 'Tentative'], ['out', 'Can’t make it']] as const).map(([value, label]) =>
      <button key={value} className="btn-outline left" aria-pressed={attendance === label} onClick={() => { setRsvp(value); close() }}>{label}</button>)}
  </div>)
}
export function Overview({ trip, change, open, notify, go, share, isOrganizer, budget, setRsvp }: TripProps) {
  const status = statusOf(trip)
  const stays = tripStays(trip)
  const route = '/trip/' + trip.id
  const response = trip.people.find(member => member.name === 'You')?.rsvp
  const attendance = response === 'out' ? 'Can’t make it' : response === 'maybe' ? 'Tentative' : response === 'confirmed' || response === 'in' ? 'Going' : ''
  const [coverIndex, setCoverIndex] = useState(0)
  const availablePhotos = [...new Set([...(trip.photos || []).map(photo => photo.src), ...trip.cover, ...coverFor(trip.destination, trip.tags, trip.type)])]
  const cover = Array.from({ length: 3 }, (_, index) => availablePhotos[(coverIndex + index) % availablePhotos.length]).filter(Boolean)
  const edit = () => open('Edit trip details', close => <TripForm trip={trip} editStay={() => go(route + '/stay')} save={update => { change(update); notify('Trip updated.'); close() }} />)
  const startPlanning = () => {
    const draft = trip.items.some(item => item.day >= 0) ? [] : starterItinerary(trip, budget)
    change(current => current.status === 'Idea' ? { ...current, status: 'Planning', items: current.items.some(item => item.day >= 0) ? current.items : [...current.items, ...draft] } : current)
    notify('Trip moved to Planning.')
  }
  return <div className="stack">
    <div className={'card cover-card ' + (status === 'Confirmed' ? 'confirmed-cover' : '')}><Cover photos={cover} />{availablePhotos.length > 1 && <button className="btn-outline shuffle-photos" onClick={() => setCoverIndex(index => (index + 1) % availablePhotos.length)}>Shuffle photos</button>}</div>
    <div className="row-between"><div><p><strong>{trip.destination || 'Destination TBD'}</strong></p><p className="muted">{status === 'Idea' ? monthLabel(trip.targetMonth) || 'Saved for later' : dates(trip)}</p></div><Badge status={status} /></div>
    {!!trip.tags.length && <div className="chips" aria-label="Trip vibe">{trip.tags.map(tag => <span className="chip static" key={tag}>{tag}</span>)}</div>}
    {status === 'Idea' ? <>
      {trip.targetMonth && trip.planningBy && <p className="muted">Start planning by {monthLabel(trip.planningBy)}.</p>}
      <div className="button-row">{isOrganizer && <button className="primary" onClick={startPlanning}>Start planning</button>}
        <button className="btn-outline" onClick={() => go(route + '/ideas')}>Open Ideas</button>
        {isOrganizer && <button className="text-button" onClick={edit}>Edit trip details</button>}</div>
    </> : <>
      <AvatarStack people={trip.people} onClick={() => go(route + '/people')} />
      <div className="button-row">
        {status === 'Happening' && <button className="primary" onClick={() => go(route + '/today')}>Open today’s plan</button>}
        <button className="primary" onClick={() => openRsvp(open, attendance, setRsvp)}>{attendance ? 'RSVP · ' + attendance : 'Confirm your attendance?'}</button>
        <button className="btn-outline" onClick={() => go(route + '/plan')}>Open itinerary</button>
        <button className="btn-outline" onClick={() => void share('join')}><Share size={17} /> Invite friends</button>
      </div>
      <TripWeather trip={trip} />
      <section className="card compact stack"><h3>Trip details</h3>
        <div className="row-between rule"><span>Destination</span><strong>{trip.destination || 'Still open'}</strong></div>
        {[
          ['Dates', '/dates', trip.start ? dates(trip) : trip.polls.some(poll => isDatePoll(poll) && isOpenPoll(poll)) ? 'Vote on date ranges' : 'Pick dates together', CalendarDays],
          ['Stay', '/stay', stays.length > 1 ? stays.length + ' stays' : stays[0]?.name || 'Add a place to stay', Hotel],
          ['Travel', '/travel', trip.arrivals?.length || trip.departures?.length ? 'See arrivals and departures' : 'Compare flights and plan transport', Plane],
        ].map(([label, path, value, Icon]) => {
          const SectionIcon = Icon as typeof CalendarDays
          return <button className="logistics-row" key={String(label)} onClick={() => go(route + path)}><SectionIcon size={18} /><span><strong>{String(label)}</strong><small>{String(value)}</small></span><ChevronRight size={18} /></button>
        })}
        <button className="btn-outline left" onClick={() => openTravel(open, trip, change, notify)}><Plane size={17} /> Add travel</button>
        {isOrganizer && <button className="text-button left" onClick={edit}><SlidersHorizontal size={17} /> Edit trip details</button>}
      </section>
      {trip.polls.some(poll => isOpenPoll(poll) && !isTemplatePoll(poll)) && <button className="card list-link" onClick={() => go(route + '/votes')}><Check size={19} /><span><strong>Open votes</strong><small>Help make a decision</small></span><ChevronRight size={19} /></button>}
    </>}
    {trip.note && <div className="card compact stack"><h3>Description</h3><p>{trip.note}</p></div>}
    {status !== 'Idea' && <div className="button-row">
      <External href={calendarUrl(trip)}><CalendarPlus size={17} /> Google Calendar</External>
      <button className="btn-outline" onClick={() => go(route + '/places')}><Map size={17} /> Google Maps</button>
      <button className="btn-outline" disabled={status === 'Cancelled' && !trip.photos?.length} onClick={() => go(route + '/recap')}>View recap</button>
      {isOrganizer && <button className="btn-outline" onClick={() => void share('view')}><Link2 size={16} /> Share itinerary</button>}
      {isOrganizer && trip.shareCode && <button className="text-button" onClick={() => { change(current => ({ ...current, shareCode: undefined })); notify('Read-only link turned off.') }}>Turn off itinerary link</button>}
    </div>}
    {isOrganizer && <div className="archive-row"><button className="text-button" onClick={() => open('Archive trip?', close => <div className="stack"><p>Archived trips disappear from your main views.</p><button className="primary" onClick={() => {
      change(current => ({ ...current, archived: true })); close(); go('/'); notify('Trip archived.', () => change(current => ({ ...current, archived: false })))
    }}>Archive trip</button></div>)}>Archive trip</button></div>}
  </div>
}
export function Votes({ trip, change, open, notify, isOrganizer, vote, canEdit = true }: TripProps) {
  const polls = trip.polls.filter(poll => !isTemplatePoll(poll))
  return <div className="stack">
    <h2 className="interface-title">Open votes · {polls.filter(isOpenPoll).length}</h2>
    {[...polls].sort((a, b) => Number(isOpenPoll(b)) - Number(isOpenPoll(a))).map((poll, index, ordered) => <div className="stack" key={poll.id}>
      {!isOpenPoll(poll) && (index === 0 || isOpenPoll(ordered[index - 1])) && <h2 className="interface-title">Closed votes</h2>}
      <PollCard poll={poll} context={isDatePoll(poll) ? 'Trip dates · Select all that work' : [poll.day !== undefined ? dayName(trip, poll.day) : '', timeLabel(poll.time)].filter(Boolean).join(' · ')}
        vote={index => vote ? vote(poll, index) : cast(change, poll.id, index)}
        suggest={isDatePoll(poll) ? (poll.options.length < 12 ? () => addDateOption(open, change, poll) : undefined) : () => suggestOption(open, change, poll, notify)} pick={isOrganizer ? index => {
        const { start, end } = poll.options[index]
        change(current => {
          const polls = current.polls.map(entry => entry.id === poll.id ? { ...entry, winner: index } : entry)
          if (!start || !end) return { ...current, polls }
          return setTripDates({ ...current, polls }, start, end)
        })
        notify(start ? 'Winning dates added to the trip.' : 'Option selected.')
      } : undefined} />
      {isOrganizer && isOpenPoll(poll) && <button className="text-button left" onClick={() => { patchPoll(change, poll.id, current => ({ ...current, closed: true })); notify('Vote closed.') }}>Close vote</button>}
    </div>)}
    {!polls.length && <div className="card empty"><Clipboard /><h3>No votes yet</h3><p>Make a decision together.</p></div>}
    <div className="button-row">{canEdit && <button className="primary" onClick={() => open('Create a vote', close => <PollForm trip={trip} save={poll => {
      change(current => ({ ...current, polls: [...current.polls, poll] })); close(); notify('Vote created.')
    }} />)}><Plus size={17} /> Create vote</button>}
</div>
  </div>
}
export function PollForm({ trip, save }: { trip: Trip; save: (poll: Poll) => void }) {
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); const f = new FormData(event.currentTarget); const question = String(f.get('question')).trim()
    const options = [...new Set(String(f.get('options')).split('\n').map(label => label.trim()).filter(Boolean))].slice(0, 12)
    const deadline = f.get('deadline') ? new Date(String(f.get('deadline'))) : new Date(Date.now() + 172800000)
    if (isTemplatePoll({ question } as Poll)) { setError('Choose a specific trip decision to vote on.'); return }
    if (!question || options.length < 2 || deadline.getTime() <= Date.now()) { setError('Enter a question, two different options, and a future deadline.'); return }
    const day = String(f.get('day') || '')
    save({ id: uid(), question, kind: day === '' ? undefined : 'activity', day: day === '' ? undefined : Number(day), time: String(f.get('time') || '') || undefined, options: options.map(label => ({ label, votes: 0 })), deadline: deadline.toISOString(), multiple: f.has('multiple'), anonymous: f.has('anonymous'), reveal: f.has('reveal') })
  }}>
    <label>Question<input name="question" required maxLength={140} placeholder="Where should we stay?" /></label>
    <label>Options, one per line<textarea name="options" rows={4} required maxLength={900} placeholder={'Option 1\nOption 2'} /></label>
    <div className="form-grid"><label>Applies to day<select name="day" aria-label="Applies to day"><option value="">Whole trip</option>{Array.from({ length: trip.length }, (_, index) => <option key={index} value={index}>{dayName(trip, index)}</option>)}</select></label><label>Local time<input name="time" type="time" /></label></div>
    <label>Deadline (defaults to 48 hours)<input type="datetime-local" name="deadline" /></label>
    <label className="checkbox"><input type="checkbox" name="multiple" /> Allow multiple choices</label>
    <label className="checkbox"><input type="checkbox" name="anonymous" /> Anonymous ballot</label>
    <label className="checkbox"><input type="checkbox" name="reveal" /> Hide counts until the vote closes</label>
    {error && <p className="form-error" role="alert">{error}</p>}<button className="primary">Create vote</button>
  </form>
}
const rsvp = { confirmed: 'Going', in: 'Going', maybe: 'Tentative', invited: 'Invited', out: 'Not going' }
export function People({ trip, change, open, notify, share, isInitiator, setHost }: TripProps) {
  return <div className="stack">
    <div className="button-row"><button className="primary" onClick={() => void share('join')}><Share size={18} /> Invite friends</button></div>
    <div className="button-row">
      <button className="btn-outline" onClick={() => document.getElementById('trip-arrivals')?.scrollIntoView({ block: 'start' })}>See arrivals</button>
      <button className="btn-outline" onClick={() => document.getElementById('trip-departures')?.scrollIntoView({ block: 'start' })}>See departures</button>
    </div>
    <div className="card divided">{trip.people.map(person => <div className="person-row" key={person.id || person.name}>
      <Avatar person={person} /><div><strong>{person.name}</strong><small>{[person.city, person.role === 'Co-organizer' ? 'Host' : person.role].filter(Boolean).join(' · ')}</small></div><span className="muted">{rsvp[person.rsvp]}</span>
      {person.rsvp !== 'out' && <button className="text-button" aria-label={'Edit transport for ' + person.name} onClick={() => open('Transport for ' + person.name, () => <div className="stack">
        <button className="btn-outline" onClick={() => editTransport(open, trip, change, notify, 'arrivals', undefined, person)}>Add or edit arrival</button>
        <button className="btn-outline" onClick={() => editTransport(open, trip, change, notify, 'departures', undefined, person)}>Add or edit departure</button>
      </div>)}>Transport</button>}
      {isInitiator && trip.planningMode === 'host' && person.name !== 'You' && person.role !== 'Organizer' && ['in', 'confirmed', 'maybe'].includes(person.rsvp) && <button className="text-button" onClick={() => setHost(person, person.role !== 'Co-organizer')}>{person.role === 'Co-organizer' ? 'Remove host' : 'Make host'}</button>}
    </div>)}</div>
    <TransportList trip={trip} direction="arrivals" change={change} open={open} notify={notify} />
    <TransportList trip={trip} direction="departures" change={change} open={open} notify={notify} />
  </div>
}
const packingKey = (item: PackingItem) => item.id || packingSection(item) + ':' + item.label + ':' + String(!!item.personal)
export function Packing({ trip, change, open, notify, history }: PlannerProps & { history: Trip[] }) {
  const suggestions = packingSuggestions(trip, history)
  function edit(section: NonNullable<PackingItem['section']>, item?: PackingItem) {
    open(item ? 'Edit packing item' : section === 'outfits' ? 'Add outfit' : 'Add personal item', close =>
      <SingleInput label="Item" initial={item?.label} submitLabel={item ? 'Save item' : 'Add item'} submit={label => {
        const key = item ? packingKey(item) : ''
        if (trip.packing.some(entry => packingKey(entry) !== key && packingSection(entry) === section && entry.label.toLowerCase() === label.toLowerCase())) {
          notify('That item is already on your list.'); return
        }
        const id = item?.id || uid()
        change(current => ({ ...current, packing: item ? current.packing.map(entry => packingKey(entry) === key ? { ...entry, id, section, label } : entry)
          : [...current.packing, { id, label, section, done: false, personal: true }] }))
        close(); notify(item ? 'Packing item updated.' : 'Packing item added.')
      }} />)
  }
  return <div className="stack">
    <div className="sage-card compact stack">
      <div><h3>Packing suggestions</h3><p className="muted">Based on similar trips and what this trip may need.</p></div>
      <button className="btn-outline left" disabled={!suggestions.length} onClick={() => {
        change(current => ({ ...current, packing: [...current.packing, ...packingSuggestions(current, history)] }))
        notify('Packing suggestions added.')
      }}><Sparkles size={17} /> {suggestions.length ? 'Add suggested items' : 'Suggestions are on your list'}</button>
    </div>
    {(['outfits', 'personal'] as const).map(section => <section className="card compact stack" key={section}><h3>{section === 'outfits' ? 'Suggested outfits' : 'Personal items'}</h3>
      {!trip.packing.some(item => packingSection(item) === section) && <p className="muted">No items yet.</p>}
      {trip.packing.filter(item => packingSection(item) === section).map((item, index) => <div className="row-between rule packing-row" key={packingKey(item) + ':' + index}>
        <label className="checkbox"><input type="checkbox" checked={item.done} onChange={() => change(current => ({
          ...current, packing: current.packing.map(entry => packingKey(entry) === packingKey(item) ? { ...entry, done: !entry.done } : entry),
        }))} /><span>{item.label}</span></label>
        <div className="button-row"><button className="text-button" aria-label={'Edit ' + item.label} onClick={() => edit(section, item)}>Edit</button>
          <button className="text-button" aria-label={'Remove ' + item.label} onClick={() => {
            change(current => ({ ...current, packing: current.packing.filter(entry => packingKey(entry) !== packingKey(item)) }))
            notify('Packing item removed.', () => change(current => current.packing.some(entry => packingKey(entry) === packingKey(item)) ? current : { ...current, packing: [...current.packing, item] }))
          }}>Remove</button></div>
      </div>)}
      <button className="text-button left" onClick={() => edit(section)}><Plus size={17} /> {section === 'outfits' ? 'Add outfit' : 'Add personal item'}</button>
    </section>)}
  </div>
}
export function Budget({ trip, change, open, notify, budget, saveBudget, budgetBand, go, isOrganizer }: TripProps) {
  const summary = budgetSummary(trip, budget, budgetBand)
  const currency = trip.currency || 'USD'
  const formatMoney = (value: number) => money(value, currency)
  return <div className="stack">
    <section className="card compact stack">
      <h3>Trip estimate per person</h3>
      <div className="row-between rule"><span>Roundtrip flights</span><strong>{summary.flights === undefined ? 'No estimate' : formatMoney(summary.flights)}</strong></div>
      <div className="row-between rule"><span>Activities with estimates</span><strong>{summary.priced ? formatMoney(summary.activities) : 'No estimates'}</strong></div>
      <div className="row-between rule"><span>Known estimates</span><strong>{summary.flights !== undefined || summary.priced ? formatMoney(summary.total) : '—'}</strong></div>
      {summary.remaining !== undefined && <p className={summary.remaining < 0 ? 'notice' : 'success-text'}><strong>{summary.remaining < 0 ? formatMoney(-summary.remaining) + ' over budget' : formatMoney(summary.remaining) + ' left to plan'}</strong> per person</p>}
      <p className="muted">Uses the high end of saved price ranges and flight estimates. {summary.unpriced ? `${summary.unpriced} scheduled ${summary.unpriced === 1 ? 'item has no price' : 'items have no prices'} yet.` : ''}</p>
      {!!summary.priced && <details><summary>See activity estimates</summary><div className="stack">{trip.items.filter(item => item.day >= 0 && highestEstimate(item.price) !== undefined).map(item => <div className="row-between rule" key={item.id}><span>{item.title}</span><strong>{formatMoney(highestEstimate(item.price)!)}</strong></div>)}</div></details>}
    </section>
    <section className="card compact stack"><h3>Roundtrip flights</h3><p>{trip.flightBudget || 'Compare fares from your departure city, then add an estimate.'}</p>
      <button className="btn-outline left" onClick={() => go('/trip/' + trip.id + '/travel')}>Open travel</button>
      {isOrganizer && <button className="text-button left" onClick={() => open('Flight budget', close => <SingleInput label="Estimated roundtrip price per person" initial={trip.flightBudget} submitLabel="Save estimate" submit={flightBudget => { change(current => ({ ...current, flightBudget })); close(); notify('Flight estimate saved.') }} />)}>Edit flight estimate</button>}
    </section>
    <section className="card compact stack"><h3>Private budget comfort</h3><p className="muted">Only you see your number. The group sees an anonymous comfort range after at least three members respond.</p>
      {budgetBand != null && <p><strong>Group comfort range</strong> · Up to {formatMoney(budgetBand)} per person</p>}
      <form className="form-stack" onSubmit={event => { event.preventDefault(); saveBudget(String(new FormData(event.currentTarget).get('amount') || '')) }}>
        <label>Your maximum per person ({currency})<input key={budget} name="amount" type="number" min="0" max="1000000" defaultValue={budget} /></label><button className="btn-outline">Save private budget</button>
      </form>
    </section>
  </div>
}
export function Today({ trip, change, open, notify, go, canEdit = true }: PlannerProps) {
  const day = trip.start ? Math.max(0, Math.min(trip.length - 1, differenceInCalendarDays(new Date(), parseISO(trip.start)))) : 0
  const items = itineraryStops(trip).filter(item => item.day === day)
  const next = items.find(item => !item.time || item.time >= format(new Date(), 'HH:mm')) || items[0]
  return <div className="stack"><div className="sage-card compact stack"><h3>{dayName(trip, day)} · Next up</h3>{next ? <><strong>{next.title}</strong><External href={placeHref(next, trip.destination)}><Navigation size={17} /> Directions</External></> : <p>No activities planned for this day.</p>}</div>
    {items.map(item => <div className="card compact stack" key={item.id}><strong>{item.title}</strong><small>{timeLabel(item.time) || item.block} · {item.area || trip.destination}</small><div className="button-row"><button className="btn-outline" onClick={() => go(item.source ? '/trip/' + trip.id + '/' + item.source : '/activity/' + trip.id + '/' + item.id)}>Details</button>{canEdit && !item.source && <button className="btn-outline" onClick={() => planB(open, item, change, notify, trip.destination)}>Something changed?</button>}</div></div>)}
    <External href={trip.destination ? 'https://www.google.com/search?q=' + encodeURIComponent(trip.destination + ' weather') : undefined}>Local forecast <ArrowUpRight size={15} /></External>
  </div>
}
export function PreviewTrip({ trip }: { trip: Trip }) {
  return <div className="stack"><div className="card cover-card"><Cover photos={trip.cover.length ? trip.cover : [images.nyc, images.coffee, images.pizza]} /></div><div className="row-between"><p>{trip.destination || 'Destination TBD'} · {dates(trip)}</p><Badge status={statusOf(trip)} /></div></div>
}
