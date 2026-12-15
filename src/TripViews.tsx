import { useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowUpRight, CalendarDays, CalendarPlus, Check, ChevronRight, Clipboard, Hotel, Link2, Map, MapPin, Navigation, Plane, Plus, Share, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { coverFor, images, isReferenceScreenshot, tripCover, uid, type PackingItem, type Person, type Poll, type RSVP, type Trip } from './data'
import { Avatar, AvatarStack, Badge, Cover, External, Header, calendarUrl, dates, dayName, googleSearch, statusOf, timeLabel, readPhoto } from './ui'
import { addDateOption, openTravel, TripForm } from './Logistics'
import { Emoji, emojiOptions } from './Emoji'
import { TripWeather } from './TripWeather'
import { itineraryStops, placeHref } from './itineraryStops'
import { tripStays } from './stayDetails'
import { openGroupVote } from './GroupVote'
import { TransportList } from './Transport'
import { isDatePoll, isOpenPoll, isTemplatePoll, monthLabel, setTripDates } from './tripDetails'
import { budgetSummary, highestEstimate, money, packingSection, packingSuggestions } from './planning'
import { PollCard, cast, patchPoll, planB, SingleInput, suggestOption, type OpenSheet, type PlannerProps } from './Planner'

export type TripProps = PlannerProps & {
  share: (mode: 'join' | 'view') => Promise<void>; isOrganizer: boolean; isInitiator: boolean;
  saveBudget: (value: string) => void; setRsvp: (status: RSVP) => void; profileCity: string; setHost: (person: Person, enabled: boolean) => void; showTraveler: (person: Person) => void;
}
export function openRsvp(open: OpenSheet, attendance: string, setRsvp: (status: RSVP) => void) {
  open('Confirm your attendance?', close => <div className="stack">
    {([['in', 'Going'], ['maybe', 'Tentative'], ['out', 'Can’t make it']] as const).map(([value, label]) =>
      <button key={value} className="btn-outline left" aria-pressed={attendance === label} onClick={() => { setRsvp(value); close() }}>{label}</button>)}
  </div>)
}
function CoverForm({ trip, photos, save, notify }: { trip: Trip; photos: string[]; save: (cover: string[], icon?: string) => void; notify: (message: string) => void }) {
  const [cover, setCover] = useState(photos.slice(0, 3))
  const [icon, setIcon] = useState(trip.icon || '')
  const [slot, setSlot] = useState(0)
  const [reading, setReading] = useState(false)
  const pool = [...new Set([...coverFor(trip.destination, trip.tags, trip.type), ...photos])]
  const shuffle = () => {
    const next = [...pool.filter(photo => !cover.includes(photo)), ...pool.filter(photo => cover.includes(photo))]
    setCover(next.slice(0, 3))
  }
  return <form className="form-stack" onSubmit={event => { event.preventDefault(); save(cover, icon || undefined) }}>
    <Cover photos={cover} small />
    <fieldset><legend>Trip icon (optional)</legend><div className="emoji-picker">{emojiOptions.map(([emoji, label]) =>
      <button type="button" key={emoji} aria-label={label} aria-pressed={icon === emoji} className="btn-outline" onClick={() => setIcon(icon === emoji ? '' : emoji)}><Emoji value={emoji} /></button>)}</div></fieldset>
    <label>Photo to replace<select value={slot} onChange={event => setSlot(Number(event.target.value))}>
      {cover.map((_, index) => <option key={index} value={index}>{['Main photo', 'Top right', 'Bottom right'][index]}</option>)}
    </select></label>
    <div className="button-row">
      <button type="button" className="btn-outline" onClick={() => setCover(current => current.map((photo, index) => index === slot ? pool.find(option => !current.includes(option)) || photo : photo))}>Swap one photo</button>
      <button type="button" className="btn-outline" onClick={shuffle}>Shuffle all photos</button>
      <label className="btn-outline file-button">{reading ? 'Reading photo…' : 'Upload cover photo'}<input type="file" accept="image/*" disabled={reading} onChange={event => {
        const file = event.target.files?.[0]
        if (!file) return
        event.currentTarget.value = ''
        setReading(true)
        void readPhoto(file).then(photo => setCover(current => current.map((entry, index) => index === slot ? photo : entry)), error => notify(error.message)).finally(() => setReading(false))
      }} /></label>
    </div>
    <button className="primary" disabled={reading}>Save trip look</button>
  </form>
}

export function Overview({ trip, change, open, notify, go, share, isOrganizer, budget, setRsvp }: TripProps) {
  const status = statusOf(trip)
  const stays = tripStays(trip)
  const route = '/trip/' + trip.id
  const response = trip.people.find(member => member.name === 'You')?.rsvp
  const attendance = response === 'out' ? 'Can’t make it' : response === 'maybe' ? 'Tentative' : response === 'confirmed' || response === 'in' ? 'Going' : ''
  const [coverIndex, setCoverIndex] = useState(0)
  const savedCover = tripCover(trip)
  const alternatives = [...new Set([...(trip.photos || []).map(photo => photo.src), ...coverFor(trip.destination, trip.tags, trip.type)])]
    .filter(photo => !isReferenceScreenshot(photo) && !savedCover.includes(photo))
  const availablePhotos = [...savedCover, ...alternatives]
  const cover = Array.from({ length: 3 }, (_, index) => availablePhotos[(coverIndex + index) % availablePhotos.length]).filter(Boolean)
  const edit = () => open('Edit trip details', close => <TripForm trip={trip} editStay={() => go(route + '/stay')} save={update => { change(update); notify('Trip updated.'); close() }} />)
  const startPlanning = () => {
    change(current => current.status === 'Idea' ? { ...current, status: 'Planning' } : current)
    notify('Trip moved to Planning.')
  }
  return <div className="stack">
    <div className={'card cover-card ' + (status === 'Confirmed' ? 'confirmed-cover' : '')}><Cover photos={cover} />{availablePhotos.length > 1 && <button className="btn-outline shuffle-photos" onClick={() => setCoverIndex(index => (index + 1) % availablePhotos.length)}>Shuffle photos</button>}</div>
    {isOrganizer && <button className="text-button left" onClick={() => open('Trip look', close => <CoverForm trip={trip} photos={[...cover, ...availablePhotos.filter(photo => !cover.includes(photo))]} notify={notify} save={(photos, icon) => {
      change(current => ({ ...current, cover: photos, icon })); setCoverIndex(0); close(); notify('Trip look saved.')
    }} />)}>Change trip look</button>}
    <div className="row-between"><div><p><strong>{trip.destination || 'Destination TBD'}</strong></p><p className="muted">{status === 'Idea' ? monthLabel(trip.targetMonth) || 'Saved for later' : dates(trip)}</p></div><Badge status={status} /></div>
    {!!trip.tags.length && <div className="chips" aria-label="Trip vibe">{trip.tags.map(tag => <span className="chip static" key={tag}>{tag}</span>)}</div>}
    {status === 'Idea' ? <>
      {trip.targetMonth && trip.planningBy && <p className="muted">Start planning by {monthLabel(trip.planningBy)}.</p>}
      <div className="button-row">{isOrganizer && <button className="primary" onClick={startPlanning}>Start planning</button>}
        <button className="btn-outline" onClick={() => go(route + '/ideas')}>Open Ideas</button></div>
    </> : <>
      <AvatarStack people={trip.people} onClick={() => go(route + '/people')} />
      <div className="button-row">
        {status === 'Happening' && <button className="primary" onClick={() => go(route + '/today')}>Open today’s plan</button>}
        <button className="primary" onClick={() => openRsvp(open, attendance, setRsvp)}>{attendance ? 'RSVP · ' + attendance : 'Confirm your attendance?'}</button>
        <button className="btn-outline" onClick={() => go(route + '/plan')}>Open itinerary</button>
        <button className="btn-outline" onClick={() => void share('join')}><Share size={17} /> Invite friends</button>
      </div>
      <TripWeather trip={trip} />
    </>}
    <section className="card compact stack">
      <div className="row-between"><h3>Trip details</h3>
        {isOrganizer && <button className="text-button" onClick={edit}><SlidersHorizontal size={17} /> Edit trip details</button>}
      </div>
      <div className="row-between rule"><span>Destination</span><strong>{trip.destination || 'Still open'}</strong></div>
      <div className="stack rule trip-description"><strong>Description</strong><p>{trip.note || 'No description yet.'}</p></div>
      {status !== 'Idea' && <>
        {[
          { label: 'Dates', path: '/dates', value: trip.start ? dates(trip) : trip.polls.some(poll => isDatePoll(poll) && isOpenPoll(poll)) ? 'Vote on date ranges' : 'Pick dates together', Icon: CalendarDays },
          { label: 'Stay', path: '/stay', value: stays.length > 1 ? stays.length + ' stays' : stays[0]?.name || 'Add a place to stay', Icon: Hotel },
          { label: 'Travel', path: '/people', value: 'See arrivals and departures', Icon: Plane },
        ].map(({ label, path, value, Icon }) =>
          <button className="logistics-row" key={label} onClick={() => go(route + path)}>
            <Icon size={18} /><span><strong>{label}</strong><small>{value}</small></span><ChevronRight size={18} />
          </button>)}
        <button className="btn-outline left" onClick={() => openTravel(open, trip, change, notify, isOrganizer)}><Plane size={17} /> Add travel</button>
      </>}
    </section>
    {status !== 'Idea' && trip.polls.some(poll => isOpenPoll(poll) && !isTemplatePoll(poll)) && <button className="card list-link" onClick={() => go(route + '/votes')}><Check size={19} /><span><strong>Open votes</strong><small>Help make a decision</small></span><ChevronRight size={19} /></button>}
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
export function ToDos({ trip, change, open, notify, isOrganizer, vote, ballot, canEdit = true }: TripProps) {
  const polls = trip.polls.filter(poll => !isTemplatePoll(poll))
  return <div className="stack">
    <section className="card compact stack" aria-label="Trip checklist">
      <div className="row-between"><h2 className="interface-title">Checklist</h2>
        <button className="btn-outline" onClick={() => open('Add a to-do', close =>
          <SingleInput label="To-do" submitLabel="Add to checklist" submit={value => {
            const task = { id: uid(), label: value, done: false }
            change(current => ({ ...current, todos: [...(current.todos || []), task] }))
            close()
          }} />)}><Plus size={17} /> Add to-do</button></div>
      {!trip.todos?.length && <p className="muted">No to-dos yet.</p>}
      {trip.todos?.map(task => <div className="row-between todo-row rule" key={task.id}>
        <label className="checkbox"><input type="checkbox" checked={task.done} onChange={event => {
          const done = event.currentTarget.checked
          change(current => ({ ...current, todos: current.todos?.map(entry => entry.id === task.id ? { ...entry, done } : entry) }))
        }} /><span>{task.label}</span></label>
        <button className="icon-button" aria-label={'Remove to-do ' + task.label} onClick={() => {
          change(current => ({ ...current, todos: current.todos?.filter(entry => entry.id !== task.id) }))
          notify('To-do removed.', () => change(current => ({
            ...current, todos: [...(current.todos || []).filter(entry => entry.id !== task.id), task],
          })))
        }}><X size={17} /></button>
      </div>)}
    </section>
    <h2 className="interface-title">Open votes · {polls.filter(isOpenPoll).length}</h2>
    {[...polls].sort((a, b) => Number(isOpenPoll(b)) - Number(isOpenPoll(a))).map((poll, index, ordered) => <div className="stack" key={poll.id}>
      {!isOpenPoll(poll) && (index === 0 || isOpenPoll(ordered[index - 1])) && <h2 className="interface-title">Closed votes</h2>}
      <PollCard poll={poll} context={isDatePoll(poll) ? 'Trip dates · Select all that work' : [poll.day !== undefined ? dayName(trip, poll.day) : '', timeLabel(poll.time)].filter(Boolean).join(' · ')}
        vote={isDatePoll(poll) ? index => vote ? vote(poll, index) : cast(change, poll.id, index) : undefined}
        submit={isDatePoll(poll) ? undefined : options => ballot ? ballot(poll, options) : patchPoll(change, poll.id, current => ({ ...current,
          choices: current.multiple ? options : undefined, choice: current.multiple ? undefined : options[0] }))}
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
      {isOrganizer && isOpenPoll(poll) && <a className="text-button left" href={'sms:?body=' + encodeURIComponent('Reminder to vote in ' + trip.name +
        ': ' + poll.question + '. Please submit before ' + (Number.isFinite(Date.parse(poll.deadline)) ? new Date(poll.deadline).toLocaleString() : poll.deadline) + '.')}>Draft reminder text</a>}
    </div>)}
    {!polls.length && <div className="card empty"><Clipboard /><h3>No votes yet</h3><p>Make a decision together.</p></div>}
    {canEdit && <button className="primary left" onClick={() => openGroupVote(open, trip, change, notify)}><Plus size={17} /> Open a group vote</button>}
  </div>
}
const rsvp = { confirmed: 'Going', in: 'Going', maybe: 'Tentative', invited: 'Invited', out: 'Not going' }
export function People({ trip, change, open, notify, share, isInitiator, setHost, isOrganizer, showTraveler }: TripProps) {
  return <div className="stack">
    <div className="button-row"><button className="primary" onClick={() => void share('join')}><Share size={18} /> Invite friends</button></div>
    <button className="btn-outline left" onClick={() => openTravel(open, trip, change, notify, isOrganizer)}>Add your travel details</button>
    <div className="card divided">{trip.people.map(person => <div className="person-row" key={person.id || person.name}>
      <Avatar person={person} /><div><button className="text-button" onClick={() => showTraveler(person)}>{person.name}</button>
        <small>{[person.city, ...(person.styles || []).slice(0, 2)].filter(Boolean).join(' · ')}</small></div><span className="muted">{rsvp[person.rsvp]}</span>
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
  return <div className="stack"><div className="card cover-card"><Cover photos={trip.cover.length ? trip.cover : [images.nyc, images.coffee, images.pizza]} /></div><div className="row-between"><p>{trip.icon && <><Emoji value={trip.icon} /> </>}{trip.destination || 'Destination TBD'} · {dates(trip)}</p><Badge status={statusOf(trip)} /></div></div>
}
