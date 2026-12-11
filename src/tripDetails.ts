import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { uid, type Activity, type Poll, type Trip } from './data'

export function monthLabel(value?: string) {
  return value && /^\d{4}-\d{2}$/.test(value) ? format(parseISO(value + '-01'), 'MMMM yyyy') : ''
}

export function dateRange(start: string, end: string) {
  return format(parseISO(start), 'MMM d') + (end !== start ? '–' + format(parseISO(end), start.slice(0, 7) === end.slice(0, 7) ? 'd' : 'MMM d') : '')
}

export function monthWeekends(month: string): Poll['options'] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return []
  const first = parseISO(month + '-01')
  const firstSaturday = addDays(first, (6 - first.getDay() + 7) % 7)
  const options: Poll['options'] = []
  for (let day = firstSaturday; format(day, 'yyyy-MM') === month; day = addDays(day, 7)) {
    const start = format(addDays(day, -1), 'yyyy-MM-dd')
    const end = format(addDays(day, 1), 'yyyy-MM-dd')
    options.push({ start, end, label: dateRange(start, end), detail: 'Friday to Sunday', votes: 0 })
  }
  return options
}

export const isDatePoll = (poll: Poll) => poll.kind === 'dates' || poll.options.some(item => !!item.start && !!item.end)
export const isOpenPoll = (poll: Poll) => !poll.closed && !(Date.parse(poll.deadline) <= Date.now())

export function addRange(options: Poll['options'], start: string, end: string): Poll['options'] | undefined {
  if (!start || !end || end < start || differenceInCalendarDays(parseISO(end), parseISO(start)) > 59) return
  if (options.some(option => option.start === start && option.end === end)) return options
  return [...options, { label: dateRange(start, end), start, end, votes: 0 }]
}

export function isRemixable(item: Activity) {
  return !/^(stay|travel|lodging|transport|transportation|flight|hotel)$/i.test(item.kind || '') &&
    !/\b(check[ -]?in|check[ -]?out|check out and depart|flight|airport|hotel|lodging|accommodation|shuttle|transfer|arrival|getting settled)\b/i.test(item.title)
}

export function remixItems(items: Activity[]) {
  return items.filter(isRemixable).map(({ title, day, block, time, area, address, price, duration, kind, photo }) => ({
    id: uid(), title, day, block, time, area, address, price, duration, kind,
    photo: photo?.startsWith('/images/') ? photo : undefined,
  }))
}

export function selectedDates(trip: Trip) {
  return trip.polls.filter(isDatePoll).flatMap(poll => {
    const indices = poll.multiple ? poll.choices || [] : poll.choice === undefined ? [] : [poll.choice]
    return indices.map(index => poll.options[index]).filter(option => option?.start && option?.end)
  })
}

export function setTripDates(trip: Trip, start: string, end: string): Trip {
  const length = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1
  return { ...trip, start, end, length, dateLabel: undefined, dateShort: undefined,
    status: trip.status === 'Idea' || trip.status === 'Planning' ? trip.destination.trim() ? 'Confirmed' : 'Planning' : trip.status,
    items: trip.items.map(item => item.day >= length ? { ...item, day: -1 } : item) }
}

export const isTemplatePoll = (poll: Poll) => /^use this itinerary\??$/i.test(poll.question.trim())
