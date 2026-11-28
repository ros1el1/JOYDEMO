import { useState } from 'react'
import { ArrowUpRight, Camera, ImagePlus, Lightbulb, Link2, MapPin, Plus, Sparkles } from 'lucide-react'
import { dayBlocks, uid, type Activity, type Block, type Pin } from './data'
import { budgetSummary, highestEstimate, itineraryFromIdeas, money, placeIdea } from './planning'
import { editActivity, type PlannerProps } from './Planner'
import { dayName, External, googleSearch, readPhoto, safeUrl, Segmented } from './ui'
import { photoPath } from './paths'

const tabs = ['Inspo', 'Addies', 'Ideas', 'Links'] as const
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

function LinkForm({ save }: { save: (pin: Pin, item: Activity, placement: string) => void }) {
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
    save(pin, { id: uid(), title, url, address, price, day: -1, pinId: pin.id, block: details.block, provider: details.provider, kind: details.kind, linkKind: details.linkKind }, String(data.get('placement')))
  }}>
    <p className="muted">Joliday uses details in the URL to fill out an activity. Add a name or address if the link doesn’t include one.</p>
    <label>Paste a link<input type="url" value={input} required onChange={event => { setInput(event.target.value); setError('') }} placeholder="https://…" /></label>
    {details && <div className="sage-card compact"><strong>{details.title}</strong><small>{[details.provider, details.address, details.kind === 'Activity' ? '' : details.kind].filter(Boolean).join(' · ')}</small></div>}
    <label>Name (optional)<input name="title" maxLength={110} placeholder={details?.title || 'Name the place or activity'} /></label>
    <label>Address (optional)<input name="address" maxLength={200} placeholder={details?.address || 'Street address or meeting point'} /></label>
    <label>Estimated cost per person (optional)<input name="price" maxLength={35} placeholder="e.g. Free or 25–40" /></label>
    <label>Where should it go?<select name="placement" defaultValue="plan"><option value="plan">Find a spot in my itinerary</option><option value="idea">Save as an idea</option><option value="link">Save link only</option></select></label>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="primary">Import link</button>
  </form>
}

