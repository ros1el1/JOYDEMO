import { useState, type FormEvent } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowRight, CalendarDays, ChevronLeft, Compass, MapPin, Shuffle, X } from 'lucide-react'
import { blankTrip, coverFor, templates, tripTypes, uid, vibes, type Person, type Template, type Trip } from './data'
import { Cover } from './ui'
const destinations = ['Guatemala', 'Antigua Guatemala', 'Lake Atitlán', 'Austin', 'Lisbon, Portugal', 'New York', 'Tulum', 'San Francisco', 'Singapore', 'Paris']
export function CreateTrip({ template, previous, person, close, save }: { template?: Template; previous?: Trip; person: Person; close: () => void; save: (trip: Trip, budget: string) => void }) {
  const [step, setStep] = useState(0)
  const [name, setName] = useState(template?.title || '')
  const [type, setType] = useState(previous?.type || 'Friends')
  const [destination, setDestination] = useState(template?.destination || '')
  const [undecided, setUndecided] = useState(false)
  const [tags, setTags] = useState(template?.tags || previous?.tags || [])
  const [custom, setCustom] = useState('')
  const [shuffle, setShuffle] = useState(0)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [length, setLength] = useState(template?.length || 3)
  const [budget, setBudget] = useState('')
  const [flightBudget, setFlightBudget] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [error, setError] = useState('')
  const [filing, setFiling] = useState(false)
  const possible = (template?.destination === destination ? template.cover : coverFor(destination)) || coverFor('')
  const ordered = [...possible.slice(shuffle % possible.length), ...possible.slice(0, shuffle % possible.length)]
  const options = ['Trip basics', 'Destination and vibe', 'Dates and budget']
  const saveTrip = async () => {
    if (!name.trim()) { setStep(0); setError('Enter a name for your trip.'); return }
    if (end && (!start || end < start || differenceInCalendarDays(parseISO(end), parseISO(start)) > 59)) {
      setStep(2); setError('Choose a valid date range of up to 60 days.'); return
    }
    const trip = blankTrip(uid(), name.trim())
    const tripLength = start && end ? differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 : length
    setFiling(true)
    try {
      await save({ ...trip, type, destination: undecided ? '' : destination.trim(), status: destination.trim() || start || undecided ? 'Planning' : 'Idea',
        start, end: end || (start && format(addDays(parseISO(start), tripLength - 1), 'yyyy-MM-dd')), length: tripLength,
        tags, cover: ordered, currency, people: previous ? [person, ...previous.people.filter(member => member.name !== 'You' && member.rsvp !== 'out')] : [person],
        note: template?.notes, flightBudget: flightBudget.trim(),
        items: template?.items.map(item => ({ ...item, id: uid(), day: item.day < tripLength ? item.day : -1 })) || [],
        polls: undecided ? [{ id: uid(), question: 'Where should we go?', deadline: new Date(Date.now() + 172800000).toISOString(), options: templates.map(template => ({ label: template.destination, detail: template.budget + ' / person', votes: 0 })) }] : [],
      }, budget)
    } finally { setFiling(false) }
  }
  const advance = (event: FormEvent) => {
    event.preventDefault(); setError('')
    if (step === options.length - 1) void saveTrip()
    else { if (step === 0 && !name.trim()) { setError('Enter a name for your trip.'); return }; setStep(step + 1) }
  }
  return <div className="screen create-screen">
    <div className="row-between wizard-top"><button className="icon-button" aria-label={step ? 'Previous step' : 'Close create trip'} onClick={() => step ? setStep(step - 1) : close()}>{step ? <ChevronLeft /> : <X />}</button><span>Step {step + 1} of {options.length}</span><button className="text-button" disabled={!name.trim() || filing} onClick={() => void saveTrip()}>Save trip</button></div>
    <div className="wizard-progress" aria-hidden="true">{options.map((option, index) => <span key={option} className={index <= step ? 'complete' : ''} />)}</div>
    <h1>{previous ? 'Where next?' : template ? 'Use this template' : 'Create trip'}</h1>
    <form className="form-stack" onSubmit={advance} key={step}>
      {step === 0 && <>
        {template && <div className="card cover-card"><Cover photos={ordered} small /></div>}
        <label>Trip name<input value={name} onChange={event => setName(event.target.value)} required maxLength={100} placeholder="e.g. Guatemala with friends" /></label>
        <fieldset><legend>What kind of trip?</legend><div className="chips">{tripTypes.map(value => <button type="button" className="chip" aria-pressed={type === value} key={value} onClick={() => setType(value)}>{value}</button>)}</div></fieldset>
        {previous && <p className="muted">Start with the same travel group from {previous.name}.</p>}
      </>}
      {step === 1 && <>
        <p className="muted">Choose a destination to start with a draft itinerary.</p>
        <label><span><MapPin size={16} className="inline-icon" /> Destination</span><input list="trip-destinations" value={destination} onChange={event => { setDestination(event.target.value); setUndecided(false) }} placeholder="City or region" maxLength={100} /><datalist id="trip-destinations">{destinations.map(value => <option key={value} value={value} />)}</datalist></label>
        <button className="btn-outline" type="button" aria-pressed={undecided} onClick={() => { setUndecided(!undecided); setDestination('') }}><Compass size={18} /> Help us decide</button>
        <fieldset><legend>Pick up to three vibes</legend><div className="chips">{[...new Set([...vibes, ...tags])].map(value => <button className="chip" type="button" aria-pressed={tags.includes(value)} disabled={tags.length === 3 && !tags.includes(value)} key={value} onClick={() => setTags(tags.includes(value) ? tags.filter(tag => tag !== value) : [...tags, value])}>{value}</button>)}</div></fieldset>
        <div className="input-button"><input aria-label="Custom vibe" maxLength={26} placeholder="Add your own vibe" value={custom} onChange={event => setCustom(event.target.value)} /><button type="button" className="btn-outline" disabled={!custom.trim() || tags.length === 3} onClick={() => { setTags([...new Set([...tags, custom.trim()])]); setCustom('') }}>Add</button></div>
        <div className="card cover-card"><Cover photos={ordered} small /></div><button type="button" className="btn-outline" onClick={() => setShuffle(shuffle + 1)}><Shuffle size={17} /> Shuffle cover</button>
      </>}
      {step === 2 && <>
        <h2><CalendarDays size={20} className="inline-icon" /> When are we going?</h2>
        <div className="form-grid"><label>Start date<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label><label>End date<input type="date" min={start || undefined} value={end} onChange={event => setEnd(event.target.value)} /></label></div>
        <p className="muted">Leave dates blank to find availability together.</p>
        <label>Trip length (days)<input type="number" min="1" max="60" value={length} onChange={event => setLength(Math.max(1, Math.min(60, Number(event.target.value))))} /></label>
        <label>Currency<select value={currency} onChange={event => setCurrency(event.target.value)}>{['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'GTQ', 'MXN'].map(code => <option key={code}>{code}</option>)}</select></label>
        <label>Estimated roundtrip flights per person<input value={flightBudget} onChange={event => setFlightBudget(event.target.value)} placeholder="e.g. $350–500" maxLength={100} /></label>
        <label>Your private budget maximum per person<input type="number" min="0" max="1000000" value={budget} onChange={event => setBudget(event.target.value)} /></label><p className="muted">Your individual amount stays private.</p>
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row wizard-actions"><button className="primary" type="submit" disabled={filing}>{step === options.length - 1 ? 'Create trip' : 'Continue'} <ArrowRight size={18} /></button>{step > 0 && step < options.length - 1 && <button type="button" className="btn-outline" onClick={() => setStep(step + 1)}>Skip</button>}</div>
    </form>
  </div>
}
