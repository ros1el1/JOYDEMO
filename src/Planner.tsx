import { photoPath } from './paths'
import { useState, type FormEvent, type ReactNode } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, closestCenter } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, ArrowUpRight, Bookmark, CalendarPlus, Check, GripVertical, Lightbulb, List, Map, MapPin, Plus, Sparkles, ThumbsUp, X } from 'lucide-react'
import { dayBlocks, uid, type Activity, type Block, type Poll, type Trip } from './data'
import { guessNeighborhood } from './LocationField'
import { mapsLink, PlaceField } from './PlaceField'
import { openGroupVote } from './GroupVote'
import { aiIdeasEnabled, generateTripRecommendations } from './ideaRecommendations'
import { blockForTime, itineraryStops, placeHref, type ItineraryStop } from './itineraryStops'
import { TripShortcuts } from './TripShortcuts'
import { activityDuration, reservationLink } from './reservations'
import { budgetSummary, highestEstimate, starterItinerary } from './planning'
import { dayISO, dayName, External, calendarUrl, googleRoute, googleSearch, safeUrl, Segmented, timeLabel } from './ui'

export type ChangeTrip = (change: (trip: Trip) => Trip) => void
export type OpenSheet = (title: string, render: (close: () => void) => ReactNode) => void
export type Notify = (message: string, undo?: () => void) => void
export type PlannerProps = { trip: Trip; change: ChangeTrip; open: OpenSheet; notify: Notify; go: (path: string) => void; readOnly?: boolean; canEdit?: boolean; budget?: string; budgetBand?: number | null; shortcutOwner?: string; vote?: (poll: Poll, index: number) => void; ballot?: (poll: Poll, options: number[]) => void }

export function pollChoices(poll: Poll) {
  return poll.multiple ? poll.choices || [] : poll.choice === undefined ? [] : [poll.choice]
}

