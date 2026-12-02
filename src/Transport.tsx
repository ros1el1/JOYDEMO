import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { CalendarClock, Car, Plane, Plus } from 'lucide-react'
import { uid, type Arrival, type Person, type Trip } from './data'
import { useFlightUpdates, type FlightUpdate, type TransportDirection } from './flightStatus'
import { LocationField, airportCode } from './LocationField'
import { ReadConfirmation, fieldFromText, toTime } from './ocr'
import type { ChangeTrip, Notify, OpenSheet } from './Planner'
import { Avatar, External, googleSearch, timeLabel } from './ui'

const heading = { arrivals: 'Arrivals', departures: 'Departures' } as const
const single = { arrivals: 'arrival', departures: 'departure' } as const
export const travelerKey = (person: Person) => person.id || person.name
export const travelingWith = (entry: Arrival) => [entry.person, ...(entry.companions || [])]
const entryKey = (entry: Arrival) => entry.id || travelerKey(entry.person)

function saveTransport(entries: Arrival[], incoming: Arrival, previous?: Arrival) {
  const membership = new Set(travelingWith(incoming).map(travelerKey))
  return [...entries.flatMap(entry => {
    if (previous && entryKey(entry) === entryKey(previous)) return []
    const people = travelingWith(entry).filter(person => !membership.has(travelerKey(person)))
    if (!people.length) return []
    return [{ ...entry, person: people[0], companions: people.slice(1) }]
  }), incoming]
}

export function editTransport(open: OpenSheet, trip: Trip, change: ChangeTrip, notify: Notify, direction: TransportDirection, initial?: Arrival, traveler?: Person) {
  const existing = initial || (traveler ? trip[direction]?.find(entry => travelingWith(entry).some(person => travelerKey(person) === travelerKey(traveler))) : undefined)
  open((existing ? 'Edit ' : 'Add ') + single[direction], close => <TransportForm trip={trip} direction={direction} initial={existing} traveler={traveler} save={entry => {
    change(current => ({ ...current, [direction]: saveTransport(current[direction] || [], entry, existing) }))
    close(); notify(heading[direction].slice(0, -1) + ' saved.')
  }} />)
}

