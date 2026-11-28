import { appPath, photoPath } from './paths'
import { BookmarkPlus, CalendarDays, ChevronRight, MapPin } from 'lucide-react'
import { type Person, type Trip } from './data'
import { Avatar, AvatarStack, Badge, Cover, Header, dates, statusOf } from './ui'
import { differenceInCalendarDays, parseISO } from 'date-fns'

type Props = { trips: Trip[]; person: Person; pending: boolean; respond: (status: 'in' | 'maybe' | 'out') => void; go: (path: string) => void; create: () => void; demo: boolean; photo: string }
export default function Home({ trips, person, pending, respond, go, create, demo, photo }: Props) {
  const next = trips.filter(t => ['Confirmed', 'Happening'].includes(statusOf(t))).sort((a, b) => a.start.localeCompare(b.start))[0]
  const planning = trips.filter(t => statusOf(t) === 'Planning' && (t.id !== 'tulum' || !pending))
  const ideas = trips.filter(t => statusOf(t) === 'Idea')
  const count = next?.id === 'nyc' ? 12 : next?.start ? differenceInCalendarDays(parseISO(next.start), new Date()) : 0
  const recent = trips.filter(t => statusOf(t) === 'Completed')
  return <div className="screen home-screen">
    <Header title="Your trips" large action={<button className="profile-button" aria-label="Your profile" onClick={() => go('/you')}>{photo ? <img src={photo} alt="" /> : <Avatar person={person} plain />}</button>} />
    {pending && <section className="card invite-card" aria-label="Trip invitation">
      <p><strong>Sam</strong> invited you to Tulum birthday trip</p>
      <div className="invite-actions"><button className="primary" onClick={() => respond('in')}>I’m in</button><button className="btn-outline" onClick={() => respond('maybe')}>Maybe</button><button className="btn-outline" onClick={() => respond('out')}>Can’t make it</button></div>
    </section>}
    {next && <section className="home-section"><h2 className="eyebrow">Up next</h2>
      <article className="card featured">
        <a className="featured-link" href={appPath('/trip/' + next.id + '/plan')} onClick={e => { e.preventDefault(); go('/trip/' + next.id + '/plan') }}>
          <Cover photos={next.cover} />
          <div className="featured-title"><h3>{next.name}</h3><Badge status={statusOf(next)} /></div>
        </a>
        <div className="featured-meta"><p>{dates(next)}{count > 0 ? ', ' + count + ' days to go' : ''}</p>
          <AvatarStack people={next.people} onClick={() => go('/trip/' + next.id + '/people')} />
          {statusOf(next) === 'Happening' && <button className="primary" onClick={() => go('/trip/' + next.id + '/today')}>Open today’s plan</button>}
        </div>
      </article>
    </section>}
    {planning.length > 0 && <section className="home-section"><h2 className="eyebrow">Planning</h2><div className="stack">{planning.map(trip =>
      <button key={trip.id} className="card planning-card" onClick={() => go('/trip/' + trip.id + (trip.id === 'austin' ? '/votes' : ''))}>
        <span className="trip-icon">{trip.icon || <img src={photoPath(trip.cover[0])} alt="" />}</span>
        <span className="planning-copy"><span className="display">{trip.name}</span><span>{trip.id === 'austin' ? 'Vote on dates, closes Fri' : trip.dateLabel || (trip.start ? dates(trip) : 'Choose your dates')}</span></span>
        <Badge status="Planning" />
      </button>)}</div>
    </section>}
    {ideas.length > 0 && <section className="home-section"><h2 className="eyebrow">Ideas</h2><div className="stack">{ideas.map(trip => <button key={trip.id} className="card list-link" onClick={() => go('/trip/' + trip.id)}>
      <span className="icon-tile"><MapPin size={20} /></span><span><strong>{trip.name}</strong><small>{trip.destination || 'Destination TBD'}</small></span><ChevronRight size={20} />
    </button>)}</div></section>}
    {recent.length > 0 && <section className="home-section"><h2 className="eyebrow">Past trips</h2><div className="horizontal">{recent.map(trip => <button key={trip.id} className="card small-trip" onClick={() => go('/trip/' + trip.id + '/recap')}><span>{trip.icon || <CalendarDays />}</span><strong>{trip.name}</strong><small>{dates(trip)}</small></button>)}</div></section>}
    {!trips.length && !demo && <div className="card empty"><BookmarkPlus /><h2>No trips yet</h2><p>Start one, or browse Explore for ideas.</p><div className="button-row"><button className="primary" onClick={create}>Create trip</button><button className="btn-outline" onClick={() => go('/world')}>Browse Explore</button></div></div>}
  </div>
}
