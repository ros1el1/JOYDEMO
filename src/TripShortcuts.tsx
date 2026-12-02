import { useState } from 'react'
import { Backpack, Camera, Lightbulb, Music2, Plus, Wallet } from 'lucide-react'
import { type Trip } from './data'
import { budgetSummary, money } from './planning'
import { type OpenSheet } from './Planner'
import { useStored } from './storage'

const options = [
  { key: 'budget', label: 'Budget', icon: Wallet },
  { key: 'packing', label: 'Packing list', icon: Backpack },
  { key: 'playlist', label: 'Playlist', icon: Music2 },
  { key: 'photos', label: 'Photo board', icon: Camera },
] as const
type Shortcut = typeof options[number]['key']

function ShortcutForm({ current, save }: { current: Shortcut[]; save: (selected: Shortcut[]) => void }) {
  const [selected, setSelected] = useState(current)
  return <form className="form-stack" onSubmit={event => { event.preventDefault(); save(selected) }}>
    <p>Ideas stays first. Choose what else you want to see on this itinerary.</p>
    {options.map(({ key, label, icon: Icon }) => <label className="checkbox" key={key}><input type="checkbox" checked={selected.includes(key)}
      onChange={() => setSelected(items => items.includes(key) ? items.filter(item => item !== key) : [...items, key])} /><Icon size={16} /> {label}</label>)}
    <button className="primary">Save shortcuts</button>
  </form>
}

export function TripShortcuts({ trip, open, go, budget, budgetBand, owner }: {
  trip: Trip; open: OpenSheet; go: (path: string) => void; budget?: string; budgetBand?: number | null; owner?: string
}) {
  const [preferences, setPreferences] = useStored<Record<string, Shortcut[]>>('joliday-shortcuts:' + (owner || 'demo'), {})
  const selected = preferences[trip.id] ?? ['budget', 'packing']
  const route = '/trip/' + trip.id + '/'
  const remaining = budgetSummary(trip, budget, budgetBand).remaining
  const details = {
    budget: remaining !== undefined ? money(Math.abs(remaining), trip.currency) + (remaining < 0 ? ' over budget' : ' left to plan') : 'Estimated trip costs',
    packing: 'Outfits & personal items',
    playlist: trip.playlist ? 'Open Spotify playlist' : 'Link a Spotify playlist',
    photos: (trip.photos?.length || 0) + ' / 5 photos',
  }
  return <section className="stack shortcuts-section">
    <div className="row-between"><h2 className="eyebrow">Shortcuts</h2>
      <button className="text-button" onClick={() => open('Choose your shortcuts', close => <ShortcutForm current={selected} save={value => {
        setPreferences(current => ({ ...current, [trip.id]: value })); close()
      }} />)}><Plus size={16} /> Edit shortcuts</button></div>
    <div className="horizontal shortcuts">
      <button className="card shortcut" onClick={() => go(route + 'ideas')}><span className="icon-tile"><Lightbulb size={19} /></span><span><strong>Ideas</strong><small>Collect and plan</small></span></button>
      {options.filter(option => selected.includes(option.key)).map(({ key, label, icon: Icon }) => <button className="card shortcut" key={key} onClick={() => go(route + key)}>
        <span className={'icon-tile ' + (key === 'budget' ? 'mint' : key === 'packing' ? 'tan' : '')}><Icon size={19} /></span><span><strong>{label}</strong><small>{details[key]}</small></span>
      </button>)}
    </div>
  </section>
}
