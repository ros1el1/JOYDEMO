import { useState } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO, subMonths } from 'date-fns'
import { ArrowUpRight, CalendarDays, Hotel, MapPin, Plane } from 'lucide-react'
import { coverFor, uid, type Arrival, type Poll, type Stay, type Trip } from './data'
import { budgetSummary, money } from './planning'
import { PollCard, cast, patchPoll, type ChangeTrip, type Notify, type OpenSheet } from './Planner'
import { fieldFromText, ReadConfirmation, toTime } from './ocr'
import { addRange, isDatePoll, isOpenPoll, monthLabel, monthWeekends, selectedDates } from './tripDetails'
import { Cover, External, dates, flights, googleSearch, readPhoto, safeUrl, timeLabel } from './ui'

const bookingValue = (text: string, label: string) => fieldFromText(text, new RegExp('^(?:' + label + ')(?:\\s*[:–—-]\\s*|\\s*$)', 'i'))

export function StayForm({ initial, save }: { initial: Stay; save: (stay: Stay) => void }) {
  const [details, setDetails] = useState(initial)
  const [expanded, setExpanded] = useState(!!(initial.address || initial.bookingUrl || initial.room || initial.wifi || initial.checkIn))
  const [error, setError] = useState('')
  function parse(text: string) {
    setExpanded(true)
    setDetails(current => ({
      ...current,
      name: bookingValue(text, 'hotel(?: name)?|property(?: name)?|accommodation') || current.name,
      address: bookingValue(text, 'address|property address') || current.address,
      room: bookingValue(text, 'room(?: number)?|unit') || current.room,
      wifi: bookingValue(text, 'wi[ -]?fi(?: password)?') || current.wifi,
      checkIn: bookingValue(text, 'check[ -]?in') || current.checkIn,
    }))
  }
  function field(key: keyof Stay, value: string) {
    setDetails(current => ({ ...current, [key]: value }))
  }
  function fillFromLink() {
    const url = safeUrl(details.bookingUrl)
    if (!url) { setError('Enter a valid booking link first.'); return }
    const token = new URL(url).pathname.split('/').filter(Boolean).reverse().find(part => /^[\p{L}0-9]+(?:[-_][\p{L}0-9]+)+[\p{L}0-9.]*$/u.test(part))
    if (!token) { setError('Add the stay name from the booking page.'); return }
    field('name', token.replace(/\.(?:html?|aspx)$/i, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()))
    setError('')
  }
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const bookingUrl = safeUrl(details.bookingUrl)
    if (details.bookingUrl && !bookingUrl) { setError('Enter a valid booking link.'); return }
    if (!details.name.trim() && [details.address, bookingUrl, details.room, details.wifi, details.checkIn].some(Boolean)) { setError('Add the stay name so friends know where these details apply.'); return }
    save({ ...details, name: details.name.trim(), bookingUrl })
  }}>
    <label>Stay name<input value={details.name} onChange={event => field('name', event.target.value)} maxLength={120} placeholder="Hotel, Airbnb, or a friend’s place" /></label>
    <button type="button" className="btn-outline left" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide extra details' : 'Add booking details'}</button>
    {expanded && <fieldset className="trip-form-group">
      <label>Booking link<input type="url" value={details.bookingUrl || ''} maxLength={1000} onChange={event => field('bookingUrl', event.target.value)} placeholder="https://…" /></label>
      <button className="text-button left" type="button" onClick={fillFromLink}>Fill name from link</button>
      <ReadConfirmation onRead={parse} />
      <label>Address<input value={details.address || ''} onChange={event => field('address', event.target.value)} maxLength={200} /></label>
      <div className="form-grid"><label>Room or unit<input value={details.room || ''} onChange={event => field('room', event.target.value)} maxLength={40} /></label><label>Check-in<input value={details.checkIn || ''} onChange={event => field('checkIn', event.target.value)} maxLength={100} /></label></div>
      <label>Wi‑Fi password<input value={details.wifi || ''} onChange={event => field('wifi', event.target.value)} maxLength={100} /></label>
    </fieldset>}
    <small>Stay details are visible to trip members.</small>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary">Save stay</button>
  </form>
}

export function StaySummary({ stay, edit }: { stay?: Stay; edit?: () => void }) {
  return <div className="stack">
    {stay?.name ? <div className="card compact stack"><h3>{stay.name}</h3>
      {stay.address && <External href={googleSearch(stay.address)}><MapPin size={17} /> {stay.address}</External>}
      {stay.checkIn && <p>Check-in · {stay.checkIn}</p>}
      {stay.room && <p>Room or unit · {stay.room}</p>}
      {stay.wifi && <details><summary>Wi‑Fi password</summary><p>{stay.wifi}</p></details>}
      {stay.bookingUrl && <External href={safeUrl(stay.bookingUrl)}>Open booking <ArrowUpRight size={17} /></External>}
    </div> : <p className="muted">No stay has been added yet.</p>}
    {edit && <button className="btn-outline left" onClick={edit}><Hotel size={17} /> {stay?.name ? 'Edit stay' : 'Add stay'}</button>}
  </div>
}

