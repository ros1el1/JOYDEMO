import { useState } from 'react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { Bell, Camera, ChevronRight } from 'lucide-react'
import type { Trip } from './data'
import { dayISO } from './ui'
import { isOpenPoll } from './tripDetails'
import { pollChoices } from './Planner'

export const recentStop = (trip: Trip, owner?: string) => {
  if (!trip.start || trip.people.some(person => person.name === 'You' && ['out', 'invited'].includes(person.rsvp))) return
  const key = 'joliday-reviewed:' + (owner || 'demo') + ':' + trip.id
  const previous: Record<string, string> = JSON.parse(localStorage.getItem(key) || '{}')
  const now = Date.now()
  return trip.items.filter(item => item.day >= 0 && !item.draft && item.time && !['Stay', 'Travel', 'Transportation'].includes(item.kind || '') && !previous[item.id]).map(item => ({
    item, ended: Date.parse(dayISO(trip, item.day) + 'T' + item.time) + (item.duration || 60) * 60_000,
  })).filter(({ ended }) => ended < now && ended > now - 2 * 86_400_000).sort((a, b) => b.ended - a.ended)[0]?.item
}

export function TripPrompts({ trips, go, owner }: { trips: Trip[]; go: (path: string) => void; owner?: string }) {
  const [dismissed, setDismissed] = useState<string>()
  const pending = trips.filter(trip => !['Completed', 'Idea', 'Cancelled'].includes(trip.status) && trip.people.some(person => person.name === 'You' && ['in', 'confirmed', 'maybe'].includes(person.rsvp)))
  const vote = pending.flatMap(trip => trip.polls.filter(poll => isOpenPoll(poll) && !pollChoices(poll).length && Date.parse(poll.deadline) - Date.now() <= 2 * 86_400_000 && Number.isFinite(Date.parse(poll.deadline))).map(poll => ({ trip, poll })))
    .sort((a, b) => a.poll.deadline.localeCompare(b.poll.deadline))[0]
  const travel = pending.find(trip => {
    const days = differenceInCalendarDays(parseISO(trip.start), new Date())
    if (!(days >= 0 && days <= 28)) return false
    const key = 'joliday-travel-reminder:' + (owner || 'demo') + ':' + trip.id + ':' + trip.start + ':' + Math.floor(days / 7)
    return key !== dismissed && !localStorage.getItem(key) && ([trip.arrivals, trip.departures].some(entries =>
      !entries?.some(entry => [entry.person, ...entry.companions || []].some(person => person.name === 'You' || owner && person.id === owner))))
  })
  const photos = trips.find(trip => !!recentStop(trip, owner))
  return <>
    {vote && <button className="card list-link" onClick={() => go('/trip/' + vote.trip.id + '/votes')}><Bell size={18} /><span><strong>Vote before the deadline</strong><small>{vote.poll.question} · {vote.trip.name}</small></span><ChevronRight size={18} /></button>}
    {travel && <section className="card compact stack"><strong>Add your travel details</strong><small>{travel.name}</small>
      <div className="button-row"><button className="btn-outline" onClick={() => go('/trip/' + travel.id + '/people')}>Open travel</button>
      <button className="text-button" onClick={() => {
        const days = differenceInCalendarDays(parseISO(travel.start), new Date())
        const key = 'joliday-travel-reminder:' + (owner || 'demo') + ':' + travel.id + ':' + travel.start + ':' + Math.floor(days / 7)
        localStorage.setItem(key, '1'); setDismissed(key)
      }}>Remind me next week</button></div></section>}
    {photos && <button className="card list-link" onClick={() => go('/trip/' + photos.id + '/photos')}><Camera size={18} /><span><strong>How was {recentStop(photos, owner)?.title}?</strong><small>Report back or add a photo</small></span><ChevronRight size={18} /></button>}
  </>
}
