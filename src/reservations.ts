import type { Activity } from './data'
import { safeUrl } from './ui'

export function reservationLink(service: 'Resy' | 'OpenTable', title: string, location: string, source?: string) {
  const existing = safeUrl(source)
  const host = existing ? new URL(existing).hostname : ''
  const expected = service === 'Resy' ? 'resy.com' : 'opentable.com'
  if (host === expected || host.endsWith('.' + expected)) return existing
  const query = [title, location].filter(Boolean).join(' ')
  return service === 'OpenTable' ? 'https://www.opentable.com/s?term=' + encodeURIComponent(query)
    : 'https://www.google.com/search?q=' + encodeURIComponent('site:resy.com ' + query)
}

export function activityDuration(item: Activity) {
  if (!item.duration) return ''
  const hours = item.duration / 60
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(hours) + ' ' + (hours === 1 ? 'hour' : 'hours')
}
