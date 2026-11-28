import { useState } from 'react'
import { ArrowUpRight, Camera, ImagePlus, Lightbulb, Link2, MapPin, Plus, Sparkles } from 'lucide-react'
import { dayBlocks, uid, type Activity, type Block, type Pin } from './data'
import { budgetSummary, highestEstimate, itineraryFromIdeas, money, placeIdea } from './planning'
import { editActivity, type PlannerProps } from './Planner'
import { dayName, External, googleSearch, readPhoto, safeUrl, Segmented } from './ui'
import { photoPath } from './paths'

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
  const slug = ['TikTok', 'Instagram', 'Pinterest', 'Google Maps'].includes(provider) ? ''
    : url.pathname.split('/').filter(Boolean).reverse().map(decoded).find(part => /[a-z]{3,}/i.test(part) && /[-_ ]/.test(part)) || ''
  const slugName = slug.replace(/\.(html?|aspx)$/i, '').replace(/-[tdl]?\d[\w-]*$/i, '').replace(/[-_]+/g, ' ').trim()
  const title = mapValue || slugName.replace(/\b\w/g, letter => letter.toUpperCase()) || provider
  const linkKind: Activity['linkKind'] = provider === 'Google Maps' ? 'map'
    : ['Airbnb', 'Booking.com', 'Viator', 'GetYourGuide', 'OpenTable', 'Resy'].includes(provider) ? 'booking' : 'reference'
  return { title: title.slice(0, 110), provider, kind, block, linkKind, address: address.slice(0, 200) }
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
    const price = String(data.get('price') || '').trim()
    const pin: Pin = { id: uid(), title, url, address, source: details.provider, category: 'link' }
    save(pin, { id: uid(), title, url, address, price, day: -1, pinId: pin.id, block: details.block, provider: details.provider, kind: kind || details.kind, linkKind: details.linkKind }, String(data.get('placement')))
  }}>
    <p className="muted">Joliday uses details in the URL to fill out an activity. Add a name or address if the link doesn’t include one.</p>
    <label>Paste a link<input type="url" value={input} required onChange={event => { setInput(event.target.value); setError('') }} placeholder="https://…" /></label>
    {details && <div className="sage-card compact"><strong>{details.title}</strong><small>{[details.provider, details.address, details.kind === 'Activity' ? '' : details.kind].filter(Boolean).join(' · ')}</small></div>}
    <label>Name (optional)<input name="title" maxLength={110} placeholder={details?.title || 'Name the place or activity'} /></label>
    <label>Address (optional)<input name="address" maxLength={200} placeholder={details?.address || 'Street address or meeting point'} /></label>
    <label>Estimated cost per person (optional)<input name="price" maxLength={35} placeholder="e.g. Free or 25–40" /></label>
    <label>Where should it go?<select name="placement" defaultValue={canEdit ? "plan" : "idea"}>{canEdit && <option value="plan">Find a spot in my itinerary</option>}<option value="idea">Save as an idea</option><option value="link">Save link only</option></select></label>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary">Import link</button>
  </form>
}


function recommendationItems(trip: PlannerProps['trip']): Activity[] {
  const seen = new Set(trip.items.map(item => item.title.trim().toLowerCase()))
  const suggestions: Activity[] = []
  for (const pin of trip.pins.filter(entry => entry.category === 'itinerary' && entry.note)) {
    for (const line of pin.note!.split(/\n|;/).slice(0, 12)) {
      const title = line.replace(/^\s*(?:[-•*]|\d+[.)])?\s*/, '').replace(/^day\s+\d+\s*[:–—-]\s*/i, '').trim().slice(0, 110)
      if (!title || seen.has(title.toLowerCase())) continue
      seen.add(title.toLowerCase())
      const food = /\b(coffee|breakfast|brunch|lunch|dinner|restaurant|café|food|pizza|bakery)\b/i.test(title)
      suggestions.push({ id: uid(), title, day: -1, block: food ? 'Midday' : 'Afternoon', kind: food ? 'Food' : 'Activity', pinId: pin.id,
        url: pin.url, linkKind: pin.url ? 'reference' : undefined })
    }
  }
  return suggestions
}