export function PollCard({ poll, vote, submit, suggest, pick, context }: { poll: Poll; context?: string; vote?: (index: number) => void; submit?: (options: number[]) => void; suggest?: () => void; pick?: (index: number) => void }) {
  const previous = pollChoices(poll)
  const [draft, setDraft] = useState<number[]>()
  const selection = draft || previous
  const changed = selection.length !== previous.length || selection.some(index => !previous.includes(index))
  const closed = poll.closed || (Number.isFinite(Date.parse(poll.deadline)) && Date.parse(poll.deadline) <= Date.now())
  const deadline = Number.isFinite(Date.parse(poll.deadline)) ? 'Closes ' + new Date(poll.deadline).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : poll.deadline
  return <section className="card poll"><div className="row-between"><div><h3>{poll.question}</h3>{context && <small>{context}</small>}</div><span className="badge badge-planning">{closed ? 'Closed' : deadline}</span></div>
    {poll.options.map((option, index) => {
      const selected = (submit && !closed ? selection : previous).includes(index)
      const count = option.votes + Number(previous.includes(index))
      return <div key={index} className="poll-option"><button className="poll-choice" onClick={() => {
        if (!submit) { vote?.(index); return }
        setDraft(poll.multiple ? selected ? selection.filter(choice => choice !== index) : [...selection, index] : [index])
      }} disabled={closed || !(vote || submit)} aria-pressed={selected}>
        <span className={'choice-circle ' + (selected ? 'chosen' : '')}>{selected && <Check size={15} />}</span>
        <span className="poll-name"><strong>{option.label}</strong>{option.detail && <small>{option.detail}</small>}</span>
        {(!poll.reveal || closed) && <span className="vote-count">{count} {count === 1 ? 'vote' : 'votes'}</span>}
      </button>{poll.winner === index ? <span className="chosen-label">Selected</span> : closed && pick && poll.winner == null ? <button className="text-button" onClick={() => pick(index)}>Pick</button> : null}</div>
    })}
    {!closed && submit && <div className="compact stack">
      <small>{previous.length ? 'Vote submitted. You can change it until the deadline.' : 'Select your options and submit. You can change your vote until the deadline.'}</small>
      <button className="primary left" disabled={!changed || !selection.length} onClick={() => submit(selection)}>{previous.length ? 'Update vote' : 'Submit vote'}</button>
    </div>}
    {!closed && suggest && <button className="text-button" onClick={suggest}><Plus size={18} /> Suggest another option</button>}
  </section>
}
export function patchPoll(change: ChangeTrip, id: string, edit: (poll: Poll) => Poll) {
  change(trip => ({ ...trip, polls: trip.polls.map(poll => poll.id === id ? edit(poll) : poll) }))
}
export function cast(change: ChangeTrip, id: string, index: number) {
  patchPoll(change, id, poll => poll.multiple ? {
    ...poll, choices: poll.choices?.includes(index) ? poll.choices.filter(choice => choice !== index) : [...poll.choices || [], index],
  } : { ...poll, choice: poll.choice === index ? undefined : index })
}
export function suggestOption(open: OpenSheet, change: ChangeTrip, poll: Poll, notify: Notify) {
  open('Suggest an option', close => <SingleInput label="Option" submitLabel="Add option" submit={label => {
    patchPoll(change, poll.id, current => ({ ...current, options: [...current.options, { label, votes: 0 }] }))
    notify('Option added.'); close()
  }} />)
}
export function SingleInput({ label, submitLabel, submit, initial = '' }: { label: string; submitLabel: string; submit: (value: string) => void; initial?: string }) {
  const [value, setValue] = useState(initial)
  return <form className="form-stack" onSubmit={event => { event.preventDefault(); if (value.trim()) submit(value.trim()) }}>
    <label>{label}<input value={value} onChange={event => setValue(event.target.value)} required maxLength={220} /></label><button className="primary" type="submit">{submitLabel}</button>
  </form>
}
export function ActivityForm({ trip, initial, day, block, save, ideasOnly, defaultKind }: { trip: Trip; initial?: Activity; day: number; block: Block; save: (item: Activity) => void; ideasOnly?: boolean; defaultKind?: string }) {
  const [error, setError] = useState('')
  const [title, setTitle] = useState(initial?.title || '')
  const [address, setAddress] = useState(initial?.address || initial?.mapsUrl || (initial?.linkKind === 'map' ? initial.url : '') || '')
  const [area, setArea] = useState(initial?.area || guessNeighborhood(initial?.address || ''))
  const [areaEdited, setAreaEdited] = useState(false)
  const [time, setTime] = useState(initial?.time || '')
  const [timeBlock, setTimeBlock] = useState(initial?.block || block)
  const [blockEdited, setBlockEdited] = useState(false)
  const food = initial?.kind === 'Food' || defaultKind === 'Food'
  const categories = ['Outdoors', 'Sightseeing', 'Culture', 'Tour', 'Shopping', 'Adventure', 'Transportation', 'Entertainment', 'Wellness', 'Sports', 'Nightlife', 'Museum', 'Other']
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const get = (name: string) => String(form.get(name) || '').trim()
    if (!title.trim()) { setError('Enter a name for this activity.'); return }
    const hours = Number(get('duration'))
    const booking = get('booking')
    const bookingUrl = safeUrl(booking)
    if (booking && !bookingUrl) { setError('Enter a complete booking link.'); return }
    const mapsUrl = mapsLink(address.trim()) || (initial?.address === address.trim() ? initial?.mapsUrl : undefined)
    save({ ...initial, draft: false, id: initial?.id || uid(), title: title.trim(), day: ideasOnly ? -1 : Number(get('day')), block: timeBlock,
      kind: food ? 'Food' : get('kind'), address: mapsLink(address.trim()) ? '' : address.trim(), mapsUrl, area: area.trim(), time,
      url: initial?.linkKind === 'map' ? undefined : initial?.url, bookingUrl: bookingUrl || '',
      duration: hours > 0 ? Math.max(1, Math.round(hours * 60)) : undefined,
      notes: get('notes') })
  }
  return <form className="form-stack" onSubmit={submit}>
    <label>Name<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={110} placeholder="Dinner, a walking tour, hotel check-in…" /></label>
    <div className="form-grid"><label>Time<input type="time" value={time} onChange={event => {
      const next = event.target.value
      setTime(next)
      if (next && !blockEdited) setTimeBlock(blockForTime(next))
    }} /></label>
    <label>Time of day<select name="block" value={timeBlock} required onChange={event => { setTimeBlock(event.target.value as Block); setBlockEdited(true) }}>
      {dayBlocks.map(value => <option key={value}>{value}</option>)}</select></label></div>
    {!ideasOnly && <label>Day<select name="day" required aria-label="Day" defaultValue={initial?.day ?? day}><option value="-1">Ideas</option>{Array.from({ length: trip.length }, (_, index) => <option key={index} value={index}>{dayName(trip, index)}</option>)}</select></label>}
    <PlaceField trip={trip} value={address} onChange={value => {
      setAddress(value)
      if (!areaEdited) setArea(guessNeighborhood(value))
    }} onSelect={place => {
      setAddress(place.address); setArea(place.neighborhood || ''); setAreaEdited(false)
      if (!title.trim()) setTitle(place.name)
    }} />
    <label>Neighborhood<input name="area" value={area} onChange={event => { setAreaEdited(true); setArea(event.target.value) }} maxLength={80} /></label>
    <label>Booking link<input type="url" name="booking" defaultValue={initial?.bookingUrl ?? (initial?.linkKind === 'booking' ? initial.url : '')} maxLength={1000} placeholder="https://…" /></label>
    <label>Things to know<textarea name="notes" defaultValue={initial?.notes} maxLength={1200} placeholder="What to wear, what to bring, hours, booking details…" /></label>
    <div className="form-grid"><label>Duration (hours)<input type="number" min="0.01" max="24" step="any" name="duration" defaultValue={initial?.duration ? Number((initial.duration / 60).toFixed(3)) : undefined} placeholder="e.g. 1.5" /></label>
      {!food && <label>Category<select name="kind" aria-label="Category" defaultValue={initial?.kind || ''}><option value="">Choose a category</option>{[...new Set([...categories, ...(initial?.kind ? [initial.kind] : [])])].map(cat => <option key={cat}>{cat}</option>)}</select></label>}</div>
    {food && <div className="stack"><div className="button-row"><External href={reservationLink('Resy', title, address || trip.destination, initial?.url)}>Find on Resy</External><External href={reservationLink('OpenTable', title, address || trip.destination, initial?.url)}>Find on OpenTable</External></div>
      <div className="button-row"><External href={googleSearch('restaurants near ' + (trip.destination || 'me'))}>Nearby food on Google Maps</External><External href="https://beliapp.com/">Find food on Beli</External></div></div>}
    {error && <p className="form-error" role="alert">{error}</p>}<button className="primary" type="submit">{initial ? 'Save changes' : food ? 'Add food idea' : 'Add activity'}</button>
  </form>
}

