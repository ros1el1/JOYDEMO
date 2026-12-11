import { MapPin } from 'lucide-react'
import { photoPath } from './paths'

export type StoryPhoto = { src: string; place: string; caption?: string }
const tileSizes = [274, 202, 208, 279, 234, 228]

function tileLayout(count: number) {
  const single = count === 1
  const columnWidths = single ? [464] : [222, 222]
  const offsets = [0, 0]
  const tiles = Array.from({ length: count }, (_, index) => {
    const column = index % 2
    const height = single ? 450 : count <= 2 ? 270 : tileSizes[index]
    const tile = { x: column * 242, y: offsets[column], width: columnWidths[column], height }
    offsets[column] += height + 51
    return tile
  })
  return { tiles, height: Math.max(...offsets) - 12 }
}

export function TravelStory({ title, subtitle, photos, stamps = false, captions = false }: { title: string; subtitle: string; photos: StoryPhoto[]; stamps?: boolean; captions?: boolean }) {
  const visible = photos.slice(0, 6)
  const { tiles, height } = tileLayout(visible.length)
  return <section className={'travel-story' + (stamps ? ' travel-stamps' : '')} aria-label={stamps ? 'Stamp book' : 'Photo story'}>
    <header><h2>{title}</h2><p>{subtitle}</p></header>
    <div className="travel-story-tiles" style={{ aspectRatio: '464 / ' + height }}>
      {visible.map((photo, index) => {
        const tile = tiles[index]
        return <figure key={photo.src + index} style={{ left: tile.x / 4.64 + '%', top: tile.y / height * 100 + '%', width: tile.width / 4.64 + '%' }}>
          <img src={photoPath(photo.src)} alt={photo.caption || photo.place} style={{ aspectRatio: tile.width + ' / ' + tile.height }} />
          <figcaption><MapPin aria-hidden="true" size={13} /><span>{photo.place}{captions && photo.caption ? ' · ' + photo.caption : ''}</span></figcaption>
        </figure>
      })}
    </div>
  </section>
}

