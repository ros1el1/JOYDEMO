import { format, isValid, parseISO } from 'date-fns'
import type { Stay, Trip } from './data'
import { timeLabel } from './ui'

export function tripStays(trip: Trip): Stay[] {
  if (trip.stays !== undefined) return trip.stays
  const legacy = trip.stayDetails || (trip.stay ? { name: trip.stay } : undefined)
  return legacy?.name ? [{ ...legacy, id: legacy.id || 'primary-stay' }] : []
}

export const writeStays = (trip: Trip, stays: Stay[]): Trip => ({ ...trip, stays, stay: undefined, stayDetails: undefined })

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function bookingDate(value: string, reference: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return isValid(parseISO(value)) ? value : ''
  const match = /\b([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/i.exec(value)
  if (!match) return ''
  const month = months.findIndex(part => part.toLowerCase() === match[1].slice(0, 3).toLowerCase())
  if (month < 0) return ''
  const anchor = isValid(parseISO(reference)) ? parseISO(reference) : new Date()
  const day = Number(match[2])
  const year = anchor.getFullYear()
  const years = match[3] ? [Number(match[3])] : [year, year - 1, year + 1]
  const candidates = years.map(value => new Date(value, month, day)).filter(value => value.getMonth() === month && value.getDate() === day)
  candidates.sort((a, b) => Math.abs(a.getTime() - anchor.getTime()) - Math.abs(b.getTime() - anchor.getTime()))
  return candidates[0] ? format(candidates[0], 'yyyy-MM-dd') : ''
}

export function bookingClock(text: string) {
  const match = /\b(\d{1,2})\s*[:.]\s*(\d{2})\s*([ap]\.?\s*m\.?)?\b|\b(\d{1,2})\s*([ap]\.?\s*m\.?)\b/i.exec(text)
  if (!match) return ''
  const minute = Number(match[2] || 0)
  let hour = Number(match[1] || match[4])
  const marker = (match[3] || match[5] || '').toLowerCase()
  if (hour > 23 || minute > 59 || (marker && (hour < 1 || hour > 12))) return ''
  if (marker) hour = hour % 12 + (marker.startsWith('p') ? 12 : 0)
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0')
}

const datesIn = (text: string) => [...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b|\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b/gi)].map(value => value[0])
const timesIn = (text: string) => [...text.matchAll(/\b\d{1,2}\s*[:.]\s*\d{2}(?:\s*[ap]\.?\s*m\.?)?\b|\b\d{1,2}\s*[ap]\.?\s*m\.?\b/gi)].map(value => value[0])

export function readStayConfirmation(text: string, tripStart: string, tripEnd: string): Partial<Stay> {
  // Booking screenshots often print the two columns as a single row of OCR text.
  const clean = text.replace(/[–—‑−]/g, '-').replace(/\u00a0/g, ' ')
  const lines = clean.split(/\n/).map(line => line.trim()).filter(Boolean)
  const checkIn = /\bcheck[\s-]*in\b/i.exec(clean)
  const checkOut = /\bcheck[\s-]*out\b/i.exec(clean)
  const boundary = /\b(?:getting there|house rules|message your host|your place|cancellation policy)\b/i
  const group = (position: number) => clean.slice(position, position + 540).split(boundary)[0]
  const result: Partial<Stay> = {}
  if (checkIn || checkOut) {
    const start = checkIn?.index ?? checkOut!.index
    const info = group(start)
    const inOnly = checkIn && checkOut && checkIn.index < checkOut.index ? clean.slice(checkIn.index, checkOut.index) : ''
    const outOnly = checkOut ? group(checkOut.index) : ''
    const inDates = datesIn(inOnly), inTimes = timesIn(inOnly)
    const bothDates = datesIn(info), bothTimes = timesIn(info)
    const outDates = datesIn(outOnly), outTimes = timesIn(outOnly)
    if (checkIn) {
      result.checkInDate = bookingDate(inDates[0] || bothDates[0] || '', tripStart)
      result.checkInTime = bookingClock(inTimes[0] || bothTimes[0] || '')
    }
    if (checkOut) {
      const inline = !!inDates.length
      result.checkOutDate = bookingDate((inline ? outDates[0] : bothDates[checkIn ? 1 : 0]) || '', tripEnd || result.checkInDate || tripStart)
      result.checkOutTime = bookingClock((inTimes.length ? outTimes[0] : bothTimes[checkIn ? 1 : 0]) || '')
    }
  }
  const heading = lines.findIndex(line => /^(?:getting there|(?:property\s+)?address)\b/i.test(line))
  const street = /\b\d{1,6}\s+[\p{L}\d][^\n]{2,100}/u
  const fromAddress = heading < 0 ? '' : lines.slice(heading, heading + 4)
    .map(line => line.replace(/^(?:getting there|(?:property\s+)?address)\s*[:|-]?\s*/i, ''))
    .find(line => street.test(line))
  const namedProperty = lines.find(line => /^(?:home|house|guesthouse|cabin|condo|apartment|room|loft|villa|suite|rental) in\b/i.test(line))
  const explicitName = lines.find(line => /^(?:hotel(?: name)?|property name|accommodation)\s*[:|-]/i.test(line))?.split(/[:|]/).slice(1).join(':').trim()
  result.name = explicitName || namedProperty
  result.address = fromAddress || lines.find(line => /^\d{1,6}\s+.+\b(?:lane|avenue|road|street|drive|boulevard|court|way|trail|ln|ave|rd|st|dr|blvd|ct)\b/i.test(line))
  return Object.fromEntries(Object.entries(result).filter(([, value]) => !!value))
}

export function stayDateTime(date?: string, time?: string, legacy?: string) {
  return [date && isValid(parseISO(date)) ? format(parseISO(date), 'EEE, MMM d') : '', time ? timeLabel(time) : legacy].filter(Boolean).join(' · ')
}
