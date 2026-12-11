import type { Person, Trip } from './data'
import { Avatar, External } from './ui'

const demoPeople: Record<string, { styles: string[]; timezone: string }> = {
  Jessica: { styles: ['Food', 'Packed days'], timezone: 'America/New_York' },
  Alex: { styles: ['Outdoors', 'Adventure'], timezone: 'America/Denver' },
  Ana: { styles: ['Outdoors', 'Adventure'], timezone: 'America/Denver' },
  Daniel: { styles: ['Culture', 'Slow days'], timezone: 'Europe/London' },
  Hannah: { styles: ['Food', 'Early bird'], timezone: 'America/Chicago' },
}

export function instagramUrl(value?: string) {
  if (!value?.trim()) return undefined
  const handle = value.trim().replace(/^@/, '').match(/^[A-Za-z0-9._]{1,30}$/)?.[0]
    || value.trim().match(/^https:\/\/(?:www\.)?instagram\.com\/([a-z0-9._]{1,30})\/?$/i)?.[1]
  return handle ? 'https://www.instagram.com/' + handle + '/' : undefined
}

export function travelerProfile(person: Person, all: Trip[], demo: boolean) {
  const member = (candidate: Person) => person.id ? person.id === candidate.id : person.name === candidate.name
  const shared = all.filter(trip => trip.people.some(member))
  return { ...person,
    ...(demo ? demoPeople[person.name.split(/[ .]/)[0]] : {}),
    styles: person.styles || (demo ? demoPeople[person.name.split(/[ .]/)[0]]?.styles : undefined),
    tripCount: person.tripCount ?? shared.length,
    connections: person.connections ?? new Set(shared.flatMap(trip => trip.people
      .filter(candidate => !member(candidate) && candidate.rsvp !== 'out').map(candidate => candidate.id || candidate.name))).size,
  }
}

export function TravelerProfile({ person }: { person: Person }) {
  let localTime = ''
  try {
    if (person.timezone) localTime = new Intl.DateTimeFormat(undefined, { timeZone: person.timezone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date())
  } catch { /* A city can be shared without a time zone. */ }
  return <div className="stack">
    <div className="row-between"><Avatar person={person} size="avatar-profile" /><div><strong>{person.city}</strong><small>{localTime || person.timezone}</small></div></div>
    {!!person.styles?.length && <div className="chips">{person.styles.map(style => <span key={style} className="chip static">{style}</span>)}</div>}
    <p>{person.tripCount} {person.tripCount === 1 ? 'trip' : 'trips'} · {person.connections} travel connections</p>
    <External className="btn-outline left" href={instagramUrl(person.instagram)}>Instagram</External>
  </div>
}