function TransportForm({ trip, initial, traveler, direction, save }: { trip: Trip; initial?: Arrival; traveler?: Person; direction: TransportDirection; save: (entry: Arrival) => void }) {
  const travelers = trip.people.filter(person => person.rsvp !== 'out')
  const self = travelers.find(person => person.name === 'You')
  const [selected, setSelected] = useState(initial ? travelingWith(initial).map(travelerKey)
    : traveler ? [travelerKey(traveler)] : self ? [travelerKey(self)] : [])
  const [mode, setMode] = useState<NonNullable<Arrival['mode']>>(initial?.mode || (initial?.status === 'By car' ? 'Car' : 'Flight'))
  const [from, setFrom] = useState(initial?.departurePoint || initial?.origin || (direction === 'arrivals' ? (traveler || self)?.city || '' : trip.destination))
  const [to, setTo] = useState(initial?.arrivalPoint || (direction === 'arrivals' ? trip.destination : (traveler || self)?.city || ''))
  const [service, setService] = useState(initial?.service || '')
  const [date, setDate] = useState(initial?.date || (direction === 'arrivals' ? trip.start : trip.end))
  const [time, setTime] = useState(toTime(initial?.time || ''))
  const [error, setError] = useState('')
  function parse(text: string) {
    const leg = fieldFromText(text, direction === 'arrivals' ? /^(?:arrival|arrives?|arriving)(?:\s+time)?\b\s*[:–—-]?\s*/i : /^(?:departure|departs?|departing)(?:\s+time)?\b\s*[:–—-]?\s*/i)
    const number = /\b([A-Z][A-Z\d])\s*(\d{2,4})\b/.exec(text)
    const day = /\b\d{4}-\d{2}-\d{2}\b/.exec(leg)?.[0]
    const point = /\b[A-Z]{3}\b/.exec(leg)?.[0]
    const foundTime = toTime(leg)
    if (foundTime) setTime(foundTime)
    if (number) setService(number[1] + ' ' + number[2])
    if (day) setDate(day)
    if (point) (direction === 'arrivals' ? setTo : setFrom)(point)
    setError(!foundTime && !number ? 'Check the confirmation and enter the flight details below.' : '')
  }

  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const group = selected.flatMap(key => travelers.filter(person => travelerKey(person) === key))
    if (!group.length) { setError('Choose at least one traveler.'); return }
    const [hour, minute] = time.split(':').map(Number)
    const identifier = mode === 'Car' ? '' : service.trim()
    save({ id: initial?.id || uid(), person: group[0], companions: group.slice(1), mode,
      origin: from.trim(), departurePoint: from.trim(), arrivalPoint: to.trim(), service: identifier, date, time: timeLabel(time),
      minutes: hour * 60 + minute - 720, status: initial?.service === identifier && initial?.mode === mode ? initial.status : '',
      route: [from.trim(), to.trim()].filter(Boolean).join(' → ') + (identifier ? ' · ' + identifier : '') })
  }}>
    <label>Travel by<select aria-label="Travel by" value={mode} onChange={event => setMode(event.target.value as NonNullable<Arrival['mode']>)}><option>Flight</option><option>Car</option><option>Train</option></select></label>
    {mode === 'Flight' && <ReadConfirmation onRead={parse} />}
    <LocationField label={mode === 'Flight' ? 'Departing city or airport' : mode === 'Train' ? 'Departing city or station' : 'Departing city or pickup point'} mode={mode === 'Flight' ? 'transport' : 'city'} value={from} onChange={setFrom} />
    <LocationField label={mode === 'Flight' ? 'Arriving city or airport' : mode === 'Train' ? 'Arriving city or station' : 'Arriving city or drop-off point'} mode={mode === 'Flight' ? 'transport' : 'city'} value={to} onChange={setTo} />
    {mode !== 'Car' && <label>{mode === 'Flight' ? 'Flight number' : 'Train service'}<input value={service} maxLength={80} onChange={event => setService(event.target.value)} placeholder={mode === 'Flight' ? 'e.g. DL 1287' : undefined} /></label>}
    <div className="form-grid"><label>{heading[direction].slice(0, -1)} date<input type="date" value={date} required onChange={event => setDate(event.target.value)} /></label>
      <label>Local {single[direction]} time<input type="time" value={time} required onChange={event => setTime(event.target.value)} /></label></div>
    <fieldset><legend>Travelers on this {mode === 'Flight' ? 'flight' : 'journey'}</legend>
      {travelers.map(person => <label className="checkbox" key={travelerKey(person)}><input type="checkbox" checked={selected.includes(travelerKey(person))} onChange={() => {
        const key = travelerKey(person)
        setSelected(current => current.includes(key) ? current.filter(candidate => candidate !== key) : [...current, key])
      }} />{person.name}</label>)}
    </fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary">Save {single[direction]}</button>
  </form>
}

const clockMinutes = (time?: string) => {
  if (!time) return undefined
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}
type TimedEntry = { entry: Arrival; date: string; minutes: number; time: string; flight?: string; update?: FlightUpdate | null }
const dateTitle = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? format(parseISO(value), 'EEE, MMM d') : 'Date not set'
function Timeline({ items }: { items: TimedEntry[] }) {
  const dates = [...new Set(items.map(item => item.date))]
  return <div className="card compact stack"><h3><CalendarClock className="inline-icon" size={17} /> Timeline</h3>
    {dates.map(date => <div className="stack" key={date}><strong>{dateTitle(date)}</strong>
      <ol className="transport-timeline">{items.filter(item => item.date === date).map(({ entry, time, update }) => <li key={entryKey(entry)}>
        <time>{time}</time><span>{travelingWith(entry).map(person => person.name).join(', ')}{update?.delayMinutes ? <small>{update.delayMinutes} min delay</small> : null}</span>
      </li>)}</ol></div>)}
  </div>
}