export function IdeasBoard({ trip, change, open, notify, go, budget, budgetBand }: PlannerProps) {
  const [tab, setTab] = useState<BoardTab>('Ideas')
  const ideas = trip.items.filter(item => item.day < 0)
  const addressPins = trip.pins.filter(pin => !!pin.address || pin.category === 'address')
  const inspiration = trip.pins.filter(pin => pin.photo || pin.category === 'inspo')
  const links = trip.pins.filter(pin => pin.url)
  const route = '/trip/' + trip.id
  const matchesPin = (item: Activity, pin: Pin) => item.pinId === pin.id || !!pin.url && item.url === pin.url

  function importLink() {
    open('Import a link', close => <LinkForm save={(pin, item, placement) => {
      const saved = trip.pins.find(entry => entry.url === pin.url)
      if (saved && (placement === 'link' || trip.items.some(existing => matchesPin(existing, saved)))) {
        close(); setTab('Links'); notify('This link is already saved.'); return
      }
      const slot = placement === 'plan' ? placeIdea(trip, item) : undefined
      change(current => {
        const existing = current.pins.find(entry => entry.url === pin.url)
        const linked = existing || pin
        const pins = existing ? current.pins : [...current.pins, pin]
        if (placement === 'link' || current.items.some(entry => matchesPin(entry, linked))) return { ...current, pins }
        const currentSlot = placement === 'plan' ? placeIdea(current, item) : undefined
        return { ...current, pins, items: [...current.items.filter(entry => entry.id !== currentSlot?.replaces),
          { ...item, pinId: linked.id, day: currentSlot?.day ?? -1, block: currentSlot?.block ?? item.block }] }
      })
      close()
      setTab(placement === 'link' || slot ? 'Links' : 'Ideas')
      const price = highestEstimate(item.price)
      const remaining = budgetSummary(trip, budget, budgetBand).remaining
      const freed = highestEstimate(trip.items.find(entry => entry.id === slot?.replaces)?.price) ?? 0
      if (slot) notify('Added to ' + dayName(trip, slot.day) + (price !== undefined && remaining !== undefined && price > remaining + freed ? '. Check your budget.' : '.'))
      else notify(placement === 'link' ? 'Link saved.' : 'Link saved as an idea.')
    }} />)
  }

  function addAddress() {
    open('Save an address', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const address = String(data.get('address') || '').trim()
      if (!address) return
      const title = String(data.get('title') || '').trim() || address
      const pin: Pin = { id: uid(), title, address, source: 'Address', category: 'address' }
      change(current => ({ ...current, pins: [...current.pins, pin] }))
      close(); notify('Address saved.')
    }}><label>Place name<input name="title" maxLength={110} /></label><label>Address<input name="address" maxLength={200} required /></label><button className="primary">Save address</button></form>)
  }

  function savePinAsIdea(pin: Pin) {
    const details = pin.url && safeUrl(pin.url) ? linkDetails(pin.url) : undefined
    const item: Activity = { id: uid(), pinId: pin.id, title: pin.title, address: pin.address, photo: pin.photo, url: pin.url,
      provider: details?.provider, kind: details?.kind, linkKind: details?.linkKind, notes: pin.note, day: -1, block: details?.block || 'Morning' }
    change(current => current.items.some(entry => matchesPin(entry, pin)) ? current : { ...current, items: [...current.items, item] })
    setTab('Ideas'); notify('Saved as an idea.')
  }

  function schedule(idea: Activity) {
    const recommended = placeIdea(trip, idea)
    open('Move to itinerary', close => <form className="form-stack" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const day = Number(data.get('day'))
      const block = String(data.get('block')) as Block
      if (!Number.isInteger(day) || day < 0 || day >= trip.length || !dayBlocks.includes(block)) return
      change(current => ({ ...current, items: current.items.map(item => item.id === idea.id && item.day < 0 ? { ...item, day, block, draft: false } : item) }))
      close(); notify('Moved to ' + dayName(trip, day) + '.')
      go(route + '/plan/day/' + day)
    }}><p><strong>{idea.title}</strong></p>
      <label>Day<select aria-label="Day" name="day" defaultValue={recommended?.day ?? 0}>{Array.from({ length: trip.length }, (_, day) => <option value={day} key={day}>{dayName(trip, day)}</option>)}</select></label>
      <label>Time of day<select aria-label="Time of day" name="block" defaultValue={recommended?.block ?? idea.block}>{dayBlocks.map(block => <option key={block}>{block}</option>)}</select></label>
      <button className="primary">Move to itinerary</button></form>)
  }

  function generateFromBoard() {
    const preview = itineraryFromIdeas(trip, budget, budgetBand)
    open('Update itinerary from Ideas', close => <div className="stack">
      <p>{preview.added ? `Add ${preview.added} ${preview.added === 1 ? 'idea' : 'ideas'} to your itinerary using open slots or draft suggestions.` : 'There are no ideas that fit the available slots and budget right now.'}</p>
      {preview.heldForBudget > 0 && <p className="notice">{preview.heldForBudget} {preview.heldForBudget === 1 ? 'idea exceeds' : 'ideas exceed'} the remaining budget and will stay on the board.</p>}
      <p className="muted">Your bookings and activities you’ve edited stay in place. Review any ideas with unknown prices before booking.</p>
      <button className="primary" disabled={!preview.added} onClick={() => {
        change(current => itineraryFromIdeas(current, budget, budgetBand).trip)
        close(); notify('Itinerary updated from Ideas.'); go(route + '/plan')
      }}>Update itinerary</button>
    </div>)
  }

  const pins = tab === 'Addies' ? addressPins : tab === 'Inspo' ? inspiration : links
  const remaining = budgetSummary(trip, budget, budgetBand).remaining
  return <div className="stack">
    <Segmented options={[...tabs]} value={tab} onChange={value => setTab(value as BoardTab)} />
    {remaining !== undefined && <p className={remaining < 0 ? 'notice' : 'muted'}>{remaining < 0 ? 'Estimated costs are ' + money(-remaining, trip.currency) + ' over budget.' : money(remaining, trip.currency) + ' left per person after known estimates.'}</p>}
    <div className="button-row">
      <button className="primary" onClick={importLink}><Link2 size={17} /> Import link</button>
      {tab === 'Ideas' && <button className="btn-outline" onClick={() => editActivity(open, trip, change, notify)}><Plus size={17} /> New idea</button>}
      {tab === 'Addies' && <button className="btn-outline" onClick={addAddress}><MapPin size={17} /> Save address</button>}
      {tab === 'Inspo' && <>
        <label className="btn-outline file-button"><Camera size={17} /> Upload photo<input type="file" accept="image/*" onChange={event => {
          const file = event.target.files?.[0]
          if (!file) return
          void readPhoto(file).then(photo => {
            const pin: Pin = { id: uid(), title: file.name.replace(/\.[^.]+$/, ''), photo, source: 'Photo', category: 'inspo' }
            change(current => ({ ...current, pins: [...current.pins, pin] })); notify('Photo saved.')
          }, error => notify(error.message))
        }} /></label>
        <button className="btn-outline" onClick={() => open('Save inspiration', close => <form className="form-stack" onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const title = String(data.get('title') || '').trim()
          if (!title) return
          const pin: Pin = { id: uid(), title, note: String(data.get('note') || '').trim(), source: 'Note', category: 'inspo' }
          change(current => ({ ...current, pins: [...current.pins, pin] })); close(); notify('Inspiration saved.')
        }}><label>Title<input name="title" maxLength={110} required /></label><label>Note<textarea name="note" maxLength={800} /></label><button className="primary">Save inspiration</button></form>)}><Plus size={17} /> Add note</button>
      </>}
    </div>
    {tab === 'Ideas' ? <>
      <p className="muted">Collect things you might do, then move them to a day when you’re ready.</p>
      {!ideas.length ? <div className="card empty"><Lightbulb /><h3>No unscheduled ideas yet</h3><p>Start with an activity or import a link.</p></div> : <button className="btn-outline left" onClick={generateFromBoard}><Sparkles size={17} /> Update itinerary from Ideas</button>}
      {ideas.map(idea => <article className="card compact stack" key={idea.id}>
        <div><strong>{idea.title}</strong><small>{[idea.address || idea.area, idea.price ? idea.price + ' per person' : 'Price unknown'].filter(Boolean).join(' · ')}</small></div>
        <div className="button-row"><button className="primary" onClick={() => schedule(idea)}>Move to itinerary</button><button className="btn-outline" onClick={() => editActivity(open, trip, change, notify, -1, idea.block, idea, budget, budgetBand)}>Edit idea</button>
        <button className="text-button" onClick={() => {
          change(current => ({ ...current, items: current.items.filter(item => item.id !== idea.id || item.day >= 0) }))
          notify('Idea removed.', () => change(current => current.items.some(item => item.id === idea.id) ? current : { ...current, items: [...current.items, idea] }))
        }}>Remove</button></div>
      </article>)}
    </> : <>
      <p className="muted">{tab === 'Addies' ? 'Keep street addresses and meeting points together.' : tab === 'Inspo' ? 'Save photos and notes that set the vibe.' : 'Find the original pages for activities, places, and bookings.'}</p>
      {!pins.length && <div className="card empty">{tab === 'Addies' ? <MapPin /> : tab === 'Inspo' ? <ImagePlus /> : <Link2 />}<h3>{tab === 'Addies' ? 'No saved addresses yet' : tab === 'Inspo' ? 'No inspiration saved yet' : 'No saved links yet'}</h3></div>}
      {pins.map(pin => {
        const linked = trip.items.find(item => matchesPin(item, pin))
        return <article className="card pin-card" key={pin.id}>{pin.photo && <img src={photoPath(pin.photo)} alt="" loading="lazy" />}<div className="compact stack">
          <div><strong>{pin.title}</strong><small>{[pin.source, pin.address].filter(Boolean).join(' · ')}</small>{pin.note && <p>{pin.note}</p>}</div>
          <div className="button-row">
            {pin.address && tab === 'Addies' ? <External href={googleSearch(pin.address)}><MapPin size={15} /> Maps</External> : pin.url && <External href={safeUrl(pin.url)}>Open link <ArrowUpRight size={15} /></External>}
            {linked ? <button className="btn-outline" onClick={() => linked.day < 0 ? setTab('Ideas') : go(route + '/plan/day/' + linked.day)}>{linked.day < 0 ? 'View idea' : 'View in itinerary'}</button>
              : <button className="btn-outline" onClick={() => savePinAsIdea(pin)}>Add to Ideas</button>}
          </div>
          {pin.photo && <button className="text-button left" onClick={() => {
            change(current => ({ ...current, cover: [pin.photo!, ...current.cover.filter(photo => photo !== pin.photo)].slice(0, 3) })); notify('Cover updated.')
          }}>Use as cover</button>}
          <button className="text-button left" onClick={() => { change(current => ({ ...current, pins: current.pins.filter(entry => entry.id !== pin.id) })); notify('Removed from board.') }}>Remove</button>
        </div></article>
      })}
    </>}
  </div>
}