export function TripForm({ trip, save, editStay }: { trip: Trip; editStay?: () => void; save: (fn: (trip: Trip) => Trip) => void }) {
  const [error, setError] = useState('')
  const [cover, setCover] = useState(trip.cover)
  const [start, setStart] = useState(trip.start)
  const [end, setEnd] = useState(trip.end)
  const [month, setMonth] = useState(trip.targetMonth || '')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const get = (field: string) => String(fields.get(field) || '').trim()
    const name = get('name')
    if (!name) { setError('Enter a trip name.'); return }
    if ((!start && end) || (start && end && (end < start || differenceInCalendarDays(parseISO(end), parseISO(start)) > 59))) { setError('Choose a valid date range of up to 60 days.'); return }
    const destination = get('destination')
    save(current => {
      const length = start ? (end ? differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 : current.length) : current.length
      const stay = get('stay')
      return { ...current, name, destination, cover, start, end: end || (start && format(addDays(parseISO(start), length - 1), 'yyyy-MM-dd')),
        length, dateLabel: undefined, dateShort: undefined, month: undefined, note: get('note'),
        stay: stay || undefined, stayDetails: stay ? { ...current.stayDetails, name: stay } : undefined,
        targetMonth: month || undefined, planningBy: month ? format(subMonths(parseISO(month + '-01'), 2), 'yyyy-MM') : undefined,
        planningMode: get('planningMode') === 'host' ? 'host' : 'collaborate',
        status: current.status === 'Confirmed' && (!start || !destination) ? 'Planning' : current.status,
        items: current.items.map(item => item.day >= length ? { ...item, day: -1 } : item) }
    })
  }}>
    <label>Trip name<input required name="name" maxLength={100} defaultValue={trip.name} /></label>
    <label>Destination<input name="destination" maxLength={100} defaultValue={trip.destination} onBlur={event => {
      if (event.target.value && event.target.value !== trip.destination && cover === trip.cover) setCover(coverFor(event.target.value))
    }} /></label>
    {trip.status === 'Idea' ? <label>Target month (optional)<input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label> :
      <div className="form-grid"><label>Start date<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label><label>End date<input type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label></div>}
    {trip.status !== 'Idea' && <><label>Stay name<input name="stay" defaultValue={trip.stayDetails?.name || trip.stay} maxLength={120} /></label>
      {editStay && <button type="button" className="text-button left" onClick={editStay}>Open stay booking details</button>}</>}
    <label>Pinned description<textarea name="note" defaultValue={trip.note} maxLength={600} /></label>
    <label>Planning access<select name="planningMode" defaultValue={trip.planningMode || 'collaborate'}><option value="collaborate">Collaborate · Everyone can edit</option><option value="host">Host · Guests can vote and propose ideas</option></select></label>
    <Cover photos={cover} small />
    <div className="button-row"><button className="btn-outline" type="button" onClick={() => setCover([...cover.slice(1), cover[0]])}>Shuffle cover</button>
    <label className="btn-outline file-button">Upload photo<input type="file" accept="image/*" onChange={event => {
      const file = event.target.files?.[0]
      if (file) void readPhoto(file).then(photo => setCover(current => [photo, ...current].slice(0, 3)), reason => setError(reason.message))
    }} /></label></div>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary">Save changes</button>
  </form>
}

export function DateRangesForm({ month, save }: { month?: string; save: (options: Poll['options']) => void }) {
  const [selectedMonth, setSelectedMonth] = useState(month || '')
  const [options, setOptions] = useState<Poll['options']>(month ? monthWeekends(month) : [])
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    if (options.length < 2) { setError('Add at least two date ranges for the vote.'); return }
    save(options)
  }}>
    <div className="input-button"><label>Preferred month<input type="month" value={selectedMonth} onChange={event => {
      const value = event.target.value
      setSelectedMonth(value)
      if (value) setOptions(monthWeekends(value))
    }} /></label>
    <button type="button" className="btn-outline" disabled={!selectedMonth} onClick={() => setOptions(monthWeekends(selectedMonth))}>Add weekends</button></div>
    {options.map((option, index) => <div className="row-between rule" key={option.label + index}>
      <strong>{option.label}</strong><div className="button-row"><button className="text-button" type="button" onClick={() => {
        setStart(option.start || ''); setEnd(option.end || '')
        setOptions(current => current.filter((_, position) => position !== index))
      }}>Edit</button><button className="text-button" type="button" onClick={() => setOptions(current => current.filter((_, position) => index !== position))}>Remove</button></div>
    </div>)}
    <div className="form-grid"><label>Start<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label><label>End<input type="date" min={start || undefined} value={end} onChange={event => setEnd(event.target.value)} /></label></div>
    <button className="btn-outline" type="button" disabled={options.length >= 12} onClick={() => {
      const next = addRange(options, start, end)
      if (!next) { setError('Pick a start and end date within 60 days.'); return }
      setOptions(next); setStart(''); setEnd(''); setError('')
    }}>Add date range</button>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary" type="submit">Publish date vote</button>
  </form>
}

