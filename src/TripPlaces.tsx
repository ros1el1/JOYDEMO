import { ArrowUpRight, MapPin } from 'lucide-react'
import type { Trip } from './data'
import { dayBlocks } from './data'
import { dayName, Header } from './ui'
import { Emoji } from './Emoji'
import { itineraryStops, placeHref } from './itineraryStops'

export function TripPlaces({ trip, back }: { trip: Trip; back: () => void }) {
  const planned = itineraryStops(trip).filter(item => (item.day >= 0 || item.source) &&
    (item.address || item.mapsUrl || item.linkKind === 'map' || (!item.source && !item.draft && !['Travel', 'Stay'].includes(item.kind || ''))))
  planned.sort((a, b) => (a.day < 0 ? trip.length : a.day) - (b.day < 0 ? trip.length : b.day) || dayBlocks.indexOf(a.block) - dayBlocks.indexOf(b.block))
  const keys = new Set<string>()
  const places = planned.filter(item => {
    const key = (item.address || item.mapsUrl || (item.linkKind === 'map' ? item.url : '') || item.title).toLowerCase().replace(/[\s,]+/g, ' ').trim()
    if (keys.has(key)) return false
    keys.add(key)
    return true
  })
  return <div className="screen"><Header title={trip.name} subtitle={'Google Maps · ' + places.length + (places.length === 1 ? ' place' : ' places')} back={back}
    action={trip.icon && <span className="trip-header-emoji"><Emoji value={trip.icon} /></span>} />
    {!places.length && <div className="card empty"><MapPin /><p>Places appear here as you add stops to the itinerary.</p></div>}
    {places.map(item => <a key={item.id} className="card list-link" href={placeHref(item, trip.destination)} target="_blank" rel="noopener noreferrer">
      <span className="icon-tile"><MapPin size={17} /></span><span><strong>{item.source === 'stay' ? item.area : item.title}</strong>
      <small>{[item.day >= 0 ? dayName(trip, item.day) : item.date, item.address || trip.destination].filter(Boolean).join(' · ')}</small></span><ArrowUpRight size={17} />
    </a>)}
  </div>
}