export async function shareTravelStory(title: string, subtitle: string, photos: StoryPhoto[], filename: string, stamps = false) {
  const visible = photos.slice(0, 6)
  const [pictures] = await Promise.all([
    Promise.all(visible.map(async photo => {
      const element = new Image()
      element.src = photoPath(photo.src)
      await element.decode()
      return element
    })),
    document.fonts.load('70px "Crimson Text"'),
    document.fonts.load('36px "Hanken Grotesk Variable"'),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1920
  const ctx = canvas.getContext('2d')
  if (!ctx || !pictures.length) throw new Error('No photos to share')
  ctx.fillStyle = stamps ? '#f7efe1' : '#edeaf3'
  ctx.fillRect(0, 0, 1080, 1920)
  ctx.fillStyle = '#1f2b25'
  ctx.font = '100px "Crimson Text", serif'
  ctx.fillText(title, 57, 133, 965)
  ctx.fillStyle = '#5f6b62'
  ctx.font = '39px "Hanken Grotesk Variable", sans-serif'
  ctx.fillText(subtitle, 60, 197, 960)
  const { tiles, height } = tileLayout(visible.length)
  const sx = 968 / 464
  const sy = Math.min(sx, 1605 / height)
  pictures.forEach((image, index) => {
    const tile = tiles[index]
    const x = 56 + tile.x * sx
    const y = 246 + tile.y * sy
    const w = tile.width * sx
    const h = tile.height * sy
    const scale = Math.max(w / image.width, h / image.height)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 34)
    ctx.clip()
    ctx.drawImage(image, x + (w - image.width * scale) / 2, y + (h - image.height * scale) / 2, image.width * scale, image.height * scale)
    ctx.restore()
    if (stamps) {
      ctx.save(); ctx.strokeStyle = '#ae8461'; ctx.lineWidth = 4; ctx.setLineDash([4, 9])
      ctx.beginPath(); ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 39); ctx.stroke(); ctx.restore()
    }
    const labelY = y + h + Math.min(43, 26 * sy)
    ctx.fillStyle = '#ad4868'
    ctx.beginPath()
    ctx.arc(x + 10, labelY - 12, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(x + 4, labelY - 8)
    ctx.lineTo(x + 10, labelY + 3)
    ctx.lineTo(x + 16, labelY - 8)
    ctx.fill()
    ctx.fillStyle = '#1f2b25'
    ctx.font = '33px "Hanken Grotesk Variable", sans-serif'
    ctx.fillText(visible[index].place, x + 29, labelY, w - 29)
  })
  return shareCanvas(canvas, filename)
}

export async function shareTravelHighlights(title: string, subtitle: string, highlights: { title: string; detail: string }[], options?: {
  filename: string; map?: HTMLCanvasElement; seats?: { initials: string; name: string; photo?: string }[];
}) {
  await Promise.all([document.fonts.load('70px "Crimson Text"'), document.fonts.load('42px "Hanken Grotesk Variable"')])
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1920
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not export the story')
  ctx.fillStyle = '#edeaf3'
  ctx.fillRect(0, 0, 1080, 1920)
  ctx.fillStyle = '#1f2b25'
  ctx.font = '103px "Crimson Text", serif'
  ctx.fillText(title, 57, 140, 965)
  ctx.fillStyle = '#5f6b62'
  ctx.font = '36px "Hanken Grotesk Variable", sans-serif'
  ctx.fillText(subtitle, 60, 208, 960)
  let top = 255
  if (options?.map) {
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.roundRect(56, top, 968, 420, 31); ctx.fill()
    ctx.drawImage(options.map, 81, top + 35, 918, 352)
    top += 445
  }
  if (options?.seats) {
    ctx.fillStyle = '#e1e9df'
    ctx.beginPath(); ctx.roundRect(150, top, 780, 1510, [250, 250, 85, 85]); ctx.fill()
    ctx.fillStyle = '#496858'
    ctx.beginPath(); ctx.roundRect(397, top + 88, 286, 30, 15); ctx.fill()
    const shown = options.seats.slice(0, 12)
    const avatars = await Promise.all(shown.map(async seat => {
      if (!seat.photo?.startsWith('data:image/')) return undefined
      const image = new Image()
      image.src = seat.photo
      return image.decode().then(() => image, () => undefined)
    }))
    shown.forEach((seat, index) => {
      const x = index % 2 === 0 ? 340 : 740
      const y = top + 210 + Math.floor(index / 2) * 210
      ctx.fillStyle = '#fff'
      ctx.beginPath(); ctx.roundRect(x - 145, y - 51, 290, 186, 28); ctx.fill()
      ctx.fillStyle = '#587a65'
      ctx.beginPath(); ctx.arc(x, y + 8, 43, 0, Math.PI * 2); ctx.fill()
      ctx.textAlign = 'center'
      ctx.fillStyle = '#fff'; ctx.font = '30px "Hanken Grotesk Variable", sans-serif'
      const avatar = avatars[index]
      if (avatar) {
        const size = Math.min(avatar.width, avatar.height)
        ctx.save()
        ctx.beginPath(); ctx.arc(x, y + 8, 43, 0, Math.PI * 2); ctx.clip()
        ctx.drawImage(avatar, (avatar.width - size) / 2, (avatar.height - size) / 2, size, size, x - 43, y - 35, 86, 86)
        ctx.restore()
      } else {
        ctx.fillText(seat.initials, x, y + 19, 80)
      }
      ctx.fillStyle = '#1f2b25'; ctx.font = '35px "Hanken Grotesk Variable", sans-serif'
      ctx.fillText(seat.name, x, y + 100, 260)
    })
    if (!shown.length) {
      ctx.textAlign = 'center'
      ctx.fillStyle = '#5f6b62'; ctx.font = '37px "Hanken Grotesk Variable", sans-serif'
      ctx.fillText('Your travel buddies will appear here.', 540, top + 240, 700)
    }
    return shareCanvas(canvas, options.filename)
  }
  highlights.slice(0, options?.map ? 5 : 7).forEach((item, index) => {
    const y = top + index * 221
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.roundRect(56, y, 968, 192, 31); ctx.fill()
    ctx.fillStyle = '#1f2b25'
    ctx.font = '60px "Crimson Text", serif'
    ctx.fillText(item.title, 92, y + 83, 895)
    ctx.fillStyle = '#5f6b62'
    ctx.font = '36px "Hanken Grotesk Variable", sans-serif'
    ctx.fillText(item.detail, 94, y + 140, 880)
  })
  return shareCanvas(canvas, options?.filename || 'joliday-story.png')
}

async function shareCanvas(canvas: HTMLCanvasElement, filename: string) {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
  if (!blob) throw new Error('Could not export the story')
  const file = new File([blob], filename, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return false }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return false }
  }
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