export function addDateOption(open: OpenSheet, change: ChangeTrip, poll: Poll) {
  if (poll.options.length >= 12) return
  open('Suggest a date range', close => <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const start = String(data.get('start') || '')
    const end = String(data.get('end') || '')
    if (!addRange(poll.options, start, end)) {
      const input = event.currentTarget.elements.namedItem('end') as HTMLInputElement
      input.setCustomValidity('Choose an end date on or after the start date, within 60 days.')
      input.reportValidity()
      return
    }
    patchPoll(change, poll.id, current => ({ ...current, options: addRange(current.options, start, end) || current.options }))
    close()
  }}><label>Start<input type="date" name="start" required /></label><label>End<input type="date" name="end" required onChange={event => event.currentTarget.setCustomValidity('')} /></label><button className="primary">Add date range</button></form>)
}

export function DatesPanel({ trip, change, open, notify, isOrganizer, city, go, vote }: {
  trip: Trip; change: ChangeTrip; open: OpenSheet; notify: Notify; isOrganizer: boolean; city: string; go: (path: string) => void; vote?: (poll: Poll, index: number) => void
}) {
  const polls = trip.polls.filter(poll => isOpenPoll(poll) && isDatePoll(poll))
  const selected = selectedDates(trip)
  function create() {
    open('Set up a date vote', close => <DateRangesForm month={trip.targetMonth} save={options => {
      const poll: Poll = { id: uid(), kind: 'dates', question: 'Which dates work?', deadline: new Date(Date.now() + 7 * 86400000).toISOString(), options, multiple: true }
      change(current => ({ ...current, polls: [...current.polls, poll] })); close(); notify('Date vote published.')
      go('/trip/' + trip.id + '/dates')
    }} />)
  }
  return <div className="stack">
    {trip.start ? <div className="card compact stack"><h3>{dates(trip)}</h3><p>These dates are on your itinerary.</p></div> : <>
      <p className="muted">{polls.length ? 'Select every date range that works for you.' : monthLabel(trip.targetMonth) || 'There are no dates to vote on yet.'}</p>
      {polls.map(poll => <PollCard key={poll.id} poll={poll} context="Select all that work" vote={index => vote ? vote(poll, index) : cast(change, poll.id, index)} />)}
      {isOrganizer && !polls.length && <button className="primary left" onClick={create}><CalendarDays size={17} /> Set up a date vote</button>}
      {!!polls.length && <button className="btn-outline left" onClick={() => go('/trip/' + trip.id + '/votes')}>{isOrganizer ? 'Manage votes' : 'View all votes'}</button>}
    </>}
    {selected.length > 0 && <section className="card compact stack"><h3>Compare your selected dates</h3><FlightSearch trip={trip} city={city} go={go} /></section>}
  </div>
}

export function FlightSearch({ trip, city, go }: { trip: Trip; city: string; go: (path: string) => void }) {
  if (!trip.destination) return <p className="muted">Add a destination to search flights.</p>
  if (!city) return <button className="btn-outline left" onClick={() => go('/you')}>Add home city in profile</button>
  const datesToSearch = trip.start ? [] : selectedDates(trip)
  return <div className="stack">
    {datesToSearch.length ? datesToSearch.map((option, index) => <External key={index} href={flights(city, trip.destination, option.start, option.end)}><Plane size={17} /> Google Flights · {option.label}</External>)
      : <External href={flights(city, trip.destination, trip.start, trip.end)}><Plane size={17} /> Google Flights</External>}
  </div>
}

