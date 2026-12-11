import { useState } from 'react'
import { uid, type Poll, type Trip } from './data'
import { isTemplatePoll } from './tripDetails'
import { dayName } from './ui'
import type { ChangeTrip, Notify, OpenSheet } from './Planner'

export function openGroupVote(open: OpenSheet, trip: Trip, change: ChangeTrip, notify: Notify) {
  open('Open a group vote', close => <PollForm trip={trip} save={poll => {
    change(current => ({ ...current, polls: [...current.polls, poll] }))
    close()
    notify('Vote opened.')
  }} />)
}
export function PollForm({ trip, save }: { trip: Trip; save: (poll: Poll) => void }) {
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); const f = new FormData(event.currentTarget); const question = String(f.get('question')).trim()
    const options = [...new Set(String(f.get('options')).split('\n').map(label => label.trim()).filter(Boolean))].slice(0, 12)
    const deadline = new Date(String(f.get('deadline') || ''))
    if (isTemplatePoll({ question } as Poll)) { setError('Choose a specific trip decision to vote on.'); return }
    if (!question || options.length < 2 || !Number.isFinite(deadline.getTime()) || deadline.getTime() <= Date.now()) { setError('Enter a question, two different options, and a future deadline.'); return }
    const day = String(f.get('day') || '')
    save({ id: uid(), question, kind: 'activity', day: day === '' ? undefined : Number(day), time: String(f.get('time') || '') || undefined, options: options.map(label => ({ label, votes: 0 })), deadline: deadline.toISOString(), multiple: f.has('multiple'), anonymous: f.has('anonymous'), reveal: f.has('reveal') })
  }}>
    <label>Question<input name="question" required maxLength={140} placeholder="Where should we stay?" /></label>
    <label>Options, one per line<textarea name="options" rows={4} required maxLength={900} placeholder={'Option 1\nOption 2'} /></label>
    <div className="form-grid"><label>Applies to day<select name="day" aria-label="Applies to day"><option value="">Whole trip</option>{Array.from({ length: trip.length }, (_, index) => <option key={index} value={index}>{dayName(trip, index)}</option>)}</select></label><label>Local time<input name="time" type="time" /></label></div>
    <label>Deadline<input type="datetime-local" name="deadline" required /></label>
    <label className="checkbox"><input type="checkbox" name="multiple" /> Allow multiple choices</label>
    <label className="checkbox"><input type="checkbox" name="anonymous" /> Anonymous ballot</label>
    <label className="checkbox"><input type="checkbox" name="reveal" /> Hide counts until the vote closes</label>
    {error && <p className="form-error" role="alert">{error}</p>}<button className="primary">Create vote</button>
  </form>
}
