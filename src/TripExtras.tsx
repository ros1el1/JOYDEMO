import { useState } from 'react'
import { Camera, ImagePlus, Music2 } from 'lucide-react'
import { uid, type TripPhoto } from './data'
import { type PlannerProps } from './Planner'
import { External, readPhoto } from './ui'
import { photoPath } from './paths'

function spotifyUrl(value?: string) {
  const token = value?.trim().match(/^spotify:playlist:([a-z0-9]+)$/i)
  if (token) return 'https://open.spotify.com/playlist/' + token[1]
  try {
    const url = new URL(value?.trim() || '')
    if (url.protocol !== 'https:' || url.hostname !== 'open.spotify.com') return
    const playlist = url.pathname.match(/^\/(?:intl-[a-z-]+\/)?playlist\/([a-z0-9]+)\/?$/i)
    return playlist ? 'https://open.spotify.com/playlist/' + playlist[1] : undefined
  } catch { return undefined }
}

export function Playlist({ trip, open, change, notify, canEdit = true }: PlannerProps) {
  const url = spotifyUrl(trip.playlist)
  return <div className="card compact stack">
    <div className="icon-tile mint"><Music2 size={20} /></div><h2>Trip playlist</h2>
    {url ? <External className="primary left" href={url}>Open in Spotify</External> : <p className="muted">Add a Spotify playlist for the trip.</p>}
    {canEdit && <button className="btn-outline left" onClick={() => open(url ? 'Change Spotify playlist' : 'Add Spotify playlist', close =>
      <PlaylistForm initial={url || ''} save={playlist => { change(current => ({ ...current, playlist })); close(); notify('Playlist saved.') }} />
    )}>{url ? 'Change playlist' : 'Add playlist'}</button>}
    {canEdit && url && <button className="text-button left" onClick={() => { change(current => ({ ...current, playlist: undefined })); notify('Playlist removed.') }}>Remove playlist</button>}
  </div>
}

function PlaylistForm({ initial, save }: { initial: string; save: (url: string) => void }) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const url = spotifyUrl(value)
    if (!url) { setError('Paste a Spotify playlist link.'); return }
    save(url)
  }}><label>Spotify playlist link<input value={value} onChange={event => setValue(event.target.value)} required /></label>
    {error && <p className="form-error" role="alert">{error}</p>}<button className="primary">Save playlist</button>
  </form>
}

export function PhotoBoard({ trip, change, open, notify, go }: PlannerProps) {
  const [uploading, setUploading] = useState(false)
  const capacity = Math.max(0, 5 - (trip.photos?.length || 0))
  async function upload(files: File[]) {
    if (!capacity || !files.length) return
    setUploading(true)
    try {
      const uploaded = await Promise.allSettled(files.slice(0, capacity).map(async file => ({ id: uid(), src: await readPhoto(file), caption: '' } satisfies TripPhoto)))
      const photos = uploaded.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
      if (photos.length) change(current => ({ ...current, photos: [...(current.photos || []), ...photos].slice(0, 5) }))
      const failed = uploaded.find(result => result.status === 'rejected')
      if (failed?.status === 'rejected') notify(photos.length ? 'Some photos couldn’t be added.' : failed.reason instanceof Error ? failed.reason.message : 'Couldn’t upload the photos.')
      else notify(files.length > capacity ? 'Added the first ' + capacity + ' photos. The board is full.' : 'Photos added.')
    } finally { setUploading(false) }
  }
  return <div className="stack">
    <div className="card compact stack"><h2>Favorite trip photos</h2><p className="muted">Add up to five photos. They’ll appear in this trip’s recap and your travel rewind.</p>
      <span>{trip.photos?.length || 0} of 5 photos</span>
      {!!trip.photos?.length && <button className="text-button left" onClick={() => go('/trip/' + trip.id + '/recap')}>View trip recap</button>}
      {!!capacity && <label className="btn-outline file-button left"><Camera size={17} /> {uploading ? 'Uploading…' : 'Upload photos'}<input type="file" accept="image/*" multiple disabled={uploading} onChange={event => {
        const files = Array.from(event.currentTarget.files || [])
        event.currentTarget.value = ''
        void upload(files)
      }} /></label>}
    </div>
    {!trip.photos?.length && <div className="card empty"><ImagePlus /><h3>No trip photos yet</h3></div>}
    <div className="recap-grid">{trip.photos?.map((photo, index) => <article className="card pin-card" key={photo.id}>
      <img src={photoPath(photo.src)} alt={photo.caption || 'Trip photo ' + (index + 1)} />
      <div className="compact stack">{photo.caption && <p>{photo.caption}</p>}
        {photo.place && <small>{photo.place}</small>}
        <button className="text-button left" onClick={() => open('Photo details', close => <form className="form-stack" onSubmit={event => {
          event.preventDefault()
          const details = new FormData(event.currentTarget)
          const caption = String(details.get('caption') || '').trim()
          const place = String(details.get('place') || '').trim()
          change(current => ({ ...current, photos: current.photos?.map(entry => entry.id === photo.id ? { ...entry, caption, place } : entry) }))
          close(); notify('Photo details saved.')
        }}><label>Caption<input name="caption" defaultValue={photo.caption} maxLength={220} /></label>
          <label>Photo location<input name="place" defaultValue={photo.place} placeholder={trip.destination || 'City or region'} maxLength={100} /></label>
          <button className="primary">Save caption</button></form>)}>{photo.caption ? 'Edit caption' : 'Add caption'}</button>
        <button className="text-button left" onClick={() => {
          change(current => ({ ...current, photos: current.photos?.filter(entry => entry.id !== photo.id) }))
          notify('Photo removed.', () => change(current => current.photos?.some(entry => entry.id === photo.id) ? current : {
            ...current, photos: [...(current.photos || []).slice(0, index), photo, ...(current.photos || []).slice(index)].slice(0, 5),
          }))
        }}>Remove photo</button>
      </div>
    </article>)}</div>
  </div>
}