export function editActivity(open: OpenSheet, trip: Trip, change: ChangeTrip, notify: Notify, day = -1, block: Block = 'Morning', item?: Activity, budget?: string, budgetBand?: number | null, options?: { ideasOnly?: boolean; defaultKind?: string }) {
  open(item ? 'Edit activity' : options?.defaultKind === 'Food' ? 'Add a food idea' : options?.ideasOnly ? 'Propose an idea' : 'Add an activity', close => <ActivityForm trip={trip} day={day} block={block} initial={item} {...options} save={activity => {
    change(current => ({ ...current, items: item ? current.items.map(entry => entry.id === activity.id ? activity : entry) : [...current.items, activity] }))
    const price = highestEstimate(activity.price)
    const remaining = budgetSummary(trip, budget, budgetBand).remaining
    const previous = item && item.day >= 0 ? highestEstimate(item.price) ?? 0 : 0
    const over = activity.day >= 0 && price !== undefined && remaining !== undefined && price > remaining + previous
    const result = activity.day === -1 ? 'Saved to Ideas.' : item ? 'Activity updated.' : 'Added to your itinerary.'
    close(); notify(over ? result + ' Check your budget.' : result)
  }} />)
}
export function mapSheet(open: OpenSheet, trip: Trip, day?: number, includeIdeas = false) {
  open('Itinerary map', () => {
    const sorted = itineraryStops(trip).filter(item => (includeIdeas || item.day >= 0) && (day == null || day === item.day) && (!item.source || !!item.address))
      .sort((a, b) => (a.day < 0 ? Infinity : a.day) - (b.day < 0 ? Infinity : b.day) || dayBlocks.indexOf(a.block) - dayBlocks.indexOf(b.block) || (a.time || '').localeCompare(b.time || ''))
    const batchSize = 5
    const routes = Array.from({ length: Math.ceil((sorted.length - 1) / (batchSize - 1)) }, (_, index) => sorted.slice(index * (batchSize - 1), index * (batchSize - 1) + batchSize))
    return <div className="stack">
      <p className="muted">{day == null ? trip.destination || 'All itinerary stops' : dayName(trip, day)} · {sorted.length} {sorted.length === 1 ? 'stop' : 'stops'}</p>
      {sorted.map((item, index) => <a className="card list-link" key={item.id} href={placeHref(item, trip.destination)} target="_blank" rel="noopener noreferrer">
        <span className="icon-tile">{index + 1}</span><span><strong>{item.title}</strong><small>{item.day < 0 ? 'Idea · ' : ''}{item.address || item.area || trip.destination}</small></span><ArrowUpRight size={18} /></a>)}
      {sorted.length <= 1 && <External className="primary" href={sorted[0] ? placeHref(sorted[0], trip.destination) : googleSearch(trip.destination || trip.name)}><Map size={18} /> Open in Google Maps</External>}
      {routes.map((stops, index) => <External key={index} className="primary" href={googleRoute(stops.map(item => item.address || [item.title, trip.destination].join(', ')))}><Map size={18} /> {routes.length > 1 ? 'Open route ' + (index + 1) : 'Open route in Google Maps'}</External>)}
      {routes.length > 1 && <p className="muted">Stops are grouped into consecutive routes so they work on mobile.</p>}
    </div>
  })
}
function SortableItem({ item, children, onOpen, onLike, onRemove, readOnly }: { item: ItineraryStop; children?: ReactNode; onOpen: () => void; onLike: () => void; onRemove?: () => void; readOnly?: boolean }) {
  const sort = useSortable({ id: item.id, disabled: readOnly })
  return <article ref={sort.setNodeRef} style={{ transform: CSS.Transform.toString(sort.transform), transition: sort.transition }} className={`card itinerary-item ${sort.isDragging ? 'dragging' : ''}`}>
    <div className="item-main">
      {!readOnly && <button ref={sort.setActivatorNodeRef} type="button" aria-label={'Reorder ' + item.title} className="grip icon-button" {...sort.attributes} {...sort.listeners}><GripVertical size={20} /></button>}
      <button className="item-copy" onClick={onOpen}><strong>{item.title}</strong>{item.draft && <span className="draft-label">Draft</span>}<small>{[timeLabel(item.time), item.source ? item.area : item.area || item.address, item.source ? item.address || item.notes : item.price].filter(Boolean).join(' · ') || (item.day < 0 ? 'Unscheduled idea' : item.kind || 'Activity')}</small></button>
      {item.booked && <Check size={18} className="success-text" aria-label="Booked" />}
      {!readOnly && <button className={'like-button ' + (item.liked ? 'liked' : '')} aria-pressed={!!item.liked} onClick={onLike} aria-label={'Like ' + item.title}><ThumbsUp size={16} /> {item.votes || 0}</button>}
      {onRemove && <button className="icon-button compact-icon" aria-label={'Remove ' + item.title} onClick={onRemove}><X size={18} /></button>}
    </div>{children}
  </article>
}
function conflicts(items: Activity[]) {
  const ranges = items.filter(item => item.time).map(item => {
    const [h, m] = item.time!.split(':').map(Number)
    return [h * 60 + m, h * 60 + m + (item.duration || 60)]
  }).sort(([a], [b]) => a - b)
  return ranges.some(([start], index) => ranges.slice(0, index).some(([, end]) => end > start))
}
export function swapActivity(item: Activity, replacement: Activity, change: ChangeTrip, notify: Notify) {
  change(trip => ({ ...trip, items: trip.items.map(entry => entry.id === item.id ? {
    ...replacement, id: entry.id, time: entry.time, day: entry.day, block: entry.block,
    backups: [entry, ...(entry.backups || []).filter(backup => backup.id !== replacement.id)].map(({ backups: _nested, ...backup }: Activity) => backup).slice(0, 2),
  } : entry) }))
  notify('Plan updated.', () => change(trip => ({ ...trip, items: trip.items.map(entry => entry.id === item.id ? item : entry) })))
}
export function planB(open: OpenSheet, item: Activity, change: ChangeTrip, notify: Notify, destination: string) {
  open('Find an alternative', close => <PlanBForm item={item} destination={destination} swap={replacement => { swapActivity(item, replacement, change, notify); close() }} />)
}
function PlanBForm({ item, destination, swap }: { item: Activity; destination: string; swap: (replacement: Activity) => void }) {
  const reasons = ['Closed', 'Sold out', 'Rain', 'Too far', 'Not feeling it', 'Running late']
  const [reason, setReason] = useState('')
  const alternatives = (item.backups || []).filter(backup => reason !== 'Rain' || backup.kind !== 'Outdoors')
  return <div className="stack"><p>What changed at {item.title}?</p><div className="chips">{reasons.map(value => <button className="chip" key={value} aria-pressed={value === reason} onClick={() => setReason(value)}>{value}</button>)}</div>
    {alternatives.map(backup => <div key={backup.id} className="card compact row-between"><span><strong>{backup.title}</strong><small>{backup.area} · {backup.price}</small></span><button className="btn-outline" onClick={() => swap(backup)}>Swap it</button></div>)}
    {!alternatives.length && <p className="muted">There’s no saved backup for this{reason === 'Rain' ? ' that’s indoors' : ''}. Search nearby to find a replacement.</p>}
    <External href={googleSearch([reason === 'Rain' ? 'indoor' : '', item.kind || 'activities', 'near', item.address || item.area || destination].join(' '))}><MapPin size={18} /> Find more in Google Maps</External>
    <SingleInput label="Or enter a replacement" submitLabel="Swap it" submit={title => swap({ id: uid(), title, day: item.day, block: item.block, kind: item.kind })} />
  </div>
}
export function confirmRemove(open: OpenSheet, trip: Trip, change: ChangeTrip, notify: Notify, ids: string[], after?: () => void, clearDay = false) {
  const entries = trip.items.flatMap((item, index) => ids.includes(item.id) ? [{ item, index }] : [])
  if (!entries.length) return
  const single = !clearDay
  open(single ? 'Remove activity?' : 'Clear this day?', close => <div className="stack">
    <p>{single ? 'Remove ' + entries[0].item.title + ' from the trip?' : 'Remove ' + entries.length + ' activities? Saved travel and stay details will still appear.'}</p>
    <div className="button-row"><button className="btn-outline" onClick={close}>Cancel</button><button className="primary" onClick={() => {
      change(current => ({ ...current, items: current.items.filter(item => !ids.includes(item.id)) }))
      close(); after?.()
      notify(single ? 'Activity removed.' : 'Day cleared.', () => change(current => {
        const items = [...current.items]
        for (const { item, index } of entries) if (!items.some(entry => entry.id === item.id)) items.splice(index, 0, item)
        return { ...current, items }
      }))
    }}>{single ? 'Remove activity' : 'Clear day'}</button></div>
  </div>)
}

