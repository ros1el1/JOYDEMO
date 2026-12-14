import { appPath, photoPath } from './paths'
import { useEffect, useRef, type ReactNode } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { CalendarDays, Check, ChevronLeft, CircleDashed, Clock3, Globe, House, MapPin, UserRound, X } from 'lucide-react'
import type { Activity, Person, PlanningMode, Status, Trip } from './data'

export const dates = (trip: Pick<Trip, 'start' | 'end' | 'dateLabel'>) => trip.dateLabel || (trip.start ? format(parseISO(trip.start), 'MMM d') + (trip.end && trip.start !== trip.end ? '–' + format(parseISO(trip.end), trip.start.slice(0, 7) === trip.end.slice(0, 7) ? 'd' : 'MMM d') : '') : 'Dates TBD')
export function statusOf(trip: Trip): Status {
  if (['nyc', 'sf', 'asia', 'paris'].includes(trip.id) || !trip.start || !trip.end || trip.status !== 'Confirmed') return trip.status
  const now = new Date()
  if (differenceInCalendarDays(now, parseISO(trip.end)) > 0) return 'Completed'
  if (differenceInCalendarDays(now, parseISO(trip.start)) >= 0) return 'Happening'
  return trip.status
}
export function dayName(trip: Trip, day: number) {
  return trip.start ? format(addDays(parseISO(trip.start), day), 'EEE d') : 'Day ' + (day + 1)
}
export function dayISO(trip: Trip, day: number) {
  return trip.start && day >= 0 ? format(addDays(parseISO(trip.start), day), 'yyyy-MM-dd') : ''
}
export const timeLabel = (time?: string) => time ? format(new Date('2000-01-01T' + time), 'h:mm a') : ''
export const googleSearch = (place: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place)
export const googleRoute = (places: string[]) => {
  if (places.length < 2) return googleSearch(places[0] || 'Travel destinations')
  const points = places.slice(0, 11)
  const params = new URLSearchParams({ api: '1', origin: points[0], destination: points.at(-1)! })
  if (points.length > 2) params.set('waypoints', points.slice(1, -1).join('|'))
  return 'https://www.google.com/maps/dir/?' + params
}
export const flights = (origin: string, destination: string, start?: string, end?: string) =>
  'https://www.google.com/travel/flights?q=' + encodeURIComponent('Round trip flights from ' + origin + ' to ' + destination + (start ? ' leaving ' + start : '') + (end ? ' returning ' + end : ''))
