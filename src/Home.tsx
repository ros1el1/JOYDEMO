import { appPath, photoPath } from './paths'
import { BookmarkPlus, CalendarDays, Check, ChevronRight, MapPin } from 'lucide-react'
import { tripCover, type Person, type Trip } from './data'
import { Avatar, AvatarStack, Cover, Header, dates, statusOf } from './ui'
import { Emoji } from './Emoji'
import { monthLabel } from './tripDetails'
import { differenceInCalendarDays, parseISO } from 'date-fns'

type Props = { trips: Trip[]; person: Person; pending: boolean; respond: (status: 'in' | 'maybe' | 'out') => void; go: (path: string) => void; create: () => void; demo: boolean; photo: string; ideasOnly?: boolean; prompts?: React.ReactNode; declined: { id: string; name: string }[]; revise: (id: string) => void }
export default function Home({ trips, person, pending, respond, go, create, demo, photo, ideasOnly, declined, revise, prompts }: Props) {
  const upcoming = trips.filter(t => ['Confirmed', 'Happening'].includes(statusOf(t)) && attendance(t) !== 'Not going')
    .sort((a, b) => a.start.localeCompare(b.start))
  const next = upcoming[0]
  const planning = trips.filter(t => statusOf(t) === 'Planning' && attendance(t) !== 'Not going' && (t.id !== 'tulum' || !pending))
  const ideas = trips.filter(t => statusOf(t) === 'Idea')
  const count = next?.id === 'nyc' ? 12 : next?.start ? differenceInCalendarDays(parseISO(next.start), new Date()) : 0
  const recent = trips.filter(t => statusOf(t) === 'Completed')
  const ideaList = <div className="stack">
    <p className="muted">Trips you’re dreaming about. Start planning when you’re ready.</p>
    {!ideas.length && <p className="card empty">No saved trip ideas yet.</p>}
    {ideas.map(trip => <button key={trip.id} className="card list-link" onClick={() => go('/trip/' + trip.id)}>
      <span className="icon-tile">{trip.icon ? <Emoji value={trip.icon} /> : <MapPin size={20} />}</span><span><strong>{trip.name}</strong>
      <small>{[trip.destination || 'Destination TBD', monthLabel(trip.targetMonth)].filter(Boolean).join(' · ')}</small>
      {trip.targetMonth && trip.planningBy && <small>Start planning by {monthLabel(trip.planningBy)}</small>}</span><ChevronRight size={20} />
    </button>)}
  </div>
  if (ideasOnly) return <div className="screen"><Header title="Saved trip ideas" large back={() => go('/')} />{ideaList}
    <button className="btn-outline left" onClick={() => go('/world')}>Explore more ideas</button></div>
  return <div className="screen home-screen">
    <Header title="Your trips" large action={<button className="profile-button" aria-label="Your profile" onClick={() => go('/you')}>{photo ? <img src={photo} alt="" /> : <Avatar person={person} plain />}</button>} />
    {pending && <section className="card invite-card" aria-label="Trip invitation">
      <p><strong>Sam</strong> invited you to Tulum birthday trip</p>
      <div className="invite-actions"><button className="primary" onClick={() => respond('in')}>Going</button><button className="btn-outline" onClick={() => respond('maybe')}>Tentative</button><button className="btn-outline" onClick={() => respond('out')}>Can’t make it</button></div>
    </section>}
    {prompts}
    {next && <section className="home-section"><h2 className="eyebrow">Up next</h2>
      <article className="card featured">
        <a className="featured-link" href={appPath('/trip/' + next.id + '/plan')} onClick={e => { e.preventDefault(); go('/trip/' + next.id + '/plan') }}>
          <Cover photos={tripCover(next)} />
          <div className="featured-title"><h3>{next.name}</h3><Attendance trip={next} /></div>
        </a>
        <div className="featured-meta"><p>{dates(next)}{count > 0 ? ', ' + count + ' days to go' : ''}</p>
          <AvatarStack people={next.people} onClick={() => go('/trip/' + next.id + '/people')} />
          {statusOf(next) === 'Happening' && <button className="primary" onClick={() => go('/trip/' + next.id + '/today')}>Open today’s plan</button>}
        </div>
      </article>
      {upcoming.slice(1).map(trip => <button key={trip.id} className="card list-link" onClick={() => go('/trip/' + trip.id + '/plan')}><CalendarDays size={18} /><span><strong>{trip.name}</strong><small>{dates(trip)}</small></span><Attendance trip={trip} /></button>)}
    </section>}
    {planning.length > 0 && <section className="home-section"><h2 className="eyebrow">Planning</h2><div className="stack">{planning.map(trip =>
      <button key={trip.id} className="card planning-card" onClick={() => go('/trip/' + trip.id)}>
        <span className="trip-icon">{trip.icon ? <Emoji value={trip.icon} /> : <img src={photoPath(tripCover(trip)[0])} alt="" />}</span>
        <span className="planning-copy"><span className="display">{trip.name}</span><span>{trip.start ? dates(trip) : trip.id === 'austin' ? 'Vote on dates, closes Fri' : trip.dateLabel || 'Choose your dates'}</span></span>
        <Attendance trip={trip} />
      </button>)}</div>
    </section>}
    {ideas.length > 0 && <section className="home-section"><div className="row-between"><h2 className="eyebrow">Ideas</h2><button className="text-button" onClick={() => go('/saved-ideas')}>See all</button></div>{ideaList}</section>}
    {recent.length > 0 && <section className="home-section"><h2 className="eyebrow">Past trips</h2><div className="horizontal">{recent.map(trip => <button key={trip.id} className="card small-trip" onClick={() => go('/trip/' + trip.id + '/recap')}><span>{trip.icon ? <Emoji value={trip.icon} /> : <CalendarDays />}</span><strong>{trip.name}</strong><small>{dates(trip)}</small></button>)}</div></section>}
    {!!declined.length && <section className="home-section"><h2 className="eyebrow">Declined invitations</h2><div className="stack">{declined.map(trip => <button className="card list-link" key={trip.id} onClick={() => revise(trip.id)}><CalendarDays size={18} /><span><strong>{trip.name}</strong><small>Change RSVP</small></span><ChevronRight size={18} /></button>)}</div></section>}
    {!trips.length && !declined.length && !demo && <div className="card empty"><BookmarkPlus /><h2>No trips yet</h2><p>Start one, or browse Explore for ideas.</p><div className="button-row"><button className="primary" onClick={create}>Create trip</button><button className="btn-outline" onClick={() => go('/world')}>Browse Explore</button></div></div>}
  </div>
}

function attendance(trip: Trip) {
  const response = trip.people.find(member => member.name === 'You')?.rsvp
  return response === 'out' ? 'Not going' : response === 'maybe' || response === 'invited' || !response ? 'Tentative' : 'Going'
}
function Attendance({ trip }: { trip: Trip }) {
  const label = attendance(trip)
  return <span className={'badge ' + (label === 'Going' ? 'badge-confirmed' : label === 'Tentative' ? 'badge-planning' : 'badge-cancelled')}>{label === 'Going' && <Check size={14} />}{label}</span>
}
