import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { templates, uid, type Activity } from './data'
import { openGroupVote } from './GroupVote'
import { aiIdeasEnabled, generateTripRecommendations } from './ideaRecommendations'
import { dayName, External, safeUrl } from './ui'
import { normalizeLocation } from './locations'
import type { PlannerProps } from './Planner'

export function Recommended({ trip, open, change, notify, canEdit = true, budget }: PlannerProps) {
  const [remote, setRemote] = useState<Activity[]>()
  const [loading, setLoading] = useState(false)
  const [day, setDay] = useState(0)
  const scheduled = trip.items.filter(item => item.day >= 0)
  const key = (value: string) => normalizeLocation(value.split(',')[0])
  const local = templates.filter(template => trip.destination && key(trip.destination).includes(key(template.destination)))
    .flatMap(template => template.items.filter(item => !['Stay', 'Travel', 'Transportation'].includes(item.kind || '')))
  const suggestions = (remote || local).filter(item => !scheduled.some(entry => !entry.draft && key(entry.title) === key(item.title)))

  return <div className="stack">
    <div className="card compact stack"><h3>For your trip</h3><p>{[trip.destination, ...trip.tags, trip.type].filter(Boolean).join(' · ')}</p>
      <label>Add to day<select value={day} onChange={event => setDay(Number(event.target.value))}>{Array.from({ length: trip.length }, (_, index) => <option value={index} key={index}>{dayName(trip, index)}</option>)}</select></label>
      {aiIdeasEnabled && <button className="primary left" disabled={loading || !trip.destination} onClick={() => {
        setLoading(true)
        void generateTripRecommendations(trip.destination, ['Trip style: ' + [...trip.tags, trip.type].join(', '), 'Per person planning budget: ' + (budget || 'unspecified'),
          'Day: ' + dayName(trip, day), 'Already scheduled: ' + scheduled.filter(item => !item.draft).map(item => item.title).slice(0, 60).join('; ')].join('\n'))
          .then(results => setRemote(results.map(stop => ({ id: uid(), title: stop.title, day: -1, block: stop.block || 'Afternoon', kind: stop.kind,
            address: stop.address, notes: stop.context, price: stop.price, duration: stop.duration })))).catch(error => notify(error.message)).finally(() => setLoading(false))
      }}><Sparkles size={17} /> {loading ? 'Finding ideas…' : 'Generate recommendations'}</button>}</div>
    {!suggestions.length && <p className="card empty">No new suggestions for this destination yet. You can add a reference itinerary in Ideas.</p>}
    {suggestions.slice(0, 12).map(item => {
      const slot = scheduled.some(entry => entry.day === day && entry.block === item.block)
      const reason = [item.kind, !slot ? item.block + ' is open on ' + dayName(trip, day) : '', item.price && item.price + ' per person (if listed)'].filter(Boolean).join(' · ')
      return <article className="card compact stack" key={item.id}><div><h3>{item.title}</h3><small>{reason}</small></div>
        {item.notes && <p>{item.notes}</p>}
        {item.url && <External href={safeUrl(item.url)}>{item.provider ? 'See options on ' + item.provider : 'Open provider'}</External>}
        {canEdit && <div className="button-row"><button className="primary" onClick={() => {
          const id = uid()
          change(current => current.items.some(entry => entry.day >= 0 && !entry.draft && key(entry.title) === key(item.title)) ? current : { ...current,
            items: [...current.items.filter(entry => !(entry.draft && !entry.booked && entry.day === day && key(entry.title) === key(item.title))),
              { ...item, id, day, draft: false }] })
          notify('Added to ' + dayName(trip, day) + '.')
        }}>Add to itinerary</button><button className="btn-outline" onClick={() => openGroupVote(open, trip, change, notify)}>Open a group vote</button></div>}
      </article>
    })}
  </div>
}
