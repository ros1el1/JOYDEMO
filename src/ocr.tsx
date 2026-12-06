import { useState } from 'react'
import { appPath } from './paths'

export function ReadConfirmation({ onRead }: { onRead: (text: string) => void | boolean }) {
  const [status, setStatus] = useState('')
  const [reading, setReading] = useState(false)
  async function read(file: File) {
    if (!/^image\/(png|jpe?g|webp|bmp|gif)$/.test(file.type) || file.size > 12_000_000) {
      setStatus('Choose a PNG, JPEG, WebP, BMP or GIF under 12 MB.'); return
    }
    setReading(true)
    setStatus('Reading confirmation…')
    try {
      const { createWorker } = await import('tesseract.js')
      const root = new URL(appPath('/assets/ocr/'), location.origin)
      const worker = await createWorker('eng', 1, {
        workerPath: new URL('worker.min.js', root).href,
        corePath: new URL('tesseract-core-lstm.wasm.js', root).href,
        langPath: root.href,
        workerBlobURL: false,
        cacheMethod: 'none',
      })
      try {
        const bitmap = await createImageBitmap(file)
        const canvas = document.createElement('canvas')
        const scale = Math.min(2.4, Math.max(1, 1100 / bitmap.width), Math.sqrt(7_000_000 / (bitmap.width * bitmap.height)))
        canvas.width = Math.round(bitmap.width * scale)
        canvas.height = Math.round(bitmap.height * scale)
        const context = canvas.getContext('2d')
        context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
        bitmap.close()
        const { data } = await worker.recognize(context ? canvas : file)
        if (!data.text.trim()) throw new Error('No text found')
        setStatus(onRead(data.text) === false
          ? 'No booking fields found. Try a clearer screenshot or enter the details below.'
          : 'Review the filled fields before saving.')
      } finally {
        await worker.terminate()
      }
    } catch {
      setStatus('Couldn’t read the image. Try a clearer screenshot or enter the details below.')
    } finally {
      setReading(false)
    }
  }
  return <div className="stack">
    <label>Read confirmation screenshot<input type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" disabled={reading} onChange={event => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (file) void read(file)
    }} /></label>
    <small role="status">{status || 'The image is read on this device.'}</small>
  </div>
}

export function fieldFromText(text: string, label: RegExp) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const index = lines.findIndex(line => label.test(line))
  if (index < 0) return ''
  const line = lines[index]
  const match = label.exec(line)
  return (line.slice(match?.[0].length ?? 0).replace(/^\s*[:–—-]?\s*/, '') || lines[index + 1] || '').slice(0, 200)
}

export function toTime(text: string) {
  const match = /\b(\d{1,2})[:.](\d{2})\s*(AM|PM)?\b/i.exec(text)
  if (!match) return ''
  let hour = Number(match[1])
  const minute = Number(match[2])
  if (minute > 59 || hour > 23 || (match[3] && (hour > 12 || hour < 1))) return ''
  if (match[3]) hour = hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0)
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0')
}