function DayTimeline({ items, activate }: { items: ItineraryStop[]; activate: (item: ItineraryStop) => void }) {
  const timed = items.filter(item => item.time).sort((a, b) => a.time!.localeCompare(b.time!))
  const untimed = items.filter(item => !item.time)
  return <div className="stack" aria-label="Day timeline">
    {timed.map(item => <div key={item.id} className="timeline-stop"><time>{timeLabel(item.time)}</time>
      <button className="card list-link" onClick={() => activate(item)}><span><strong>{item.title}</strong><small>{[activityDuration(item), item.area || item.address].filter(Boolean).join(' · ')}</small></span></button></div>)}
    {!!untimed.length && <><h3 className="eyebrow">Flexible times</h3>{untimed.map(item => <button key={item.id} className="card list-link" onClick={() => activate(item)}><span><strong>{item.title}</strong><small>{item.block}</small></span></button>)}</>}
  </div>
}

export function Itinerary({ trip, change, open, notify, go, readOnly, canEdit = true, budget, budgetBand, shortcutOwner, vote, ballot, initialDay }: PlannerProps & { initialDay?: number }) {
  const [day, setDay] = useState(initialDay ?? (trip.id === 'nyc' ? 1 : 0))
  const [view, setView] = useState('List')
  const [generating, setGenerating] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const stops = itineraryStops(trip)
  const items = stops.filter(item => item.day === day)
  const activate = (item: ItineraryStop) => go(item.source ? '/trip/' + trip.id + '/' + item.source : '/activity/' + trip.id + '/' + item.id)
  const hasItinerary = trip.items.some(item => item.day >= 0)
  const board = '/trip/' + trip.id + '/ideas'
  const editable = !readOnly && canEdit
  const openAdd = () => open(day < 0 ? 'Add to this trip' : 'Add to ' + dayName(trip, day), () => <div className="stack">
    <button className="primary" onClick={() => editActivity(open, trip, change, notify, editable ? day : -1, 'Morning', undefined, budget, budgetBand, { ideasOnly: !editable })}><Plus size={17} /> {editable ? 'Add activity' : 'Propose an activity'}</button>
    <button className="btn-outline" onClick={() => go('/trip/' + trip.id + '/recommended')}>Recommended</button>
    <button className="btn-outline" onClick={() => go(board + (day < 0 ? '' : '/day/' + day))}><Lightbulb size={17} /> View ideas</button>
    <button className="btn-outline" onClick={() => editActivity(open, trip, change, notify, editable ? day : -1, 'Midday', undefined, budget, budgetBand, { ideasOnly: !editable, defaultKind: 'Food' })}>Add food</button>
  </div>)
  const generate = async () => {
    if (!trip.destination) { notify('Choose a destination in Overview to generate an itinerary.'); return }
    setGenerating(true)
    try {
      const suggested = aiIdeasEnabled ? await generateTripRecommendations(trip.destination,
        ['Plan activities for ' + trip.length + ' days.', 'Travel preferences: ' + [trip.type, ...trip.tags].join(', '),
          budget ? 'Maximum budget per person: ' + trip.currency + ' ' + budget : ''].filter(Boolean).join('\n')) : []
      const perDay = Math.max(1, Math.ceil(suggested.length / trip.length))
      const draft: Activity[] = suggested.length ? suggested.map((stop, index) => ({
        id: uid(), title: stop.title, day: Math.floor(index / perDay), block: stop.block || 'Afternoon', kind: stop.kind,
        notes: stop.context, address: stop.address, price: stop.price, duration: stop.duration, draft: true,
      })) : starterItinerary(trip, budget)
      if (!draft.length) { notify('Add ideas or a reference itinerary to get started.'); return }
      change(current => current.items.some(item => item.day >= 0) ? current : { ...current, items: [...current.items, ...draft.filter(item => item.day < current.length)] })
      setDay(0); notify('Draft itinerary generated.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Couldn’t generate a draft itinerary.') }
    finally { setGenerating(false) }
  }
  const poll = day === 1 && trip.id === 'nyc' ? trip.polls.find(poll => poll.id === 'nyc-lunch') : undefined
  const ordered = day === -1 ? items : dayBlocks.flatMap(block => items.filter(item => item.block === block))
  const like = (id: string) => change(current => ({ ...current, items: current.items.map(item => item.id === id ? {
    ...item, votes: Math.max(0, (item.votes || 0) + (item.liked ? -1 : 1)), liked: !item.liked,
  } : item) }))
  return <div className="itinerary">
    {!readOnly && <TripShortcuts trip={trip} open={open} go={go} budget={budget} budgetBand={budgetBand} owner={shortcutOwner} />}
    <div className="day-controls"><div className="horizontal day-tabs">
      {Array.from({ length: trip.length }, (_, index) => <button key={index} className="btn-outline" aria-pressed={day === index} onClick={() => { if (day !== index) go('/trip/' + trip.id + '/plan/day/' + index) }}>{dayName(trip, index)}</button>)}
    </div></div>
    <div className="row-between"><Segmented label="Itinerary view" options={['List', 'Timeline']} value={view} onChange={setView} />
      {editable && day >= 0 && items.some(item => !item.source) && <button className="text-button" onClick={() => confirmRemove(open, trip, change, notify, items.filter(item => !item.source).map(item => item.id), undefined, true)}>Clear day</button>}</div>
    {conflicts(items) && <p className="notice">Some activities overlap. Check their start times.</p>}
    {!items.length && !poll && <div className="card empty"><List /><h3>{day === -1 ? 'No ideas saved yet' : 'Nothing planned yet'}</h3><p>{day === -1 ? 'Save places here before picking a day.' : 'Start with a place, meal, or activity.'}</p>
      {!readOnly && <div className="button-row">
        {editable && !hasItinerary && <button className="primary" onClick={() => void generate()} disabled={generating}><Sparkles size={17} /> {generating ? 'Generating itinerary…' : 'Generate draft itinerary'}</button>}
        <button className="btn-outline" onClick={openAdd}><Plus size={18} /> {editable ? 'Add activity' : 'Propose activity'}</button>
      </div>}</div>}
    {view === 'Timeline' && !!items.length && <DayTimeline items={items} activate={activate} />}
    {(view === 'List' || !!poll) && <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
      if (!editable || !over || active.id === over.id) return
      const moved = ordered.find(item => item.id === active.id); const target = ordered.find(item => item.id === over.id)
      if (!moved || !target || moved.source || target.source) return
      change(current => ({ ...current, items: arrayMove(current.items.map(item => item.id === moved.id ? { ...item, block: target.block, draft: false } : item),
        current.items.findIndex(item => item.id === moved.id), current.items.findIndex(item => item.id === target.id)) }))
      notify('Activity moved.')
    }}>
    <SortableContext items={ordered.filter(item => !item.source).map(item => item.id)} strategy={verticalListSortingStrategy}>
      {(day === -1 ? [undefined] : dayBlocks).map(block => {
        const group = view === 'Timeline' ? [] : block ? items.filter(item => item.block === block) : items
        const automatic = group.filter(item => item.source)
        const arranged = [...group.filter(item => !item.source)]
        for (const item of automatic) {
          const before = item.time ? arranged.findIndex(entry => !!entry.time && entry.time > item.time!) : -1
          arranged.splice(before < 0 ? arranged.length : before, 0, item)
        }
        const showPoll = block === 'Midday' && poll
        if (!group.length && !showPoll) return null
        return <section className="day-block" key={block || 'ideas'}><div className="row-between"><h3 className="eyebrow">{block || 'Ideas tray'}</h3></div>
          {showPoll && <PollCard poll={poll} vote={!readOnly ? index => vote ? vote(poll, index) : cast(change, poll.id, index) : undefined} submit={!readOnly && ballot ? options => ballot(poll, options) : !readOnly && !vote ? options => patchPoll(change, poll.id, current => ({ ...current, choice: options[0] })) : undefined} suggest={!readOnly ? () => suggestOption(open, change, poll, notify) : undefined} />}
          {arranged.map(item => <SortableItem item={item} key={item.id} readOnly={!editable || !!item.source} onOpen={() => activate(item)} onRemove={editable && !item.source ? () => confirmRemove(open, trip, change, notify, [item.id]) : undefined} onLike={() => like(item.id)}>
            {!!item.backups?.length && editable && <div className="backups"><button className="text-button left" onClick={() => planB(open, item, change, notify, trip.destination)}>Swap or see alternatives</button></div>}
          </SortableItem>)}
        </section>
      })}
    </SortableContext></DndContext>}
    {day === 0 && stops.some(item => item.source && item.day === -2) && <div className="stack"><h3 className="eyebrow">Outside itinerary dates</h3>
      {stops.filter(item => item.source && item.day === -2).map(item => <button key={item.id} className="card list-link" onClick={() => go('/trip/' + trip.id + '/' + item.source)}><span><strong>{item.title}</strong><small>{[item.date, item.area].filter(Boolean).join(' · ')}</small></span></button>)}</div>}
    <div className="button-row itinerary-actions">
      {items.length > 0 && day >= 0 && <button className="btn-outline" onClick={() => mapSheet(open, trip, day)}><Map size={18} /> Map this day</button>}
      {!readOnly && <button className="primary" onClick={openAdd}><Plus size={18} /> {editable ? 'Add' : 'Propose'}</button>}
    </div>
  </div>
}

