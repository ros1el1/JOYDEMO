import { differenceInCalendarDays, isValid, parseISO } from 'date-fns'
import { type Activity, type Block, type Trip } from './data'
import { bookingClock, tripStays } from './stayDetails'
import { googleSearch, safeUrl } from './ui'

export type ItineraryStop = Activity & { source?: 'stay' | 'travel'; date?: string }

export function blockForTime(time: string): Block {
  const hour = Number(time.slice(0, 2))
  if (hour < 5 || hour >= 22) return 'Late night'
  if (hour < 11) return 'Morning'
  if (hour < 14) return 'Midday'
  if (hour < 17) return 'Afternoon'
  return 'Evening'
}

export function itineraryStops(trip: Trip): ItineraryStop[] {
  const stays = tripStays(trip)
  const dated = [...stays.flatMap(stay => [stay.checkInDate, stay.checkOutDate]), ...[...(trip.arrivals || []), ...(trip.departures || [])].map(leg => leg.date)]
    .filter((date): date is string => !!date && isValid(parseISO(date))).sort()
  const start = trip.start || dated[0]
  function dayFor(date: string | undefined, fallback: number) {
    if (!date || !start || !isValid(parseISO(date))) return fallback
    const day = differenceInCalendarDays(parseISO(date), parseISO(start))
    return day >= 0 && day < trip.length ? day : -2
  }

  const lodging: ItineraryStop[] = stays.flatMap((stay, index) => {
    const stayId = stay.id || 'stay-' + index
    const time = stay.checkInTime || bookingClock(stay.checkIn || '') || undefined
    const shared = { kind: 'Stay', source: 'stay' as const, area: stay.name, address: stay.address }
    const checkIn: ItineraryStop = { ...shared, id: 'check-in-' + stayId, title: 'Arrive and check-in',
      day: dayFor(stay.checkInDate, 0), date: stay.checkInDate, block: time ? blockForTime(time) : 'Afternoon', time }
    if (!stay.checkOutDate && !stay.checkOutTime) return [checkIn]
    return [checkIn, { ...shared, id: 'check-out-' + stayId, title: 'Check out', date: stay.checkOutDate,
      day: dayFor(stay.checkOutDate, trip.length - 1), block: stay.checkOutTime ? blockForTime(stay.checkOutTime) : 'Morning', time: stay.checkOutTime }]
  })

  const travel: ItineraryStop[] = []
  for (const direction of ['arrivals', 'departures'] as const) {
    const arrival = direction === 'arrivals'
    const legs = trip[direction] || []
    const groups = new Map<string, typeof legs>()
    const flightTimes = new Map<string, Set<string>>()
    for (const leg of legs) {
      const date = leg.date || ''
      const flight = leg.mode === 'Flight' || (!leg.mode && /\b(flight|airport|[A-Z]{3})\b/.test(leg.status || ''))
      const time = bookingClock(leg.time)
      if (flight) {
        const times = flightTimes.get(date) || new Set()
        times.add(time)
        flightTimes.set(date, times)
      }
      const key = flight ? [date, blockForTime(time || '12:00')].join(':') : leg.id || leg.person.id || leg.person.name
      const group = groups.get(key) || []
      group.push(leg)
      groups.set(key, group)
    }
    for (const [key, group] of groups) {
      const first = group[0]
      const date = first.date
      const time = bookingClock(first.time)
      const flight = first.mode === 'Flight' || (!first.mode && /\b(flight|airport|[A-Z]{3})\b/.test(first.status || ''))
      const names = [...new Set(group.flatMap(leg => [leg.person, ...(leg.companions || [])].filter(person => person.rsvp !== 'out').map(person => person.name)))]
      if (!names.length) continue
      const points = [...new Set(group.map(leg => arrival ? leg.arrivalPoint : leg.departurePoint || leg.origin).filter(Boolean))]
      const point = points.length === 1 ? points[0] : undefined
      const airport = point?.match(/^([A-Z]{3})(?:\s*[·,]|$)/)?.[1]
      const title = flight ? arrival ? 'Flight arrivals' : 'Flight departures'
        : [first.mode || 'Transport', arrival ? 'arrival' : 'departure'].join(' ')
      travel.push({ id: direction + '-' + key, source: 'travel', kind: 'Travel', title, date,
        day: dayFor(date, arrival ? 0 : trip.length - 1), block: blockForTime(time || '12:00'),
        time: flight && (flightTimes.get(date || '')?.size || 0) > 1 ? undefined : time || undefined,
        area: names.join(', '), address: airport ? airport + ' airport' : point,
        notes: points.length > 1 ? points.join(' · ') : undefined })
    }
  }

  const covered = new Set([...lodging, ...travel].map(stop => stop.day + ':' + stop.source))
  return [...trip.items.filter(item => {
    if (!item.draft || item.booked || item.confirmation) return true
    if (item.kind === 'Stay' && /check[ -]?(?:in|out)/i.test(item.title)) return !covered.has(item.day + ':stay')
    if (item.kind === 'Travel' && /^(?:arrival and getting settled|check out and depart)$/i.test(item.title)) return !covered.has(item.day + ':travel') && !covered.has(item.day + ':stay')
    return true
  }), ...[...travel, ...lodging].filter(stop => !trip.hiddenItineraryStops?.includes(stop.id))]
}

export function placeHref(item: Activity, destination: string) {
  return safeUrl(item.mapsUrl) || (item.linkKind === 'map' && safeUrl(item.url)) ||
    googleSearch(item.address || [item.title, destination].filter(Boolean).join(', '))
}
