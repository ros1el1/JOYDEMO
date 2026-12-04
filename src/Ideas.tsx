import { useState } from 'react'
import { ArrowUpRight, Camera, ImagePlus, Lightbulb, Link2, MapPin, Plus, Shuffle, Sparkles } from 'lucide-react'
import { dayBlocks, uid, type Activity, type Block, type Pin, type Trip } from './data'
import { budgetSummary, highestEstimate, itineraryFromIdeas, money, placeIdea } from './planning'
import { editActivity, type PlannerProps } from './Planner'
import { dayName, External, googleSearch, readPhoto, safeUrl, Segmented } from './ui'
import { photoPath } from './paths'
import { aiIdeasEnabled, extractRecommendations, recommendationsFromText } from './ideaRecommendations'

const tabs = ['Activities', 'Food', 'Itinerary Inspo', 'Vibe'] as const
type BoardTab = typeof tabs[number]

function linkDetails(input: string) {
  const url = new URL(input)
  const host = url.hostname.replace(/^(www|m)\./, '')
  const decoded = (value: string) => {
    try { return decodeURIComponent(value.replaceAll('+', ' ')).trim() } catch { return value.trim() }
  }
  const match = url.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/)
  const maps = /^(?:maps\.)?google\.[a-z.]+$/.test(host) && (host.startsWith('maps.') || url.pathname.startsWith('/maps'))
  const mapValue = maps ? decoded(url.searchParams.get('query') || url.searchParams.get('q') || match?.[1] || '') : ''
  const address = maps ? [url.searchParams.get('destination'), mapValue].find(value => value && /^\d+\s+\S/.test(value)) || '' : ''
  const provider = /(^|\.)airbnb\./.test(host) ? 'Airbnb'
    : /(^|\.)booking\.com$/.test(host) ? 'Booking.com'
    : /(^|\.)viator\.com$/.test(host) ? 'Viator'
    : /(^|\.)getyourguide\./.test(host) ? 'GetYourGuide'
    : /(^|\.)opentable\./.test(host) ? 'OpenTable'
    : /(^|\.)resy\.com$/.test(host) ? 'Resy'
    : maps || /^(maps\.app\.goo\.gl|goo\.gl)$/.test(host) ? 'Google Maps'
    : /(^|\.)beliapp\.com$/.test(host) ? 'Beli'
    : /(^|\.)tiktok\.com$/.test(host) ? 'TikTok'
    : /(^|\.)instagram\.com$/.test(host) ? 'Instagram'
    : /(^|\.)pinterest\.com$|^pin\.it$/.test(host) ? 'Pinterest' : host
  const kind = ['Airbnb', 'Booking.com'].includes(provider) ? 'Stay' : ['Viator', 'GetYourGuide'].includes(provider) ? 'Tour'
    : ['OpenTable', 'Resy', 'Beli'].includes(provider) ? 'Food' : 'Activity'
  const block: Block = kind === 'Food' ? 'Evening' : kind === 'Stay' || kind === 'Tour' ? 'Afternoon' : 'Morning'
  const linkKind: Activity['linkKind'] = provider === 'Google Maps' ? 'map'
    : ['Airbnb', 'Booking.com', 'Viator', 'GetYourGuide', 'OpenTable', 'Resy'].includes(provider) ? 'booking' : 'reference'
  const path = url.pathname.split('/').filter(Boolean).map(decoded)
  const last = path.at(-1) || ''
  const namedPath = /[-_ ]/.test(last) || (linkKind === 'booking' && /^(?:venues|restaurant|restaurants|hotel|hotel-rooms|r)$/i.test(path.at(-2) || '') && /^[a-z]{3,}(?:\.html?)?$/i.test(last))
  const slug = ['TikTok', 'Instagram', 'Pinterest', 'Google Maps'].includes(provider) || !namedPath ? '' : last
  const slugName = slug.replace(/\.(html?|aspx)$/i, '').replace(/-[tdl]?\d[\w-]*$/i, '').replace(/[-_]+/g, ' ').trim()
  const title = mapValue || slugName.replace(/\b\w/g, letter => letter.toUpperCase()) || provider
  return { title: title.slice(0, 110), provider, kind, block, linkKind, address: address.slice(0, 200) }
}

