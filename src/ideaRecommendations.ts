import { cloud } from './cloud'
import type { LinkRecommendation } from './data'

export const aiIdeasEnabled = !!cloud && import.meta.env.VITE_ENABLE_AI_IDEAS === 'true'
const videoTypes = ['video/mp4', 'video/quicktime', 'video/webm']
const tape = (clip: File) => new Promise<{ mimeType: string; data: string }>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve({ mimeType: clip.type, data: String(reader.result).split(',')[1] || '' })
  reader.onerror = () => reject(new Error('Couldn’t read the clip.'))
  reader.readAsDataURL(clip)
})

export function recommendationsFromText(text: string): LinkRecommendation[] {
  const lines = text.split(/\n|;|(?=\s+\d+[.)]\s)|(?=📍)/)
  return lines.flatMap(line => {
    const title = line.replace(/^\s*(?:[-•*]|\d+[.)]|📍)?\s*/, '')
      .replace(/^day\s+\d+\s*(?:[:–—-]\s*|$)/i, '').replace(/\s+#.*$/, '').trim()
    if (!title || title.length > 110 || /^(?:https?:|@|#)|\b(?:itinerary|travel guide|follow me|link in bio)\b/i.test(title)) return []
    const evening = /\b(dinner|cocktails?)\b/i.test(title)
    const food = evening || /\b(coffee|breakfast|brunch|lunch|restaurant|caf[eé]|food|pizza|bakery)\b/i.test(title)
    return [{ title, kind: food ? 'Food' : 'Sightseeing', block: evening ? 'Evening' as const : food ? 'Midday' as const : 'Afternoon' as const }]
  }).slice(0, 12)
}

async function captionFromLink(input: string) {
  const source = new URL(input)
  if (!/(^|\.)tiktok\.com$/i.test(source.hostname)) return []
  const endpoint = new URL('https://www.tiktok.com/oembed')
  endpoint.searchParams.set('url', input)
  try {
    const result = await fetch(endpoint, { signal: AbortSignal.timeout(4000) })
    if (!result.ok) return []
    const { title } = await result.json()
    return typeof title === 'string' && /📍|\d+[.)]\s|\n/.test(title) ? recommendationsFromText(title) : []
  } catch { return [] }
}

export async function extractRecommendations({ url, notes, clip, destination }: {
  url?: string; notes?: string; clip?: File; destination: string
}): Promise<LinkRecommendation[]> {
  if (cloud && aiIdeasEnabled) {
    if (clip && (!videoTypes.includes(clip.type) || clip.size > 3_000_000)) throw new Error('Choose an MP4, MOV, or WebM clip under 3 MB.')
    const result = await cloud.functions.invoke<{ recommendations: LinkRecommendation[] }>('idea-recommendations', {
      body: { url, notes, video: clip ? await tape(clip) : undefined, destination },
    })
    if (result.error) {
      const body = await result.error.context?.json?.().catch(() => null)
      throw new Error(body?.error || 'Couldn’t read the source. Try pasting a caption or transcript.')
    }
    return result.data?.recommendations || []
  }
  return notes ? recommendationsFromText(notes) : url ? captionFromLink(url) : []
}

export async function generateTripRecommendations(destination: string, notes: string) {
  if (!cloud || !aiIdeasEnabled) return []
  const result = await cloud.functions.invoke<{ recommendations: LinkRecommendation[] }>('idea-recommendations', {
    body: { mode: 'recommend', destination, notes },
  })
  if (result.error) throw new Error('Couldn’t load recommendations. Try again in a moment.')
  return result.data?.recommendations || []
}