export function ActivityScreen({ trip, item, change, open, notify, readOnly, canEdit = true, budget, budgetBand }: Omit<PlannerProps, 'go'> & { item: Activity }) {
  const update = (edit: (item: Activity) => Activity) => change(current => ({ ...current, items: current.items.map(entry => entry.id === item.id ? edit(entry) : entry) }))
  const move = (by: number) => {
    change(current => {
      const index = current.items.findIndex(entry => entry.id === item.id)
      const group = current.items.filter(entry => entry.day === item.day && (item.day === -1 || entry.block === item.block))
      const next = group[group.findIndex(entry => entry.id === item.id) + by]
      return next ? { ...current, items: arrayMove(current.items, index, current.items.indexOf(next)) } : current
    })
  }
  const overlap = trip.items.filter(entry => entry.day === item.day && (item.day === -1 || entry.block === item.block))
  const position = overlap.findIndex(entry => entry.id === item.id)
  return <div className="stack activity-details">
    {item.photo && <img className="activity-photo" src={photoPath(item.photo)} alt={item.title} />}
    <div className="card compact stack">
      <div className="row-between"><div className="chips"><span className="chip static">{item.kind || 'Activity'}</span>{item.booked && <span className="badge badge-confirmed"><Check size={15} /> Booked</span>}</div>
        {!readOnly && <button className="text-button" onClick={() => editActivity(open, trip, change, notify, item.day, item.block, item, budget, budgetBand, { ideasOnly: item.day < 0 })}>Edit activity</button>}</div>
      <p>{[item.day >= 0 ? dayName(trip, item.day) : 'Ideas tray', item.block, timeLabel(item.time), activityDuration(item), item.price].filter(Boolean).join(' · ')}</p>
      {(item.address || item.mapsUrl) && <External href={placeHref(item, trip.destination)}><MapPin size={18} /> {item.address || 'Open in Google Maps'}</External>}
      {item.notes && <div><h3>Things to know</h3><p>{item.notes}</p></div>}
      {item.confirmation && !readOnly && <p className="muted">{item.confirmation}</p>}
    </div>
    <div className="button-row">
      <External className="primary" href={safeUrl(item.bookingUrl)}><ArrowUpRight size={17} /> Open booking</External>
      {item.reservation && <External className="primary" href={reservationLink(item.reservation, item.title, item.address || trip.destination, item.bookingUrl || item.url)}>Book on {item.reservation}</External>}
      <External className="primary" href={item.reservation || item.bookingUrl === item.url || (item.linkKind === 'booking' && item.bookingUrl !== undefined) ? undefined : safeUrl(item.url)}>
        <ArrowUpRight size={17} /> {item.linkKind === 'map' ? 'Open in Google Maps' : item.linkKind === 'reference' ? 'Open source link' : (item.kind === 'Food' ? 'Reserve' : 'Book') + (item.provider ? ' on ' + item.provider : '')}</External>
      <External href={calendarUrl(trip, item)}><CalendarPlus size={18} /> Google Calendar</External>
      {item.kind === 'Food' && <External href="https://beliapp.com/">Open Beli</External>}
    </div>
    {!readOnly && <>
      <div className="button-row">
        {item.day < 0 && canEdit && <button className="primary" onClick={() => editActivity(open, trip, change, notify, 0, item.block, { ...item, day: 0 }, budget, budgetBand)}>Add to itinerary</button>}
        {canEdit && <button className="btn-outline" onClick={() => openGroupVote(open, trip, change, notify)}>Open a group vote</button>}
      </div>
      <div className="card compact stack"><h3>Comments</h3>{item.comments?.map((comment, index) => <p key={index}>{comment}</p>)}
        <SingleInput label="Add a comment" submitLabel="Post comment" submit={comment => { update(entry => ({ ...entry, comments: [...entry.comments || [], comment] })); notify('Comment added.') }} />
      </div>
      <div className="button-row"><button className="btn-outline" disabled={position < 1} onClick={() => move(-1)}><ArrowUp size={16} /> Move up</button><button className="btn-outline" disabled={position >= overlap.length - 1} onClick={() => move(1)}><ArrowDown size={16} /> Move down</button></div>
    </>}
    {!readOnly && canEdit && item.day >= 0 && <button className="text-button alternate-action left" onClick={() => planB(open, item, change, notify, trip.destination)}>Find or add an alternative</button>}
  </div>
}