const titleKey = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')
const matchesPin = (item: Activity, pin: Pin) => item.pinId === pin.id || !!pin.url && item.url === pin.url

function isPlaceTitle(title: string, provider: string) {
  const name = titleKey(title)
  return !!name && name !== titleKey(provider) && /\p{L}/u.test(name) &&
    !/^(@|https?:\/\/|www\.)|^[^ ]+\.(com|org|net|io|co)$/.test(name) &&
    !/\b(?:itinerar(?:y|ies)|travel guide|things to do|places to visit|travel tips)\b|^\d+\s*[- ]\s*days?\s+in\b/.test(name)
}

function linkedIdea(pin: Pin, id: string, details?: ReturnType<typeof linkDetails>): Activity {
  return { id, pinId: pin.id, title: pin.title, address: pin.address || details?.address, photo: pin.photo, url: pin.url,
    provider: details?.provider, kind: details?.kind, linkKind: details?.linkKind, notes: pin.note, day: -1, block: details?.block || 'Morning' }
}

function LinkForm({ canEdit, kind, save }: { canEdit: boolean; kind?: string; save: (pin: Pin, item: Activity, placement: string) => void }) {
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const url = safeUrl(input.trim())
  const details = url ? linkDetails(url) : undefined
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    if (!url || !details) { setError('Paste a complete web link starting with https://.'); return }
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') || '').trim() || details.title
    const address = String(data.get('address') || '').trim() || details.address
    const pin: Pin = { id: uid(), title, url, address, source: details.provider, category: 'link' }
    const placement = isPlaceTitle(title, details.provider) ? String(data.get('placement')) : 'link'
    save(pin, { ...linkedIdea(pin, uid(), details), kind: kind || details.kind }, placement)
  }}>
    <p className="muted">Import a travel guide, video, or place link. Review its recommendations in Itinerary Inspo, then shuffle them into your itinerary.</p>
    <label>Paste a link<input type="url" value={input} required onChange={event => { setInput(event.target.value); setError('') }} placeholder="https://…" /></label>
    {details && <div className="sage-card compact"><strong>{details.title}</strong><small>{[details.provider, details.address, details.kind === 'Activity' ? '' : details.kind].filter(Boolean).join(' · ')}</small></div>}
    <label>Name (optional)<input name="title" maxLength={110} placeholder={details?.title || 'Name the place or activity'} /></label>
    <label>Address (optional)<input name="address" maxLength={200} placeholder={details?.address || 'Street address or meeting point'} /></label>
    <label>Where should it go?<select name="placement" defaultValue="link">{canEdit && <option value="plan">Find a spot in my itinerary</option>}<option value="idea">Save as an idea</option><option value="link">Save link only</option></select></label>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary">Import link</button>
  </form>
}


function recommendations(pin: Pin) {
  const manual = pin.category === 'itinerary' && pin.note ? recommendationsFromText(pin.note) : []
  return [...(pin.extracted || []), ...manual]
}

function ExtractForm({ pin, extract }: { pin: Pin; extract: (notes: string, clip?: File) => Promise<boolean> }) {
  const [busy, setBusy] = useState(false)
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const file = data.get('clip')
    setBusy(true)
    void extract(String(data.get('source-text') || '').trim(), file instanceof File && file.size ? file : undefined).finally(() => setBusy(false))
  }}>
    <p className="muted">{pin.title}</p>
    <label>Caption or transcript<textarea name="source-text" rows={5} maxLength={12000} placeholder="Paste the source text or a list of places mentioned" /></label>
    {aiIdeasEnabled && <label>Video clip (optional)<input type="file" name="clip" accept="video/mp4,video/webm,video/quicktime" /><small>MP4, MOV, or WebM under 3 MB</small></label>}
    {!aiIdeasEnabled && <small>Paste one place or activity per line to extract stops from text in the demo.</small>}
    <button className="primary" disabled={busy}>{busy ? 'Reading source…' : 'Extract recommendations'}</button>
  </form>
}

