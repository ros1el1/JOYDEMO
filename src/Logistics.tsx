import { useState } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO, subMonths } from 'date-fns'
import { ArrowUpRight, CalendarDays, Hotel, MapPin, Plane } from 'lucide-react'
import { coverFor, tripCover, uid, type Poll, type Stay, type Trip } from './data'
import { LocationField } from './LocationField'
import { budgetSummary, money } from './planning'
import { PollCard, cast, patchPoll, type ChangeTrip, type Notify, type OpenSheet } from './Planner'
import { ReadConfirmation } from './ocr'
import { readStayConfirmation, stayDateTime, tripStays, writeStays } from './stayDetails'
import { editTransport } from './Transport'
import { addRange, isDatePoll, isOpenPoll, monthLabel, monthWeekends, selectedDates, setTripDates } from './tripDetails'
import { Cover, External, dates, flights, googleSearch, readPhoto, safeUrl } from './ui'

function StayForm({ initial, trip, save }: { initial: Stay; trip: Trip; save: (stay: Stay) => void }) {
  const [details, setDetails] = useState(initial)
  const [error, setError] = useState('')
  function field(key: keyof Stay, value: string) {
    setDetails(current => ({ ...current, [key]: value }))
  }
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const bookingUrl = safeUrl(details.bookingUrl)
    if (details.bookingUrl && !bookingUrl) { setError('Enter a valid booking link.'); return }
    if (!details.name.trim()) { setError('Enter the stay name.'); return }
    if (details.checkInDate && details.checkOutDate && (details.checkOutDate < details.checkInDate ||
      details.checkOutDate === details.checkInDate && details.checkInTime && details.checkOutTime && details.checkOutTime <= details.checkInTime)) {
      setError('Check-out must be after check-in.'); return
    }
    save({ ...details, name: details.name.trim(), address: details.address?.trim(), bookingUrl })
  }}>
    <label>Stay name<input required value={details.name} onChange={event => field('name', event.target.value)} maxLength={120} placeholder="Hotel, Airbnb, or a friend’s place" /></label>
    <ReadConfirmation onRead={text => {
      const fields = readStayConfirmation(text, trip.start, trip.end)
      setDetails(current => ({ ...current, ...fields }))
      setError('')
      return !!Object.keys(fields).length
    }} />
    <label>Address<input value={details.address || ''} onChange={event => field('address', event.target.value)} maxLength={200} /></label>
    <div className="form-grid"><label>Check-in date<input type="date" value={details.checkInDate || ''} onChange={event => field('checkInDate', event.target.value)} /></label>
      <label>Check-in time<input type="time" value={details.checkInTime || ''} onChange={event => field('checkInTime', event.target.value)} /></label></div>
    <div className="form-grid"><label>Check-out date<input type="date" min={details.checkInDate || undefined} value={details.checkOutDate || ''} onChange={event => field('checkOutDate', event.target.value)} /></label>
      <label>Check-out time<input type="time" value={details.checkOutTime || ''} onChange={event => field('checkOutTime', event.target.value)} /></label></div>
    {details.checkIn && !details.checkInTime && <label>Check-in note<input value={details.checkIn} onChange={event => field('checkIn', event.target.value)} maxLength={100} /></label>}
    <label>Booking link<input type="url" value={details.bookingUrl || ''} maxLength={1000} onChange={event => field('bookingUrl', event.target.value)} placeholder="https://…" /></label>
    <label>Room or unit<input value={details.room || ''} onChange={event => field('room', event.target.value)} maxLength={40} /></label>
    <label>Wi-Fi password<input value={details.wifi || ''} onChange={event => field('wifi', event.target.value)} maxLength={100} /></label>
    <small>Stay details are visible to trip members.</small>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary">Save stay</button>
  </form>
}