export function IdeasBoard({ trip, change, open, notify, go, canEdit = true, budget, budgetBand, preferredDay }: PlannerProps & { preferredDay?: number }) {
  const [tab, setTab] = useState<BoardTab>('Activities')
  const route = '/trip/' + trip.id
  const ideas = trip.items.filter(item => item.day < 0)
  const entries = ideas.filter(item => tab === 'Food' ? item.kind === 'Food' : item.kind !== 'Food')
  const inspiration = trip.pins.filter(pin => pin.photo || pin.category === 'inspo')
  const references = trip.pins.filter(pin => pin.category === 'itinerary' || !!pin.url)
  const addresses = trip.pins.filter(pin => pin.category === 'address')
  const matchesPin = (item: Activity, pin: Pin) => item.pinId === pin.id || !!pin.url && item.url === pin.url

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
      const next: Pin = { id: pin?.id || uid(), title, url, note, source: url ? linkDetails(url).provider : 'Note', category: 'itinerary' }
      change(current => ({ ...current, pins: pin ? current.pins.map(entry => entry.id === pin.id ? next : entry) : [...current.pins, next] }))
      close(); notify('Itinerary inspiration saved.')
    }}><label>Title<input name="title" defaultValue={pin?.title} maxLength={110} /></label>
      <label>Link (optional)<input name="url" type="url" defaultValue={pin?.url} placeholder="TikTok, a travel site, or another source" /></label>
      <label>Recommendations<textarea name="note" defaultValue={pin?.note} maxLength={1500} placeholder={'One suggestion per line\nVisit the central market\nDinner at a rooftop restaurant'} /></label>
      <p className="muted">Joliday uses the recommendations you enter when drafting an itinerary.</p>
      <button className="primary">Save inspiration</button>
    </form>)
  }

  function savePinAsIdea(pin: Pin) {
    const details = pin.url && safeUrl(pin.url) ? linkDetails(pin.url) : undefined
    const item: Activity = { id: uid(), pinId: pin.id, title: pin.title, address: pin.address, photo: pin.photo, url: pin.url,
      provider: details?.provider, kind: details?.kind, linkKind: details?.linkKind, notes: pin.note, day: -1, block: details?.block || 'Morning' }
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

  function generateFromBoard() {
    const recommendations = recommendationItems(trip)
    const apply = (current: typeof trip) => {
      const titles = new Set(current.items.map(item => item.title.toLowerCase()))
      return itineraryFromIdeas({ ...current, items: [...current.items, ...recommendations.filter(item => !titles.has(item.title.toLowerCase()))] }, budget, budgetBand)
    }
    const preview = apply(trip)
    open('Generate from Ideas', close => <div className="stack">
      <p>{preview.added ? `Add ${preview.added} ${preview.added === 1 ? 'idea' : 'ideas'} using open slots or draft suggestions.` : 'There are no ideas that fit the available slots and budget right now.'}</p>
      {preview.heldForBudget > 0 && <p className="notice">{preview.heldForBudget} {preview.heldForBudget === 1 ? 'idea exceeds' : 'ideas exceed'} the remaining budget and will stay in Ideas.</p>}
      <p className="muted">Your bookings and activities you’ve edited stay in place. Review suggestions and prices before booking.</p>
      <button className="primary" disabled={!preview.added && !recommendations.length} onClick={() => {
        change(current => apply(current).trip)
        close(); notify(preview.added ? 'Itinerary updated.' : 'Recommendations added to Ideas.')
        if (preview.added) go(route + '/plan')
        else setTab('Activities')
      }}>{preview.added ? 'Update itinerary' : 'Save recommendations as ideas'}</button>
    </div>)
  }

  const remaining = budgetSummary(trip, budget, budgetBand).remaining
  const pins = tab === 'Vibe' ? inspiration : tab === 'Itinerary Inspo' ? references : tab === 'Activities' ? addresses : []
  return <div className="stack">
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
      <p className="muted">Save links and recommendations from friends or travel sites.</p>
      <div className="button-row"><button className="primary" onClick={() => addReference()}><Plus size={17} /> Add inspiration</button>
      {canEdit && <button className="btn-outline" disabled={!ideas.length && !references.some(pin => pin.note)} onClick={generateFromBoard}><Sparkles size={17} /> Generate from Ideas</button>}</div>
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
        <div className="button-row">
          {pin.address && <External href={googleSearch(pin.address)}><MapPin size={15} /> Maps</External>}
          {pin.url && <External href={safeUrl(pin.url)}>Open link <ArrowUpRight size={15} /></External>}
          {tab === 'Itinerary Inspo' && <button className="text-button" onClick={() => addReference(pin)}>Edit recommendations</button>}
          {tab !== 'Vibe' && !linked && <button className="btn-outline" onClick={() => savePinAsIdea(pin)}>Save as an idea</button>}
          {tab !== 'Vibe' && linked && <button className="btn-outline" onClick={() => linked.day < 0 ? setTab(linked.kind === 'Food' ? 'Food' : 'Activities') : go(route + '/plan/day/' + linked.day)}>{linked.day < 0 ? 'View idea' : 'View in itinerary'}</button>}
        </div>
        <button className="text-button left" onClick={() => { change(current => ({ ...current, pins: current.pins.filter(entry => entry.id !== pin.id) })); notify('Removed from Ideas.') }}>Remove</button>
      </div></article>
    })}</div>}
  </div>
}