function ideasFromLinks(trip: Trip, known: Activity[], idFor: (pin: Pin, title: string) => string) {
  const seen = new Set(known.map(item => titleKey(item.title)))
  const links = new Set(known.map(item => item.url).filter(Boolean))
  const linkedPins = new Set(known.map(item => item.pinId).filter(Boolean))
  const suggestions: Activity[] = []
  const needsDetails: Pin[] = []
  function add(item: Activity) {
    const name = titleKey(item.title)
    if (seen.has(name)) return
    seen.add(name)
    suggestions.push(item)
  }

  for (const pin of trip.pins) {
    const stops = recommendations(pin)
    if (stops.length) {
      const url = pin.url && safeUrl(pin.url)
      for (const stop of stops) {
        add({ id: idFor(pin, stop.title), title: stop.title, day: -1, block: stop.block || 'Afternoon',
          kind: stop.kind || 'Sightseeing', address: stop.address, notes: stop.context,
          pinId: pin.id, url: url || undefined, linkKind: url ? linkDetails(url).linkKind : undefined })
      }
      if (url) links.add(url)
      continue
    }

    const url = pin.url && safeUrl(pin.url)
    if (pin.extracted || !url || pin.category === 'inspo' || links.has(url) || linkedPins.has(pin.id)) continue
    const details = linkDetails(url)
    const title = isPlaceTitle(pin.title, details.provider) ? pin.title : isPlaceTitle(details.title, details.provider) ? details.title : ''
    if (!title) { needsDetails.push(pin); continue }
    links.add(url)
    add(linkedIdea({ ...pin, title, url }, idFor(pin, title), details))
  }
  return { suggestions, needsDetails }
}