export function Stays({ trip, change, open, notify, canEdit }: { trip: Trip; change: ChangeTrip; open: OpenSheet; notify: Notify; canEdit: boolean }) {
  const stays = tripStays(trip)
  function edit(stay?: Stay) {
    open(stay ? 'Edit stay' : 'Add a stay', close => <StayForm initial={stay || { name: '' }} trip={trip} save={details => {
      const next = { ...details, id: details.id || uid() }
      change(current => {
        const existing = tripStays(current)
        return writeStays(current, stay ? existing.map(entry => entry.id === stay.id ? next : entry) : [...existing, next])
      })
      close(); notify('Stay saved.')
    }} />)
  }
  return <div className="stack">
    {!stays.length && <p className="muted">No stays have been added yet.</p>}
    {stays.map(stay => {
      const checkIn = stayDateTime(stay.checkInDate, stay.checkInTime, stay.checkIn)
      const checkOut = stayDateTime(stay.checkOutDate, stay.checkOutTime)
      return <section className="card compact stack" key={stay.id}><h3>{stay.name}</h3>
        {stay.address && <External href={googleSearch(stay.address)}><MapPin size={17} /> {stay.address}</External>}
        {checkIn && <p><strong>Check-in</strong> · {checkIn}</p>}
        {checkOut && <p><strong>Check-out</strong> · {checkOut}</p>}
        {stay.room && <p>Room or unit · {stay.room}</p>}
        {stay.wifi && <details><summary>Wi-Fi password</summary><p>{stay.wifi}</p></details>}
        {stay.bookingUrl && <External href={safeUrl(stay.bookingUrl)}><ArrowUpRight size={17} /> Open booking</External>}
        {canEdit && <div className="button-row"><button className="btn-outline" onClick={() => edit(stay)}>Edit stay</button>
          <button className="text-button" onClick={() => {
            change(current => writeStays(current, tripStays(current).filter(entry => entry.id !== stay.id)))
            notify('Stay removed.', () => change(current => {
              const existing = tripStays(current)
              return existing.some(entry => entry.id === stay.id) ? current : writeStays(current, [...existing, stay])
            }))
          }}>Remove stay</button></div>}
      </section>
    })}
    {canEdit && <button className="primary left" onClick={() => edit()}><Hotel size={17} /> {stays.length ? 'Add another stay' : 'Add stay'}</button>}
  </div>
}

export function TripForm({ trip, save, editStay }: { trip: Trip; editStay?: () => void; save: (fn: (trip: Trip) => Trip) => void }) {
  const [error, setError] = useState('')
  const [destination, setDestination] = useState(trip.destination)
  const [cover, setCover] = useState(() => tripCover(trip))
  const [customCover, setCustomCover] = useState(trip.cover.some(photo => photo.startsWith('data:')))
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
    const place = destination.trim()
    save(current => {
      const length = start ? (end ? differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 : current.length) : current.length
      return { ...current, name, destination: place, cover, start, end: end || (start && format(addDays(parseISO(start), length - 1), 'yyyy-MM-dd')),
        length, dateLabel: undefined, dateShort: undefined, month: undefined, note: get('note'),
        targetMonth: month || undefined, planningBy: month ? format(subMonths(parseISO(month + '-01'), 2), 'yyyy-MM') : undefined,
        planningMode: get('planningMode') === (trip.planningMode || 'collaborate') ? current.planningMode
          : get('planningMode') === 'host' ? 'host' : 'collaborate',
        status: current.status === 'Confirmed' && (!start || !place) ? 'Planning' : current.status,
        items: current.items.map(item => item.day >= length ? { ...item, day: -1 } : item) }
    })
  }}>
    <label>Trip name<input required name="name" maxLength={100} defaultValue={trip.name} /></label>
    <LocationField label="Destination" mode="destination" value={destination} onChange={value => {
      setDestination(value)
      if (!customCover) setCover(coverFor(value, trip.tags, trip.type).slice(0, 3))
    }} />
    {trip.status === 'Idea' ? <label>Target month (optional)<input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label> :
      <div className="form-grid"><label>Start date<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label><label>End date<input type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label></div>}
    {trip.status !== 'Idea' && editStay && <button type="button" className="text-button left" onClick={editStay}>Open stay booking details</button>}
    <label>Description<textarea name="note" defaultValue={trip.note} maxLength={600} /></label>
    <label>Planning access<select name="planningMode" defaultValue={trip.planningMode || 'collaborate'}><option value="collaborate">Collaborate · Everyone can edit</option><option value="host">Host · Guests can vote and propose ideas</option></select></label>
    <Cover photos={cover} small />
    <div className="button-row"><button className="btn-outline" type="button" onClick={() => { setCustomCover(true); setCover([...cover.slice(1), cover[0]]) }}>Shuffle cover</button>
    <label className="btn-outline file-button">Upload photo<input type="file" accept="image/*" onChange={event => {
      const file = event.target.files?.[0]
      if (file) void readPhoto(file).then(photo => { setCustomCover(true); setCover(current => [photo, ...current].slice(0, 3)) }, reason => setError(reason.message))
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
    open('Open a date poll', close => <DateRangesForm month={trip.targetMonth || trip.start.slice(0, 7)} save={options => {
      const poll: Poll = { id: uid(), kind: 'dates', question: 'Which dates work?', deadline: new Date(Date.now() + 7 * 86400000).toISOString(), options, multiple: true }
      change(current => ({ ...current, polls: [...current.polls.map(entry => isOpenPoll(entry) && isDatePoll(entry) ? { ...entry, closed: true } : entry), poll] }))
      close(); notify('Date poll published.')
    }} />)
  }
  function edit() {
    open('Change trip dates', close => <DateChangeForm trip={trip} save={(start, end) => {
      change(current => setTripDates(current, start, end))
      close(); notify('Trip dates saved.')
    }} />)
  }
  return <div className="stack">
    {trip.start ? <div className="card compact stack"><h3>{dates(trip)}</h3><p>These dates are on your itinerary.</p></div>
      : <p className="muted">{monthLabel(trip.targetMonth) || 'Trip dates are open.'}</p>}
    {isOrganizer && <div className="button-row"><button className="primary" onClick={edit}>{trip.start ? 'Change dates' : 'Set dates'}</button>
      <button className="btn-outline" onClick={create}><CalendarDays size={17} /> Open a poll</button></div>}
    {isOrganizer && !!polls.length && <p className="muted">Opening a new poll closes the current date poll.</p>}
    {polls.map(poll => <PollCard key={poll.id} poll={poll} context="Select all that work" vote={index => vote ? vote(poll, index) : cast(change, poll.id, index)} />)}
    {!!polls.length && <button className="btn-outline left" onClick={() => go('/trip/' + trip.id + '/votes')}>{isOrganizer ? 'Manage votes' : 'View all votes'}</button>}
    {selected.length > 0 && <section className="card compact stack"><h3>Compare your selected dates</h3><FlightSearch trip={trip} city={city} go={go} preferVotes /></section>}
  </div>
}