function reminderText(direction: TransportDirection, people: Person[], trip: Trip) {
  return 'Hi ' + people.map(person => person.name).join(', ') + '! Could you add your ' + single[direction] + ' date and time for ' + trip.name + ' in Joliday?'
}
export function TransportList({ trip, direction, open, notify, change }: { trip: Trip; direction: TransportDirection; open: OpenSheet; notify: Notify; change: ChangeTrip }) {
  const raw = trip[direction] || []
  const flights = useFlightUpdates(raw, direction)
  const [showTimeline, setShowTimeline] = useState(true)
  const list = raw.map((entry): TimedEntry => {
    const { flight, update } = flights.forEntry(entry)
    return { entry, date: update?.date || entry.date || (direction === 'arrivals' ? trip.start : trip.end), minutes: clockMinutes(update?.time) ?? entry.minutes + 720,
      time: update?.time ? timeLabel(update.time) : entry.time, flight, update }
  }).sort((a, b) => a.date.localeCompare(b.date) || a.minutes - b.minutes)
  const travelers = new Set(raw.flatMap(entry => travelingWith(entry).map(travelerKey)))
  const missing = trip.people.filter(person => person.rsvp !== 'out' && person.rsvp !== 'invited' && !travelers.has(travelerKey(person)))
  const remindable = missing.filter(person => person.name !== 'You')
  const sameAirport = (entry: Arrival) => entry.mode === 'Car' || entry.mode === 'Train' || entry.status === 'By car' ? ''
    : airportCode(direction === 'arrivals' ? entry.arrivalPoint || entry.status : entry.departurePoint)
  const rides = list.flatMap((item, index) => {
    const code = sameAirport(item.entry)
    if (!code || /cancel|divert/i.test(item.update?.status || '')) return []
    const following = list.slice(index + 1).filter(other => sameAirport(other.entry) === code && other.date === item.date &&
      other.minutes - item.minutes <= 45 && !/cancel|divert/i.test(other.update?.status || ''))
    const people = [...new Map([item, ...following].flatMap(entry => travelingWith(entry.entry)).map(person => [travelerKey(person), person])).values()]
    return people.length > 1 ? [{ code, people, time: item.time }] : []
  }).sort((a, b) => b.people.length - a.people.length)
  const ride = rides[0]
  return <section className="stack" id={'trip-' + direction}>
    <div className="row-between"><h2 className="interface-title">{heading[direction]}</h2>
      <button className="text-button" onClick={() => editTransport(open, trip, change, notify, direction)}><Plus size={17} /> Add {single[direction]}</button></div>
    {ride && <div className="sage-card compact stack">
      <p>{ride.people.map(person => person.name).join(', ')} {direction === 'arrivals' ? 'arrive at' : 'leave from'} {ride.code} around {ride.time}.</p>
      <button className="btn-outline left" onClick={() => open('Share a ride', () => <div className="stack">
        <External href={googleSearch(ride.code + ' airport rideshare ' + (direction === 'arrivals' ? 'pickup' : 'dropoff'))}><Car size={17} /> Open airport directions</External>
        <a className="btn-outline" href={'sms:?body=' + encodeURIComponent('Want to share a ride ' + (direction === 'arrivals' ? 'from ' : 'to ') + ride.code + ' around ' + ride.time + '?')}>Draft a text to the group</a>
      </div>)}>Share a ride</button>
    </div>}
    {!!list.length && <><button className="text-button left" aria-expanded={showTimeline} onClick={() => setShowTimeline(value => !value)}>{showTimeline ? 'Hide timeline' : 'Show timeline'}</button>
      {showTimeline && <Timeline items={list} />}</>}
    {!list.length ? <p className="muted">No {direction} added yet.</p> : <div className="card divided">{list.map(({ entry, date, time, flight, update }) => <div className="arrival-row transport-row" key={entryKey(entry)}>
      <Avatar person={entry.person} /><div><strong>{travelingWith(entry).map(person => person.name).join(', ')}</strong><small>{entry.route}</small>
        {entry.mode && <small>{entry.mode}</small>}
        {flight && !update && <External className="text-button left" href={googleSearch(flight + ' flight status ' + date)}>Check flight status</External>}
      </div><div className="arrival-time"><strong>{time}</strong><small>{date && dateTitle(date)}</small>
        {update ? <small aria-label="Live flight status">{update.status}{update.delayMinutes ? ' · ' + update.delayMinutes + ' min late' : ''}</small>
          : entry.status && <small>{entry.status}</small>}
        <button className="text-button" aria-label={'Edit ' + single[direction] + ' for ' + entry.person.name} onClick={() => editTransport(open, trip, change, notify, direction, entry)}>Edit</button>
      </div>
    </div>)}</div>}
    {!!missing.length && <div className="card compact stack"><div><strong>Still missing {direction}</strong><small>{missing.map(person => person.name).join(', ')}</small></div>
      {!!remindable.length && <button className="btn-outline left" onClick={() => open('Remind travelers', () => <div className="stack">
        <p>{reminderText(direction, remindable, trip)}</p>
        <a className="primary left" href={'sms:?body=' + encodeURIComponent(reminderText(direction, remindable, trip))}>Draft reminder text</a>
        <button className="btn-outline left" onClick={() => void navigator.clipboard?.writeText(reminderText(direction, remindable, trip)).then(() => notify('Reminder copied.'), () => notify('Use the draft text link to share.'))}>Copy reminder</button>
      </div>)}>Remind travelers</button>}
    </div>}
  </section>
}
