import { useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowUpRight, CalendarDays, CalendarPlus, Check, ChevronRight, Clipboard, Hotel, Link2, Map, MapPin, Navigation, Plane, Plus, Share, SlidersHorizontal, Sparkles } from 'lucide-react'
import { images, uid, type Person, type Poll, type Trip } from './data'
import { Avatar, AvatarStack, Badge, Cover, External, Header, calendarUrl, dates, dayName, googleSearch, statusOf, timeLabel } from './ui'
import { editOwnArrival, addDateOption, TripForm } from './Logistics'
import { isDatePoll, isOpenPoll, monthLabel } from './tripDetails'
import { starterItinerary, budgetSummary, highestEstimate, money, packingSuggestions } from './planning'
import { PollCard, cast, mapSheet, patchPoll, planB, SingleInput, suggestOption, type PlannerProps } from './Planner'

export type TripProps = PlannerProps & {
  share: (mode: 'join' | 'view') => Promise<void>; isOrganizer: boolean; isInitiator: boolean;
  saveBudget: (value: string) => void; profileCity: string; setHost: (person: Person, enabled: boolean) => void;
}
export function Overview({ trip, change, open, notify, go, share, isOrganizer, budget }: TripProps) {
  const status = statusOf(trip)
  const route = '/trip/' + trip.id
  const edit = () => open('Edit trip details', close => <TripForm trip={trip} editStay={() => go(route + '/stay')} save={update => { change(update); notify('Trip updated.'); close() }} />)
  const startPlanning = () => {
    const draft = trip.items.some(item => item.day >= 0) ? [] : starterItinerary(trip, budget)
    change(current => current.status === 'Idea' ? { ...current, status: 'Planning', items: current.items.some(item => item.day >= 0) ? current.items : [...current.items, ...draft] } : current)
    notify('Trip moved to Planning.')
  }
  return <div className="stack">
    <div className={'card cover-card ' + (status === 'Confirmed' ? 'confirmed-cover' : '')}><Cover photos={trip.cover} /></div>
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
        {status === 'Planning' && isOrganizer && <button className="rose" onClick={() => {
          if (!trip.destination) { edit(); return }
          if (!trip.start || !trip.end) { go(route + '/dates'); return }
          change(current => ({ ...current, status: 'Confirmed' })); notify('Trip locked in.')
        }}>Lock it in</button>}
        <button className="btn-outline" onClick={() => go(route + '/plan')}>Open itinerary</button>
        <button className="btn-outline" onClick={() => void share('join')}><Share size={17} /> Invite friends</button>
      </div>
      <section className="card compact stack"><h3>Trip details</h3>
        <div className="row-between rule"><span>Destination</span><strong>{trip.destination || 'Still open'}</strong></div>
        {[
          ['Dates', '/dates', trip.start ? dates(trip) : trip.polls.some(poll => isDatePoll(poll) && isOpenPoll(poll)) ? 'Vote on date ranges' : 'Pick dates together', CalendarDays],
          ['Stay', '/stay', trip.stayDetails?.name || trip.stay || 'Add a place to stay', Hotel],
          ['Travel', '/travel', trip.arrivals?.some(entry => entry.person.name === 'You') ? 'Your arrival is saved' : 'Compare flights and add an arrival', Plane],
        ].map(([label, path, value, Icon]) => {
          const SectionIcon = Icon as typeof CalendarDays
          return <button className="logistics-row" key={String(label)} onClick={() => go(route + path)}><SectionIcon size={18} /><span><strong>{String(label)}</strong><small>{String(value)}</small></span><ChevronRight size={18} /></button>
        })}
        {isOrganizer && <button className="text-button left" onClick={edit}><SlidersHorizontal size={17} /> Edit trip details</button>}
      </section>
      {trip.polls.some(isOpenPoll) && <button className="card list-link" onClick={() => go(route + '/votes')}><Check size={19} /><span><strong>Open votes</strong><small>Help make a decision</small></span><ChevronRight size={19} /></button>}
    </>}
    {trip.note && <div className="card compact stack"><h3>Pinned description</h3><p>{trip.note}</p></div>}
    {status !== 'Idea' && <div className="button-row">
      <External href={calendarUrl(trip)}><CalendarPlus size={17} /> Google Calendar</External>
      <button className="btn-outline" onClick={() => mapSheet(open, trip, undefined, true)}><Map size={17} /> Google Maps</button>
      <button className="btn-outline" disabled={status !== 'Completed'} onClick={() => go(route + '/recap')}>View recap</button>
      {isOrganizer && <button className="btn-outline" onClick={() => void share('view')}><Link2 size={16} /> Share itinerary</button>}
      {isOrganizer && trip.shareCode && <button className="text-button" onClick={() => { change(current => ({ ...current, shareCode: undefined })); notify('Read-only link turned off.') }}>Turn off itinerary link</button>}
    </div>}
    {isOrganizer && <div className="archive-row"><button className="text-button" onClick={() => open('Archive trip?', close => <div className="stack"><p>Archived trips disappear from your main views.</p><button className="primary" onClick={() => {
      change(current => ({ ...current, archived: true })); close(); go('/'); notify('Trip archived.', () => change(current => ({ ...current, archived: false })))
    }}>Archive trip</button></div>)}>Archive trip</button></div>}
  </div>
}
export function Votes({ trip, change, open, notify, isOrganizer, go, vote, canEdit = true }: TripProps) {
  return <div className="stack">
    <h2 className="interface-title">Open votes · {trip.polls.filter(isOpenPoll).length}</h2>
    {[...trip.polls].sort((a, b) => Number(isOpenPoll(b)) - Number(isOpenPoll(a))).map((poll, index, ordered) => <div className="stack" key={poll.id}>
      {!isOpenPoll(poll) && (index === 0 || isOpenPoll(ordered[index - 1])) && <h2 className="interface-title">Closed votes</h2>}
      <PollCard poll={poll} context={isDatePoll(poll) ? 'Trip dates · Select all that work' : [poll.day !== undefined ? dayName(trip, poll.day) : '', timeLabel(poll.time)].filter(Boolean).join(' · ')}
        vote={index => vote ? vote(poll, index) : cast(change, poll.id, index)}
        suggest={isDatePoll(poll) ? (poll.options.length < 12 ? () => addDateOption(open, change, poll) : undefined) : () => suggestOption(open, change, poll, notify)} pick={isOrganizer ? index => {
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
      {isOrganizer && isOpenPoll(poll) && <button className="text-button left" onClick={() => { patchPoll(change, poll.id, current => ({ ...current, closed: true })); notify('Vote closed.') }}>Close vote</button>}
    </div>)}
    {!trip.polls.length && <div className="card empty"><Clipboard /><h3>No votes yet</h3><p>Make a decision together.</p></div>}
    <div className="button-row">{canEdit && <button className="primary" onClick={() => open('Create a vote', close => <PollForm trip={trip} save={poll => {
      change(current => ({ ...current, polls: [...current.polls, poll] })); close(); notify('Vote created.')
    }} />)}><Plus size={17} /> Create vote</button>}
    {trip.arrivals && <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/arrivals')}><Plane size={17} /> See arrivals</button>}</div>
  </div>
}
export function PollForm({ trip, save }: { trip: Trip; save: (poll: Poll) => void }) {
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); const f = new FormData(event.currentTarget); const question = String(f.get('question')).trim()
    const options = [...new Set(String(f.get('options')).split('\n').map(label => label.trim()).filter(Boolean))].slice(0, 12)
    const deadline = f.get('deadline') ? new Date(String(f.get('deadline'))) : new Date(Date.now() + 172800000)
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
function arrivalSort(a: NonNullable<Trip['arrivals']>[number], b: NonNullable<Trip['arrivals']>[number]) {
  return (a.date || '').localeCompare(b.date || '') || a.minutes - b.minutes
}
function ArrivalList({ trip, open }: Pick<TripProps, 'trip' | 'open'>) {
  const list = [...(trip.arrivals || [])].sort(arrivalSort)
  const airport = (entry: typeof list[number]) => entry.mode === 'Car' || entry.mode === 'Train' || entry.status === 'By car'
    ? '' : (entry.arrivalPoint || entry.status).match(/^[A-Z]{3}\b/)?.[0] || ''
  const pairs = list.flatMap((first, index) => {
    const code = airport(first)
    if (!code) return []
    const sameRide = list.slice(index + 1).filter(other => airport(other) === code && other.date === first.date && other.minutes - first.minutes <= 45)
    return sameRide.length ? [{ code, travelers: [first, ...sameRide] }] : []
  })
  const bestRide = pairs.sort((a, b) => b.travelers.length - a.travelers.length)[0]
  return <section className="stack"><h2 className="interface-title">Arrivals</h2>
    {bestRide && <div className="sage-card compact stack"><p>{bestRide.travelers.map(entry => entry.person.name).join(', ')} arrive at {bestRide.code} close together.</p>
      <button className="btn-outline left" onClick={() => open('Share a ride', () => <div className="stack">
        <External href={googleSearch(bestRide.code + ' airport rideshare pickup')}><MapPin size={17} /> Find pickup on Google Maps</External>
        <a className="btn-outline" href={'sms:?body=' + encodeURIComponent('Want to meet after baggage claim at ' + bestRide.code + ' and share a ride?')}>Draft a text to the group</a>
      </div>)}>Share a ride</button>
    </div>}
    {!list.length ? <p className="muted">No one has added an arrival yet.</p> : <div className="card divided">{list.map((arrival, index) => <div className="arrival-row" key={arrival.id || arrival.person.name + index}><Avatar person={arrival.person} />
      <div><strong>{arrival.person.name}</strong><small>{arrival.route}</small></div>
      <div className="arrival-time"><strong>{arrival.time}</strong><small>{[arrival.date ? format(parseISO(arrival.date), 'MMM d') : '', arrival.status].filter(Boolean).join(' · ')}</small></div>
    </div>)}</div>}
  </section>
}
export function People({ trip, change, open, notify, share, isInitiator, setHost }: TripProps) {
  const self = trip.arrivals?.some(entry => entry.person.name === 'You')
  return <div className="stack">
    <div className="button-row"><button className="primary" onClick={() => void share('join')}><Share size={18} /> Invite friends</button>
      <button className="btn-outline" onClick={() => editOwnArrival(open, trip, change, notify)}><Plane size={17} /> {self ? 'Edit my arrival' : 'Add my arrival'}</button></div>
    <p className="muted">{trip.planningMode === 'host' ? 'Hosts edit the itinerary. Guests can vote and propose ideas.' : 'Everyone on this trip can collaborate.'}</p>
    <div className="card divided">{trip.people.map(person => <div className="person-row" key={person.id || person.name}>
      <Avatar person={person} /><div><strong>{person.name}</strong><small>{[person.city, person.role === 'Co-organizer' ? 'Host' : person.role].filter(Boolean).join(' · ')}</small></div><span className="muted">{rsvp[person.rsvp]}</span>
      {isInitiator && trip.planningMode === 'host' && person.name !== 'You' && person.role !== 'Organizer' && ['in', 'confirmed', 'maybe'].includes(person.rsvp) && <button className="text-button" onClick={() => setHost(person, person.role !== 'Co-organizer')}>{person.role === 'Co-organizer' ? 'Remove host' : 'Make host'}</button>}
    </div>)}</div>
    <ArrivalList trip={trip} open={open} />
  </div>
}
export function Arrivals({ trip, go, change, open, notify }: PlannerProps) {
  return <div className="screen arrivals-screen"><Header title={trip.name} subtitle="Arrivals" back={() => go('/trip/' + trip.id + '/people')}
    action={<button className="icon-button" aria-label="Add my arrival" onClick={() => editOwnArrival(open, trip, change, notify)}><Plus /></button>} />
    <ArrivalList trip={trip} open={open} />
  </div>
}
export function Packing({ trip, change, open, notify, history }: PlannerProps & { history: Trip[] }) {
  const suggestions = packingSuggestions(trip, history)
  return <div className="stack">
    <div className="sage-card compact stack">
      <div><h3>Packing suggestions</h3><p className="muted">Based on similar trips and what this trip may need.</p></div>
      <button className="btn-outline left" disabled={!suggestions.length} onClick={() => {
        change(current => ({ ...current, packing: [...current.packing, ...packingSuggestions(current, history)] }))
        notify('Suggestions added to your personal list.')
      }}><Sparkles size={17} /> {suggestions.length ? 'Add suggested items' : 'Suggestions are on your list'}</button>
    </div>
    {[false, true].map(personal => <section className="card compact stack" key={String(personal)}><h3>{personal ? 'Personal items' : 'Shared items'}</h3>
      {!trip.packing.some(item => !!item.personal === personal) && <p className="muted">No items yet.</p>}
      {trip.packing.map((item, index) => !!item.personal === personal && <label className="checkbox rule" key={index}><input type="checkbox" checked={item.done} onChange={() => change(current => ({
        ...current, packing: current.packing.map(entry => entry.label === item.label && !!entry.personal === personal ? { ...entry, done: !entry.done } : entry),
      }))} /><span>{item.label}{item.assigned && <small>{item.assigned}</small>}</span></label>)}
      <button className="text-button left" onClick={() => open(personal ? 'Add a personal item' : 'Add a shared item', close => <form className="form-stack" onSubmit={event => {
        event.preventDefault(); const data = new FormData(event.currentTarget); const label = String(data.get('item')).trim()
        if (!label) return
        const assigned = personal ? undefined : String(data.get('assigned') || '').trim()
        if (trip.packing.some(item => item.label.toLowerCase() === label.toLowerCase() && !!item.personal === personal)) { notify('That item is already on your list.'); close(); return }
        change(current => current.packing.some(item => item.label.toLowerCase() === label.toLowerCase() && !!item.personal === personal) ? current : {
          ...current, packing: [...current.packing, { label, done: false, personal, assigned }],
        }); close(); notify('Packing item added.')
      }}><label>Item<input name="item" required maxLength={100} /></label>{!personal && <label>Assign to<select name="assigned"><option value="">Anyone</option>{trip.people.map(person => <option key={person.name}>{person.name}</option>)}</select></label>}<button className="primary">Add packing item</button></form>)}><Plus size={17} /> Add item</button>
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
      <p className="muted">Uses the high end of price ranges. Add estimates for lodging, meals, and other costs as itinerary items. {summary.unpriced ? `${summary.unpriced} scheduled ${summary.unpriced === 1 ? 'item has no price' : 'items have no prices'} yet.` : ''}</p>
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
  const items = trip.items.filter(item => item.day === day)
  const next = items.find(item => !item.time || item.time >= format(new Date(), 'HH:mm')) || items[0]
  return <div className="stack"><div className="sage-card compact stack"><h3>{dayName(trip, day)} · Next up</h3>{next ? <><strong>{next.title}</strong><External href={googleSearch(next.address || next.title + ', ' + trip.destination)}><Navigation size={17} /> Directions</External></> : <p>No activities planned for this day.</p>}</div>
    {items.map(item => <div className="card compact stack" key={item.id}><strong>{item.title}</strong><small>{timeLabel(item.time) || item.block} · {item.area || trip.destination}</small><div className="button-row"><button className="btn-outline" onClick={() => go('/activity/' + trip.id + '/' + item.id)}>Details</button>{canEdit && <button className="btn-outline" onClick={() => planB(open, item, change, notify, trip.destination)}>Something changed?</button>}</div></div>)}
    <External href={trip.destination ? 'https://www.google.com/search?q=' + encodeURIComponent(trip.destination + ' weather') : undefined}>Local forecast <ArrowUpRight size={15} /></External>
  </div>
}
export function PreviewTrip({ trip }: { trip: Trip }) {
  return <div className="stack"><div className="card cover-card"><Cover photos={trip.cover.length ? trip.cover : [images.nyc, images.coffee, images.pizza]} /></div><div className="row-between"><p>{trip.destination || 'Destination TBD'} · {dates(trip)}</p><Badge status={statusOf(trip)} /></div></div>
}