export function IdeasBoard({ trip, change, open, notify, go, canEdit = true, budget, budgetBand, preferredDay }: PlannerProps & { preferredDay?: number }) {
  const [tab, setTab] = useState<BoardTab>('Activities')
  const [reading, setReading] = useState<string[]>([])
  const route = '/trip/' + trip.id
  const ideas = trip.items.filter(item => item.day < 0)
  const entries = ideas.filter(item => tab === 'Food' ? item.kind === 'Food' : item.kind !== 'Food')
  const inspiration = trip.pins.filter(pin => pin.photo || pin.category === 'inspo')
  const references = trip.pins.filter(pin => pin.category === 'itinerary' || !!pin.url)
  const addresses = trip.pins.filter(pin => pin.category === 'address')

  async function extractFrom(pin: Pin, notes?: string, clip?: File, automatic = false) {
    setReading(current => [...current, pin.id])
    try {
      const results = await extractRecommendations({ url: pin.url, notes, clip, destination: trip.destination })
      if (!results.length) {
        if (!automatic) notify('No recommendations found. Try pasting the caption or a list of places.')
        return false
      }
      change(current => ({ ...current, pins: current.pins.map(entry => entry.id === pin.id && entry.url === pin.url ? { ...entry, extracted: results } : entry) }))
      notify(results.length + (results.length === 1 ? ' recommendation is' : ' recommendations are') + ' ready to shuffle.')
      return true
    } catch (error) {
      if (!automatic) notify(error instanceof Error ? error.message : 'Couldn’t read the source.')
      return false
    } finally {
      setReading(current => current.filter(id => id !== pin.id))
    }
  }

  function autoExtract(pin: Pin) {
    if (!pin.url) return
    const details = linkDetails(pin.url)
    if (aiIdeasEnabled || details.provider === 'TikTok') {
      void extractFrom(pin, undefined, undefined, true)
      return
    }
    if (details.linkKind !== 'reference' && isPlaceTitle(pin.title, details.provider)) {
      change(current => ({ ...current, pins: current.pins.map(entry => entry.id === pin.id ? { ...entry,
        extracted: [{ title: pin.title, address: pin.address || details.address, kind: details.kind, block: details.block }],
      } : entry) }))
    }
  }

  function importLink() {
    open('Import a link', close => <LinkForm canEdit={canEdit} kind={tab === 'Food' ? 'Food' : undefined} save={(pin, item, placement) => {
      if (trip.pins.some(entry => entry.url === pin.url && (placement === 'link' || trip.items.some(existing => matchesPin(existing, entry))))) {
        close(); setTab('Itinerary Inspo'); notify('This link is already saved.'); return
      }
      const slot = canEdit && placement === 'plan' ? placeIdea(trip, item) : undefined
      change(current => {
        const existing = current.pins.find(entry => entry.url === pin.url)
        const linked = existing || pin
        const pins = existing ? current.pins : [...current.pins, pin]
        if (placement === 'link' || current.items.some(entry => matchesPin(entry, linked))) return { ...current, pins }
        const nextSlot = canEdit && placement === 'plan' ? placeIdea(current, item) : undefined
        return { ...current, pins, items: [...current.items.filter(entry => entry.id !== nextSlot?.replaces),
          { ...item, pinId: linked.id, day: nextSlot?.day ?? -1, block: nextSlot?.block ?? item.block }] }
      })
      if (!trip.pins.some(entry => entry.url === pin.url)) autoExtract(pin)
      close()
      setTab(placement === 'link' || slot ? 'Itinerary Inspo' : item.kind === 'Food' ? 'Food' : 'Activities')
      const price = highestEstimate(item.price)
      const remaining = budgetSummary(trip, budget, budgetBand).remaining
      const freed = highestEstimate(trip.items.find(entry => entry.id === slot?.replaces)?.price) ?? 0
      if (slot) notify('Added to ' + dayName(trip, slot.day) + (price !== undefined && remaining !== undefined && price > remaining + freed ? '. Check your budget.' : '.'))
      else notify(placement === 'link' ? 'Link saved.' : 'Idea saved.')
    }} />)
  }

  function addReference(pin?: Pin) {
    open(pin ? 'Edit itinerary inspiration' : 'Save itinerary inspiration', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const input = String(fields.get('url') || '').trim()
      const url = safeUrl(input)
      const note = String(fields.get('note') || '').trim()
      if (input && !url || !url && !note) return
      const title = String(fields.get('title') || '').trim() || (url ? linkDetails(url).title : 'Trip recommendations')
      const next: Pin = { ...pin, id: pin?.id || uid(), title, url, note, extracted: pin?.url === url ? pin?.extracted : undefined, source: url ? linkDetails(url).provider : 'Note', category: 'itinerary' }
      change(current => ({ ...current, pins: pin ? current.pins.map(entry => entry.id === pin.id ? next : entry) : [...current.pins, next] }))
      if (url && pin?.url !== url && !note) autoExtract(next)
      close(); notify('Itinerary inspiration saved.')
    }}><label>Title<input name="title" defaultValue={pin?.title} maxLength={110} /></label>
      <label>Link (optional)<input name="url" type="url" defaultValue={pin?.url} placeholder="TikTok, a travel site, or another source" /></label>
      <label>Recommendations<textarea name="note" defaultValue={pin?.note} maxLength={1500} placeholder={'One suggestion per line\nVisit the central market\nDinner at a rooftop restaurant'} /></label>
      <p className="muted">When the link doesn’t name a specific place, add one activity or place per line for the itinerary.</p>
      <button className="primary">Save inspiration</button>
    </form>)
  }

  function savePinAsIdea(pin: Pin) {
    const details = pin.url && safeUrl(pin.url) ? linkDetails(pin.url) : undefined
    if (details && !isPlaceTitle(pin.title, details.provider)) { addReference(pin); return }
    const item = linkedIdea(pin, uid(), details)
    change(current => current.items.some(entry => matchesPin(entry, pin)) ? current : { ...current, items: [...current.items, item] })
    setTab(item.kind === 'Food' ? 'Food' : 'Activities'); notify('Saved as an idea.')
  }

  function schedule(idea: Activity) {
    if (!canEdit) return
    const recommended = placeIdea(trip, idea)
    open('Move to itinerary', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const day = Number(data.get('day'))
      const block = String(data.get('block')) as Block
      if (!Number.isInteger(day) || day < 0 || day >= trip.length || !dayBlocks.includes(block)) return
      change(current => ({ ...current, items: current.items.map(item => item.id === idea.id && item.day < 0 ? { ...item, day, block, draft: false } : item) }))
      close(); notify('Moved to ' + dayName(trip, day) + '.'); go(route + '/plan/day/' + day)
    }}><p><strong>{idea.title}</strong></p>
      <label>Day<select aria-label="Day" name="day" defaultValue={preferredDay ?? recommended?.day ?? 0}>{Array.from({ length: trip.length }, (_, day) => <option value={day} key={day}>{dayName(trip, day)}</option>)}</select></label>
      <label>Time of day<select aria-label="Time of day" name="block" defaultValue={recommended?.block ?? idea.block}>{dayBlocks.map(block => <option key={block}>{block}</option>)}</select></label>
      <button className="primary">Move to itinerary</button></form>)
  }

  function shuffleIntoItinerary() {
    const ids = new Map<string, string>()
    const idFor = (pin: Pin, title: string) => {
      const key = pin.id + ':' + titleKey(title)
      const current = ids.get(key)
      if (current) return current
      const id = uid()
      ids.set(key, id)
      return id
    }
    function apply(current: Trip) {
      const existing = current.items.filter(item => {
        if (item.day >= 0) return true
        const url = item.url && safeUrl(item.url)
        return !url || isPlaceTitle(item.title, linkDetails(url).provider)
      })
      const { suggestions, needsDetails } = ideasFromLinks(current, existing, idFor)
      const planned = itineraryFromIdeas({ ...current, items: [...current.items, ...suggestions] },
        [...existing.filter(item => item.day < 0), ...suggestions], budget, budgetBand)
      return { ...planned, needsDetails, fromLinks: suggestions.length }
    }
    const preview = apply(trip)
    const scheduled = new Set(trip.items.filter(item => item.day >= 0).map(item => item.id))
    const additions = preview.trip.items.filter(item => item.day >= 0 && !scheduled.has(item.id))
      .sort((a, b) => a.day - b.day || dayBlocks.indexOf(a.block) - dayBlocks.indexOf(b.block))
    open('Shuffle into itinerary', close => <div className="stack">
      {preview.added > 0 ? <>
        <p>{preview.added === 1 ? 'One idea fits' : preview.added + ' ideas fit'} into open slots or unedited draft slots.</p>
        <ul className="card divided shuffle-preview">{additions.map(item => <li key={item.id}>
          <strong>{item.title}</strong><small>{dayName(trip, item.day)} · {item.block}</small>
        </li>)}</ul>
      </> : <p>There’s nothing to add to the itinerary right now.</p>}
      {preview.heldForBudget > 0 && <p className="notice">{preview.heldForBudget} {preview.heldForBudget === 1 ? 'idea exceeds' : 'ideas exceed'} the remaining budget and will stay in Ideas.</p>}
      {!!preview.needsDetails.length && <div className="stack">
        <p className="muted">These links need a place name or recommendations before they can be added.</p>
        {preview.needsDetails.map(pin => <button key={pin.id} className="btn-outline left" onClick={() => addReference(pin)}>Add recommendations · {pin.title}</button>)}
      </div>}
      {preview.added > 0 && <p className="muted">Your bookings and activities you’ve edited stay in place.</p>}
      {(preview.added > 0 || preview.fromLinks > 0) && <button className="primary" onClick={() => {
        change(current => apply(current).trip)
        close(); notify(preview.added ? 'Itinerary updated.' : 'Recommendations added to Ideas.')
        if (preview.added) go(route + '/plan/day/' + additions[0].day)
        else setTab('Activities')
      }}>{preview.added ? 'Update itinerary' : 'Save recommendations as ideas'}</button>}
    </div>)
  }

  const remaining = budgetSummary(trip, budget, budgetBand).remaining
  const pins = tab === 'Vibe' ? inspiration : tab === 'Itinerary Inspo' ? references : tab === 'Activities' ? addresses : []
  return <div className="stack">
    {canEdit && <button className="primary left" disabled={!ideas.length && !references.length} onClick={shuffleIntoItinerary}><Shuffle size={17} /> Shuffle into itinerary</button>}
    <div className="horizontal ideas-tabs"><Segmented options={[...tabs]} value={tab} onChange={value => setTab(value as BoardTab)} /></div>
    {remaining !== undefined && <p className={remaining < 0 ? 'notice' : 'muted'}>{remaining < 0 ? 'Estimated costs are ' + money(-remaining, trip.currency) + ' over budget.' : money(remaining, trip.currency) + ' left per person after known estimates.'}</p>}
    {(tab === 'Activities' || tab === 'Food') && <>
      <div className="button-row">
        <button className="primary" onClick={() => editActivity(open, trip, change, notify, -1, 'Morning', undefined, budget, budgetBand, { ideasOnly: true, defaultKind: tab === 'Food' ? 'Food' : 'Activity' })}><Plus size={17} /> {tab === 'Food' ? 'Add food idea' : 'Add activity idea'}</button>
        <button className="btn-outline" onClick={importLink}><Link2 size={17} /> Import link</button>
      </div>
      {tab === 'Food' && <div className="button-row"><External href={googleSearch('restaurants near ' + (trip.destination || 'me'))}>Nearby food on Google Maps</External><External href="https://beliapp.com/">Find food on Beli</External></div>}
      {!entries.length && !pins.length && <div className="card empty"><Lightbulb /><h3>{tab === 'Food' ? 'No food ideas yet' : 'No activity ideas yet'}</h3></div>}
      {entries.map(idea => <article className="card compact stack" key={idea.id}>
        <div><strong>{idea.title}</strong><small>{[idea.address || idea.area, idea.price].filter(Boolean).join(' · ')}</small></div>
        <div className="button-row">{canEdit && <button className="primary" onClick={() => schedule(idea)}>Move to itinerary</button>}
          <button className="btn-outline" onClick={() => editActivity(open, trip, change, notify, -1, idea.block, idea, budget, budgetBand, { ideasOnly: true })}>Edit idea</button>
          <button className="text-button" onClick={() => {
            change(current => ({ ...current, items: current.items.filter(item => item.id !== idea.id || item.day >= 0) }))
            notify('Idea removed.', () => change(current => current.items.some(item => item.id === idea.id) ? current : { ...current, items: [...current.items, idea] }))
          }}>Remove</button>
        </div>
      </article>)}
    </>}
    {tab === 'Itinerary Inspo' && <div className="stack">
      <p className="muted">Import links and review their recommendations before shuffling them into your itinerary.</p>
      <div className="button-row"><button className="primary" onClick={() => addReference()}><Plus size={17} /> Add inspiration</button>
        <button className="btn-outline" onClick={importLink}><Link2 size={17} /> Import link</button></div>
    </div>}
    {tab === 'Vibe' && <div className="stack">
      <p className="muted">Build a vision board with trip photos and notes.</p>
      <div className="button-row"><label className="btn-outline file-button"><Camera size={17} /> Upload photo<input type="file" accept="image/*" onChange={event => {
        const file = event.target.files?.[0]
        if (!file) return
        void readPhoto(file).then(photo => {
          const pin: Pin = { id: uid(), title: file.name.replace(/\.[^.]+$/, ''), photo, source: 'Photo', category: 'inspo' }
          change(current => ({ ...current, pins: [...current.pins, pin] })); notify('Photo saved.')
        }, error => notify(error.message))
      }} /></label>
      <button className="btn-outline" onClick={() => open('Add a vibe note', close => <form className="form-stack" onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const title = String(data.get('title') || '').trim()
        if (!title) return
        const pin: Pin = { id: uid(), title, note: String(data.get('note') || '').trim(), source: 'Note', category: 'inspo' }
        change(current => ({ ...current, pins: [...current.pins, pin] })); close(); notify('Note saved.')
      }}><label>Title<input name="title" maxLength={110} required /></label><label>Note<textarea name="note" maxLength={800} /></label><button className="primary">Save note</button></form>)}><Plus size={17} /> Add note</button></div>
      {!pins.length && <div className="card empty"><ImagePlus /><h3>No photos or notes yet</h3></div>}
    </div>}
    {pins.length > 0 && <div className={tab === 'Vibe' ? 'recap-grid pin-grid' : 'stack'}>{pins.map(pin => {
      const linked = trip.items.find(item => matchesPin(item, pin))
      return <article className="card pin-card" key={pin.id}>{tab === 'Vibe' && pin.photo && <img src={photoPath(pin.photo)} alt="" loading="lazy" />}<div className="compact stack">
        <div><strong>{pin.title}</strong><small>{[pin.source, pin.address].filter(Boolean).join(' · ')}</small>{pin.note && <p className="pin-note">{pin.note}</p>}</div>
        {tab === 'Itinerary Inspo' && !!pin.extracted?.length && <ul className="link-recommendations">
          {pin.extracted.map(stop => <li className="row-between" key={stop.title}>
            <span>{titleKey(stop.title) === titleKey(pin.title) ? <small>{stop.context || 'Ready to shuffle'}</small>
              : <><strong>{stop.title}</strong>{(stop.address || stop.context) && <small>{stop.address || stop.context}</small>}</>}</span>
            <button className="text-button" aria-label={'Remove recommendation ' + stop.title} onClick={() => change(current => ({
              ...current, pins: current.pins.map(entry => entry.id === pin.id ? { ...entry, extracted: entry.extracted?.filter(idea => idea.title !== stop.title) } : entry),
            }))}>Remove</button></li>)}
        </ul>}
        <div className="button-row">
          {pin.address && <External href={googleSearch(pin.address)}><MapPin size={15} /> Maps</External>}
          {pin.url && <External href={safeUrl(pin.url)}>Open link <ArrowUpRight size={15} /></External>}
          {tab === 'Itinerary Inspo' && <button className="text-button" onClick={() => addReference(pin)}>Edit recommendations</button>}
          {tab === 'Itinerary Inspo' && pin.url && <button className="btn-outline" disabled={reading.includes(pin.id)} onClick={() =>
            open('Extract recommendations', close => <ExtractForm pin={pin} extract={async (notes, clip) => {
              const done = await extractFrom(pin, notes, clip)
              if (done) close()
              return done
            }} />)}><Sparkles size={16} /> {reading.includes(pin.id) ? 'Reading source…' : 'Extract recommendations'}</button>}
          {tab !== 'Vibe' && !linked && !pin.extracted?.length && <button className="btn-outline" onClick={() => savePinAsIdea(pin)}>Save as an idea</button>}
          {tab !== 'Vibe' && linked && <button className="btn-outline" onClick={() => linked.day < 0 ? setTab(linked.kind === 'Food' ? 'Food' : 'Activities') : go(route + '/plan/day/' + linked.day)}>{linked.day < 0 ? 'View idea' : 'View in itinerary'}</button>}
        </div>
        <button className="text-button left" onClick={() => { change(current => ({ ...current, pins: current.pins.filter(entry => entry.id !== pin.id) })); notify('Removed from Ideas.') }}>Remove</button>
      </div></article>
    })}</div>}
  </div>
}
