import { useState, type FormEvent } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO, subMonths } from 'date-fns'
import { ArrowRight, Bookmark, CalendarDays, ChevronLeft, ImagePlus, Shuffle, X } from 'lucide-react'
import { blankTrip, coverFor, isReferenceScreenshot, tripTypes, uid, vibes, type Person, type PlanningMode, type Template, type Trip } from './data'
import { Cover, PlanningAccess, readPhoto } from './ui'
import { Emoji, emojiOptions } from './Emoji'
import { remixItems } from './tripDetails'
import { LocationField } from './LocationField'

const coverSlots = ['Main photo', 'Top right', 'Bottom right']

export function CreateTrip({ template, previous, initialMode, person, close, save, join }: {
  template?: Template; previous?: Trip; initialMode?: 'idea' | 'planning'; person: Person; close: () => void; join?: () => void; save: (trip: Trip, budget: string) => Promise<void>
}) {
  const [mode, setMode] = useState(initialMode)
  const [step, setStep] = useState(0)
  const [name, setName] = useState(template?.title || '')
  const [type, setType] = useState(template?.sample ? 'Friends' : 'TBD')
  const [destination, setDestination] = useState(template?.destination || '')
  const [tags, setTags] = useState(template?.tags || [])
  const [custom, setCustom] = useState('')
  const [visual, setVisual] = useState<'icon' | 'photos'>('photos')
  const [icon, setIcon] = useState('')
  const [coverOverrides, setCoverOverrides] = useState<Record<number, string>>({})
  const [shuffleSlots, setShuffleSlots] = useState<number[]>([])
  const [replaceSlot, setReplaceSlot] = useState(0)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [start, setStart] = useState(template?.sample?.start || '')
  const [end, setEnd] = useState(template?.sample?.end || '')
  const [length, setLength] = useState(template?.length || 3)
  const [targetMonth, setTargetMonth] = useState(template?.sample?.start.slice(0, 7) || '')
  const [budget, setBudget] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [planningMode, setPlanningMode] = useState<PlanningMode>('collaborate')
  const [error, setError] = useState('')
  const [filing, setFiling] = useState(false)

  const generated = coverFor(destination, tags, type)
  const base = [...new Set([...(template?.destination === destination ? template.cover : []), ...generated])]
    .filter(photo => !isReferenceScreenshot(photo))
  const cover = base.slice(0, 3).map((photo, slot) => coverOverrides[slot] || photo)

  function shufflePhotos(slots: number[]) {
    const next = [...cover]
    for (const slot of slots) {
      const available = base.filter(photo => !next.includes(photo) && photo !== cover[slot])
      const unused = available.filter(photo => !cover.includes(photo))
      const choices = unused.length ? unused : available
      if (choices.length) next[slot] = choices[Math.floor(Math.random() * choices.length)]
    }
    setCoverOverrides(current => {
      const updates = { ...current }
      for (const slot of slots) updates[slot] = next[slot]
      return updates
    })
  }
  const calculated = start && end ? differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 : undefined
  const idea = mode === 'idea'

  async function saveTrip() {
    if (filing || readingPhoto) return
    if (!name.trim()) { setStep(0); setError('Enter a name for your trip.'); return }
    if (!idea && end && (!start || !calculated || calculated < 1 || calculated > 60)) {
      setStep(2); setError('Choose a valid date range of up to 60 days.'); return
    }
    const basic = blankTrip(uid(), name.trim())
    const tripLength = idea ? length : calculated || length
    const sample = template?.sample
    const items = (sample ? template.items.filter(item => item.kind !== 'Stay').map(item => ({ ...item, id: uid() })) :
      template ? remixItems(template.items) : []).map(item => ({ ...item, day: idea || item.day >= tripLength ? -1 : item.day }))
    const stays = !idea && sample ? sample.stays.filter(stay => stay.checkInDay < tripLength).map(({ checkInDay, checkOutDay, ...stay }) => ({
      ...stay, id: uid(), checkInDate: start ? format(addDays(parseISO(start), checkInDay), 'yyyy-MM-dd') : undefined,
      checkOutDate: start && checkOutDay < tripLength ? format(addDays(parseISO(start), checkOutDay), 'yyyy-MM-dd') : undefined,
    })) : undefined
    setFiling(true)
    try {
      await save({ ...basic, type, destination: destination.trim(), status: idea ? 'Idea' : 'Planning',
        start: idea ? '' : start, end: idea ? '' : end || (start && format(addDays(parseISO(start), tripLength - 1), 'yyyy-MM-dd')),
        length: tripLength, targetMonth: idea ? targetMonth : undefined,
        planningBy: idea && targetMonth ? format(subMonths(parseISO(targetMonth + '-01'), 2), 'yyyy-MM') : undefined,
        planningMode, currency, tags, cover, note: template?.notes, icon: icon || undefined, people: [person], items, stays,
        pins: sample?.references || basic.pins,
        packing: sample?.packing.map(label => ({ id: uid(), label, done: false, section: 'personal' as const, personal: true })) || basic.packing,
      }, idea ? '' : budget)
    } finally { setFiling(false) }
  }

  function advance(event: FormEvent) {
    event.preventDefault(); setError('')
    if (step === 2 || (idea && step === 1)) void saveTrip()
    else if (step === 0 && !name.trim()) setError('Enter a name for your trip.')
    else setStep(step + 1)
  }

  if (!mode) return <div className="screen create-screen">
    <button className="icon-button" aria-label="Close create trip" onClick={close}><X /></button>
    <h1>{previous ? 'Where next?' : 'Start something new'}</h1>
    <button className="card compact list-link" onClick={() => setMode('idea')}><span className="icon-tile"><Bookmark /></span><span><strong>Save for later</strong><small>Keep a destination or trip idea for the future.</small></span><ArrowRight size={18} /></button>
    <button className="card compact list-link" onClick={() => setMode('planning')}><span className="icon-tile"><CalendarDays /></span><span><strong>Start planning</strong><small>Pick dates, invite friends, and build an itinerary.</small></span><ArrowRight size={18} /></button>
    {join && <button className="card compact list-link" onClick={join}><span className="icon-tile"><ArrowRight /></span><span><strong>Join a trip</strong><small>Paste an invitation link.</small></span></button>}
  </div>

  const steps = idea ? ['Trip basics', 'Trip look'] : ['Trip basics', 'Trip look', 'Dates and budget']
  return <div className="screen create-screen">
    <div className="row-between wizard-top"><button className="icon-button" aria-label={step ? 'Previous step' : 'Back to trip options'} onClick={() => { setError(''); if (step) setStep(step - 1); else if (initialMode) close(); else setMode(undefined) }}>{step || !initialMode ? <ChevronLeft /> : <X />}</button><span>Step {step + 1} of {steps.length}</span><button className="text-button" disabled={!name.trim() || filing || readingPhoto} onClick={() => void saveTrip()}>{idea ? 'Save idea' : 'Save trip'}</button></div>
    <div className="wizard-progress" aria-hidden="true">{steps.map((option, index) => <span key={option} className={index <= step ? 'complete' : ''} />)}</div>
    <h1>{idea ? 'Save an idea' : 'Plan a trip'}</h1>
    <form className="form-stack" onSubmit={advance} key={step}>
      {step === 0 && <>
        <label>Trip name<input value={name} onChange={event => setName(event.target.value)} required maxLength={100} placeholder="e.g. Euro Summer" /></label>
        <LocationField label="Destination" mode="destination" value={destination} onChange={setDestination} placeholder="City or region" />
        <fieldset><legend>What kind of trip?</legend><div className="chips">{tripTypes.map(value => <button type="button" className="chip" aria-pressed={type === value} key={value} onClick={() => setType(value)}>{value}</button>)}</div></fieldset>
        {idea && <label>When are you thinking? (optional)<input type="month" value={targetMonth} onChange={event => setTargetMonth(event.target.value)} /></label>}
      </>}
      {step === 1 && <>
        <fieldset><legend>Pick up to three vibes</legend><div className="chips">{[...new Set([...vibes, ...tags])].map(value => <button className="chip" type="button" aria-pressed={tags.includes(value)} disabled={tags.length >= 3 && !tags.includes(value)} key={value} onClick={() => setTags(tags.includes(value) ? tags.filter(tag => tag !== value) : [...tags, value])}>{value}</button>)}</div></fieldset>
        <div className="input-button"><input aria-label="Custom vibe" maxLength={26} placeholder="Add your own vibe" value={custom} onChange={event => setCustom(event.target.value)} /><button type="button" className="btn-outline" disabled={!custom.trim() || tags.length >= 3} onClick={() => { setTags([...new Set([...tags, custom.trim()])]); setCustom('') }}>Add</button></div>
        <fieldset><legend>Trip look</legend><div className="chips">{(['icon', 'photos'] as const).map(option => <button className="chip" type="button" key={option} aria-pressed={visual === option} onClick={() => setVisual(option)}>{option === 'icon' ? 'Icon' : 'Cover photos'}</button>)}</div></fieldset>
        {visual === 'icon' ? <div className="emoji-picker">{emojiOptions.map(([emoji, label]) => <button type="button" className="btn-outline" key={emoji} aria-pressed={icon === emoji} aria-label={label} onClick={() => setIcon(emoji)}><Emoji value={emoji} /></button>)}</div>
          : <div className="stack">
            <div className="card cover-card"><Cover photos={cover} small /></div>
            <div className="form-grid">
              <label>Photo to replace<select value={replaceSlot} disabled={readingPhoto} onChange={event => setReplaceSlot(Number(event.target.value))}>
                {coverSlots.map((label, slot) => <option key={label} value={slot}>{label}</option>)}
              </select></label>
              <label className="btn-outline file-button">{readingPhoto ? 'Reading photo…' : 'Upload replacement photo'}<input type="file" accept="image/*" disabled={readingPhoto} onChange={event => {
                const file = event.currentTarget.files?.[0]
                if (!file) return
                event.currentTarget.value = ''
                setError(''); setReadingPhoto(true)
                void readPhoto(file).then(photo => {
                  setCoverOverrides(current => ({ ...current, [replaceSlot]: photo }))
                }, reason => setError(reason.message)).finally(() => setReadingPhoto(false))
              }} /></label>
            </div>
            <fieldset><legend>Photos to shuffle</legend><div className="chips">
              {coverSlots.map((label, slot) => <label className="checkbox" key={label}><input type="checkbox" checked={shuffleSlots.includes(slot)} onChange={event => {
                setShuffleSlots(event.currentTarget.checked ? [...shuffleSlots, slot] : shuffleSlots.filter(entry => entry !== slot))
              }} /> {label}</label>)}
            </div></fieldset>
            <div className="button-row">
              <button type="button" className="btn-outline" disabled={readingPhoto || !shuffleSlots.length} onClick={() => shufflePhotos(shuffleSlots)}><Shuffle size={17} /> Shuffle selected</button>
              <button type="button" className="btn-outline" disabled={readingPhoto} onClick={() => shufflePhotos([0, 1, 2])}>Shuffle all</button>
            </div>
          </div>}
      </>}
      {step === 2 && !idea && <>
        <div className="form-grid"><label>Start date<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label><label>End date<input type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label></div>
        <label>Trip length (days)<input type="number" min="1" max="60" value={calculated ?? length} readOnly={calculated !== undefined} onChange={event => setLength(Math.max(1, Math.min(60, Number(event.target.value))))} /></label>
        <div className="form-grid"><label>Individual maximum budget (optional)<input type="number" min="0" max="1000000" value={budget} onChange={event => setBudget(event.target.value)} placeholder="Per person" /></label>
        <label>Currency<select aria-label="Currency" value={currency} onChange={event => setCurrency(event.target.value)}>{['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'GTQ', 'MXN'].map(code => <option key={code}>{code}</option>)}</select></label></div>

      </>}
      {!idea && step === 0 && <PlanningAccess mode={planningMode} onChange={setPlanningMode} />}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row wizard-actions"><button className="primary" type="submit" disabled={filing || readingPhoto}>{step === steps.length - 1 ? idea ? 'Save idea' : 'Create trip' : 'Continue'} <ArrowRight size={18} /></button></div>
    </form>
  </div>
}