export function Travel({ trip, city, go, editEstimate, editArrival }: {
  trip: Trip; city: string; go: (path: string) => void; editEstimate?: () => void; editArrival: () => void
}) {
  const estimate = budgetSummary(trip).flights
  const self = trip.arrivals?.find(entry => entry.person.name === 'You')
  return <div className="stack">
    <section className="card compact stack">
      <h3>Compare flights</h3>
      {city && <p>Roundtrip from {city}{trip.destination ? ' to ' + trip.destination : ''}</p>}
      {trip.flightBudget && <p>Planning estimate · <strong>{trip.flightBudget}</strong>{estimate !== undefined && <small>Budget uses up to {money(estimate, trip.currency)} per person.</small>}</p>}
      <FlightSearch trip={trip} city={city} go={go} />
      {editEstimate && <button className="text-button left" onClick={editEstimate}>{trip.flightBudget ? 'Edit flight estimate' : 'Save an estimate from Google Flights'}</button>}
    </section>
    <section className="card compact stack">
      <h3>Booked travel</h3>
      {self ? <p>{self.route} · {self.time}{self.date ? ' on ' + format(parseISO(self.date), 'MMM d') : ''}</p> : <p className="muted">Add your flight, train, or car arrival once it’s decided.</p>}
      <div className="button-row"><button className="primary" onClick={editArrival}>{self ? 'Edit my arrival' : 'Add my arrival'}</button><button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/people')}>See who arrives when</button></div>
    </section>
  </div>
}

export function ArrivalForm({ trip, save }: { trip: Trip; save: (arrival: Arrival) => void }) {
  const initial = trip.arrivals?.find(entry => entry.person.name === 'You')
  const person = trip.people.find(entry => entry.name === 'You')
  const [mode, setMode] = useState<NonNullable<Arrival['mode']>>(initial?.mode || 'Flight')
  const [origin, setOrigin] = useState(initial?.origin || person?.city || '')
  const [service, setService] = useState(initial?.service || '')
  const [arrivalPoint, setArrivalPoint] = useState(initial?.arrivalPoint || '')
  const [date, setDate] = useState(initial?.date || trip.start)
  const [time, setTime] = useState(toTime(initial?.time || ''))
  const [error, setError] = useState('')
  function parse(text: string) {
    const arrival = fieldFromText(text, /^(?:arrival|arrives?|arriving)(?:\s+time)?\b\s*[:–—-]?\s*/i)
    const number = /\b([A-Z][A-Z\d])\s*(\d{2,4})\b/.exec(text)
    const day = /\b\d{4}-\d{2}-\d{2}\b/.exec(arrival)?.[0]
    const point = /\b[A-Z]{3}\b/.exec(arrival)?.[0]
    const foundTime = toTime(arrival)
    if (foundTime) setTime(foundTime)
    if (number) setService(number[1] + ' ' + number[2])
    if (day) setDate(day)
    if (point && !['AM', 'PM'].includes(point)) setArrivalPoint(point)
    if (!foundTime && !number) setError('Check the screenshot and enter the flight and arrival time below.')
    else setError('')
  }
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    if (!person || !time) { setError('Enter your arrival time.'); return }
    const [hour, minute] = time.split(':').map(Number)
    save({ id: initial?.id || uid(), person, mode, origin: origin.trim(), service: service.trim(), arrivalPoint: arrivalPoint.trim(),
      date, route: [origin.trim(), service.trim() || (mode === 'Car' ? 'Driving' : mode)].filter(Boolean).join(', '),
      time: timeLabel(time), minutes: hour * 60 + minute - 720, status: arrivalPoint.trim() || mode })
  }}>
    <label>Travel by<select aria-label="Travel by" value={mode} onChange={event => setMode(event.target.value as NonNullable<Arrival['mode']>)}><option>Flight</option><option>Car</option><option>Train</option></select></label>
    {mode === 'Flight' && <ReadConfirmation onRead={parse} />}
    <label>Departure city<input value={origin} maxLength={100} onChange={event => setOrigin(event.target.value)} /></label>
    {mode !== 'Car' && <label>{mode === 'Flight' ? 'Flight number' : 'Train service'}<input value={service} maxLength={80} onChange={event => setService(event.target.value)} /></label>}
    <label>{mode === 'Flight' ? 'Arrival airport' : 'Arrival location'}<input value={arrivalPoint} maxLength={120} onChange={event => setArrivalPoint(event.target.value)} /></label>
    <div className="form-grid"><label>Arrival date<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label><label>Local arrival time<input type="time" value={time} required onChange={event => setTime(event.target.value)} /></label></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary">Save arrival</button>
  </form>
}

export function editOwnArrival(open: OpenSheet, trip: Trip, change: ChangeTrip, notify: Notify) {
  open('Your arrival', close => <ArrivalForm trip={trip} save={arrival => {
    change(current => ({ ...current, arrivals: [...(current.arrivals || []).filter(entry => arrival.person.id ? entry.person.id !== arrival.person.id : entry.person.name !== 'You'), arrival] }))
    close(); notify('Arrival saved.')
  }} />)
}