export function calendarUrl(trip: Trip, item?: Activity) {
  const date = item ? dayISO(trip, item.day) : trip.start
  if (!date) return ''
  let calDates = date.replaceAll('-', '') + '/' + format(addDays(parseISO(item ? date : trip.end || date), 1), 'yyyyMMdd')
  if (item?.time) {
    const start = new Date(date + 'T' + item.time)
    const end = new Date(start.getTime() + (item.duration || 60) * 60000)
    calDates = format(start, "yyyyMMdd'T'HHmmss") + '/' + format(end, "yyyyMMdd'T'HHmmss")
  }
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE', text: item?.title ?? trip.name, dates: calDates, location: item?.address || trip.destination, details: item?.notes || '',
  })
}
const icalEscape = (value: string) => value.replaceAll('\\', '\\\\').replace(/\r?\n/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;')
export function downloadCalendar(trip: Trip) {
  if (!trip.start) return
  const start = trip.start.replaceAll('-', '')
  const end = format(addDays(parseISO(trip.end || trip.start), 1), 'yyyyMMdd')
  const now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')
  const data = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Joliday//Trips//EN', 'BEGIN:VEVENT', 'UID:' + trip.id + '@joliday', 'DTSTAMP:' + now,
    'DTSTART;VALUE=DATE:' + start, 'DTEND;VALUE=DATE:' + end, 'SUMMARY:' + icalEscape(trip.name), 'LOCATION:' + icalEscape(trip.destination), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n'
  const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: 'joliday-trip.ics' })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function safeUrl(input?: string) {
  if (!input) return undefined
  try { const url = new URL(input); return /^https?:$/.test(url.protocol) ? url.href : undefined } catch { return undefined }
}
export function readPhoto(file?: File) {
  return new Promise<string>((resolve, reject) => {
    if (!file || !/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size > 8_000_000) { reject(new Error('Choose a JPG, PNG, WebP, AVIF or GIF under 8 MB.')); return }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, 850 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale)
      const gc = canvas.getContext('2d')
      if (!gc) { reject(new Error('Couldn’t process the photo.')); return }
      gc.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/webp', 0.82))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Couldn’t read that photo.')) }
    img.src = url
  })
}
export function Cover({ photos, small = false }: { photos: string[]; small?: boolean }) {
  return <div className={'cover' + (small ? ' cover-small' : '')} aria-hidden="true">{photos.slice(0, 3).map((src, index) => <img key={index} src={photoPath(src)} alt="" loading={small ? 'lazy' : 'eager'} />)}</div>
}
export function Badge({ status }: { status: Status }) {
  return <span className={'badge badge-' + status.toLowerCase()}>{status === 'Confirmed' ? <Check size={15} /> : status === 'Happening' ? <Clock3 size={15} /> : status === 'Idea' ? <CircleDashed size={15} /> : null}{status}</span>
}
const statusLabels = { confirmed: 'Confirmed', in: 'In', maybe: 'Maybe', invited: 'Invited', out: 'Can’t make it' }
export function Avatar({ person, size = '', plain = false }: { person: Person; size?: string; plain?: boolean }) {
  return <span className={`avatar ${plain ? 'avatar-plain' : 'avatar-' + person.rsvp} ${size}`} aria-label={person.name + (plain ? '' : ', ' + statusLabels[person.rsvp])} title={person.name + (plain ? '' : ' · ' + statusLabels[person.rsvp])}>{person.photo ? <img src={photoPath(person.photo)} alt="" /> : person.initials}</span>
}
export function AvatarStack({ people, onClick, small = false }: { people: Person[]; onClick?: () => void; small?: boolean }) {
  const show = people.filter(person => person.rsvp !== 'out')
  const content = <>{show.slice(0, 5).map(person => <Avatar key={person.name} person={person} size={small ? 'avatar-small' : ''} />)}{show.length > 5 && <span className="extra-count">+{show.length - 5}</span>}</>
  return onClick ? <button className="avatar-stack" onClick={onClick} aria-label="View trip members">{content}</button> : <div className="avatar-stack">{content}</div>
}
export function PlaneMark({ size = 29 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16 0.75c1.17 0 1.8 1.31 1.8 2.7v9.04l12.49 7.91v2.8l-12.49-4.12v7.02l4.49 3.03v2.15L16 29.66l-6.29 1.62v-2.15l4.49-3.03v-7.02L1.71 23.2v-2.8l12.49-7.91V3.45c0-1.39.63-2.7 1.8-2.7Z"/></svg>
}
export function Nav({ active, go, add }: { active: string; go: (path: string) => void; add: () => void }) {
  const tabs = [{ label: 'Home', path: '/', icon: House }, { label: 'Calendar', path: '/plans', icon: CalendarDays },
    { label: 'Add', path: '', icon: House }, { label: 'Explore', path: '/world', icon: Globe }, { label: 'You', path: '/you', icon: UserRound }]
  return <nav className="bottom-nav" aria-label="Main navigation">{tabs.map(({ label, path, icon: Icon }) =>
    path ? <a key={label} href={appPath(path)} onClick={event => { event.preventDefault(); go(path) }} aria-current={active === path ? 'page' : undefined}><Icon /><span>{label}</span></a> :
      <button key={label} onClick={add} aria-label="Add a trip"><span className="plane-button"><PlaneMark /></span><span>Add</span></button>
  )}</nav>
}
export function Header({ title, subtitle, back, action, large }: { title: string; subtitle?: string; back?: () => void; action?: ReactNode; large?: boolean }) {
  return <header className={'page-header ' + (large ? 'header-large' : '')}>
    {back && <button className="icon-button" onClick={back} aria-label="Back"><ChevronLeft /></button>}
    <div className="header-text"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}
  </header>
}
export function Segmented({ options, value, onChange, label = 'View' }: { options: string[]; value: string; onChange: (value: string) => void; label?: string }) {
  return <div className="segmented" role="group" aria-label={label}>{options.map(option => <button type="button" key={option} aria-pressed={value === option} onClick={() => onChange(option)}>{option}</button>)}</div>
}
const planningLabels = { collaborate: 'Collaborate', host: 'Host' }
const planningAccessHelp = (mode?: PlanningMode) => mode === 'host'
  ? 'Hosts edit the itinerary. Guests can vote and propose ideas.'
  : 'Everyone on the trip can edit the itinerary and vote.'

export function PlanningAccess({ mode = 'collaborate', onChange }: { mode?: PlanningMode; onChange?: (mode: PlanningMode) => void }) {
  return <section className="planning-access" aria-label="Trip planning permissions">
    <div className="row-between"><strong>Planning access</strong>{onChange
      ? <Segmented label="Planning access" options={Object.values(planningLabels)} value={planningLabels[mode]}
        onChange={value => onChange(value === planningLabels.host ? 'host' : 'collaborate')} />
      : <strong>{planningLabels[mode]}</strong>}</div>
    <small>{planningAccessHelp(mode)}</small>
  </section>
}
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="sheet" aria-labelledby="sheet-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="sheet-inner"><header><h2 id="sheet-title">{title}</h2><button className="icon-button" aria-label="Close" onClick={close}><X /></button></header>{children}</div>
  </dialog>
}
export function External({ href, children, className = 'btn-outline' }: { href?: string; children: ReactNode; className?: string }) {
  return href ? <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children}</a> : null
}
export function PlaceLine({ item }: { item: Activity }) {
  return <span className="place-line"><MapPin size={15} />{item.area || item.address || 'Location TBD'}</span>
}