function DateChangeForm({ trip, save }: { trip: Trip; save: (start: string, end: string) => void }) {
  const [start, setStart] = useState(trip.start)
  const [end, setEnd] = useState(trip.end)
  const [error, setError] = useState('')
  const shorter = start && end && end >= start && differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 < trip.length
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    if (!addRange([], start, end)) { setError('Choose a date range of up to 60 days.'); return }
    save(start, end)
  }}>
    <div className="form-grid"><label>Start date<input type="date" required value={start} onChange={event => setStart(event.target.value)} /></label>
    <label>End date<input type="date" required min={start || undefined} value={end} onChange={event => setEnd(event.target.value)} /></label></div>
    {shorter && <p className="muted">Activities beyond the new end date will move to Ideas.</p>}
    {error && <p role="alert" className="form-error">{error}</p>}<button className="primary">Save dates</button>
  </form>
}

export function FlightSearch({ trip, city, go, preferVotes }: { trip: Trip; city: string; go: (path: string) => void; preferVotes?: boolean }) {
  if (!trip.destination) return <p className="muted">Add a destination to search flights.</p>
  if (!city) return <button className="btn-outline left" onClick={() => go('/you/settings')}>Add home city in Settings</button>
  const datesToSearch = preferVotes || !trip.start ? selectedDates(trip) : []
  return <div className="stack">
    {datesToSearch.length ? datesToSearch.map((option, index) => <External key={index} href={flights(city, trip.destination, option.start, option.end)}><Plane size={17} /> Google Flights · {option.label}</External>)
      : <External href={flights(city, trip.destination, trip.start, trip.end)}><Plane size={17} /> Google Flights</External>}
  </div>
}

export function openTravel(open: OpenSheet, trip: Trip, change: ChangeTrip, notify: Notify, manageOthers = false) {
  const self = trip.people.find(person => person.name === 'You')
  function choose(other: boolean) {
    open(other ? 'Add travel details for others' : 'Add your travel details', () => <div className="stack">
      <button className="primary" onClick={() => editTransport(open, trip, change, notify, 'arrivals', undefined, other ? undefined : self, other)}>Add arrival</button>
      <button className="btn-outline" onClick={() => editTransport(open, trip, change, notify, 'departures', undefined, other ? undefined : self, other)}>Add departure</button>
    </div>)
  }
  if (!manageOthers) { choose(false); return }
  open('Travel details', () => <div className="stack"><button className="primary" onClick={() => choose(false)}>Your travel details</button>
    <button className="btn-outline" onClick={() => choose(true)}>Add travel details for others</button></div>)
}
export function Travel({ trip, city, go, editEstimate, change, open, notify }: {
  trip: Trip; city: string; go: (path: string) => void; editEstimate?: () => void; change: ChangeTrip; open: OpenSheet; notify: Notify
}) {
  const estimate = budgetSummary(trip).flights
  return <div className="stack">
    <section className="card compact stack">
      <h3>Group transport</h3>
      <button className="primary left" onClick={() => openTravel(open, trip, change, notify, !!editEstimate)}>Add travel</button>
      <button className="btn-outline left" onClick={() => go('/trip/' + trip.id + '/people')}>See all arrivals and departures</button>
    </section>
    <section className="card compact stack">
      <h3>Compare flights</h3>
      {city && <p>Roundtrip from {city}{trip.destination ? ' to ' + trip.destination : ''}</p>}
      {trip.flightBudget && <p>Planning estimate · <strong>{trip.flightBudget}</strong>{estimate !== undefined && <small>Budget uses up to {money(estimate, trip.currency)} per person.</small>}</p>}
      <FlightSearch trip={trip} city={city} go={go} />
      {editEstimate && <button className="text-button left" onClick={editEstimate}>{trip.flightBudget ? 'Edit flight estimate' : 'Save an estimate from Google Flights'}</button>}
    </section>
  </div>
}
