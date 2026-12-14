import { templates, tripTypes, vibes, type Template, type Trip } from './data'
import { normalizeLocation } from './locations'

type Drive = { homes: string[]; duration: string }
const travelInfo: Record<string, { types: string[]; drives?: Drive[] }> = {
  fredericksburg: { types: ['Friends', 'Couples', 'Celebration'], drives: [
    { homes: ['austin'], duration: '1½–2 hours' }, { homes: ['san antonio'], duration: '1–1½ hours' }, { homes: ['houston'], duration: '4–5 hours' },
  ] },
  catskills: { types: ['Friends', 'Couples', 'Family', 'Celebration'], drives: [{ homes: ['new york', 'nyc'], duration: '2–3 hours' }] },
  newport: { types: ['Friends', 'Couples', 'Family', 'Celebration'], drives: [
    { homes: ['boston'], duration: '1½–2 hours' }, { homes: ['new york', 'nyc'], duration: '3½–5 hours' }, { homes: ['providence'], duration: '¾–1 hour' },
  ] },
  'joshua-tree': { types: ['Friends', 'Couples', 'Family', 'Celebration'], drives: [
    { homes: ['los angeles'], duration: '2½–3½ hours' }, { homes: ['san diego'], duration: '2½–3½ hours' }, { homes: ['palm springs'], duration: '45–75 minutes' },
  ] },
  guatemala: { types: ['Friends', 'Couples'] }, 'guatemala-2027': { types: ['Friends'] }, lisbon: { types: ['Solo', 'Couples', 'Friends'] },
  'new-york': { types: ['Friends', 'Celebration', 'Solo', 'Work + play'] }, singapore: { types: ['Family', 'Solo', 'Friends'] },
  phuket: { types: ['Couples', 'Friends', 'Celebration', 'Family'] }, bali: { types: ['Couples', 'Solo', 'Friends'] },
  'los-angeles': { types: ['Friends', 'Celebration', 'Family'] }, venice: { types: ['Couples', 'Solo', 'Family'] },
}
export const exploreVibes = [...vibes, ...tripTypes.filter(type => type !== 'TBD')]
export const tagsFor = (template: Template) => [...template.tags, ...(travelInfo[template.id]?.types || [])]
export function driveFrom(template: Template, city: string) {
  const origin = normalizeLocation(city.split(',')[0])
  return travelInfo[template.id]?.drives?.find(drive => drive.homes.includes(origin))?.duration
}
const origins = [...new Set(Object.values(travelInfo).flatMap(entry => entry.drives?.flatMap(drive => drive.homes) || []))]
const terms: [RegExp, string][] = [
  [/bachelorette|birthday|bachelor|celebrat|girls.? trip|hen party/, 'Celebration'],
  [/\bfriends?\b|\bgirls\b|\bgroup\b/, 'Friends'], [/\bcouples?\b|honeymoon|date night/, 'Couples'],
  [/\bfamily\b|\bkids?\b|\bchildren\b/, 'Family'], [/\bsolo\b|\balone\b/, 'Solo'],
  [/beach|coast|swimming/, 'Beach'], [/adventure|rafting|trek/, 'Adventure'],
  [/hiking|outdoors|nature|park/, 'Outdoors'], [/spa|wellness|relax|retreat/, 'Wellness'],
  [/food|wine|restaurant|dining|coffee|foodie/, 'Food'], [/museum|history|culture|art/, 'Culture'],
  [/nightlife|clubbing|dance|partying/, 'Nightlife'], [/shopping|boutiques/, 'Shopping'],
]
const wordNumbers: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }
const generic = /^(?:best|trip|trips|ideas|for|a|an|the|near|with|and|or|my|want|to|go|visit|from|what|where|in|day|days|one|two|three|four|five|six|seven|weekend|week|long|daytrip|roadtrips?|driv(?:e|ing)|getaways?|quick|vacation|i|me|can|around|under|less|than|bachelorette|budget)$/i

export function rankedTrips({ query, selected, city, styles, history, trending }: {
  query: string; selected: string[]; city: string; styles: string[]; history: Trip[]; trending: boolean
}) {
  const input = normalizeLocation(query).replace(/[-–]/g, ' ')
  const dayText = /\b(\d{1,2}|one|two|three|four|five|six|seven)\s+days?\b/.exec(input)?.[1]
  const days = dayText ? wordNumbers[dayText] || Number(dayText) : /\blong weekend\b/.test(input) ? 3 : /\bweekend\b/.test(input) ? 2 : /\bweek\b/.test(input) ? 7 : undefined
  const road = /\broad\s?trips?\b|\bdriv(?:e|ing)\b/.test(input)
  const explicitOrigin = origins.find(name => new RegExp('\\b(?:from|near) ' + name + '\\b').test(input))
  const origin = explicitOrigin || city
  const request = explicitOrigin ? input.replace(new RegExp('\\b(?:from|near) ' + explicitOrigin + '\\b'), '') : input
  const intents = terms.filter(([pattern]) => pattern.test(input)).map(([, tag]) => tag)
  const keywords = request.split(/\s+/).filter(word => (/\p{L}/u.test(word) || /^(?:19|20)\d{2}$/.test(word)) && !generic.test(word))
  const signal = history.flatMap(trip => trip.tags)
  const results = templates.flatMap(template => {
    const tags = tagsFor(template)
    if (selected.length && !selected.some(tag => tags.includes(tag))) return []
    if (road && !travelInfo[template.id]?.drives?.length) return []
    const nearby = !!driveFrom(template, origin)
    if (explicitOrigin && road && !nearby) return []
    if (explicitOrigin && (explicitOrigin === 'nyc' ? template.id === 'new-york' : normalizeLocation(template.destination.split(',')[0]) === explicitOrigin)) return []
    if (days && Math.abs(template.length - days) > (days >= 5 ? 2 : 1)) return []
    const text = normalizeLocation([template.title, template.destination, template.summary, tags.join(' ')].join(' '))
    const tagMatches = intents.filter(tag => tags.includes(tag)).length
    const words = keywords.filter(word => text.includes(word)).length
    if (input && !days && !road && !tagMatches && !words) return []
    if (intents.length && !tagMatches && !words && !road) return []
    const relevance = tagMatches * 12 + words * 5 + (days ? (1 - Math.abs(template.length - days)) * 5 : 0)
    const personal = tags.filter(tag => styles.includes(tag)).length + tags.filter(tag => signal.includes(tag)).length
    const close = nearby ? (explicitOrigin ? 22 : road || trending ? 14 : 2) : 0
    return [{ template, rank: relevance + personal + close }]
  }).sort((a, b) => b.rank - a.rank)
  return { results: results.map(entry => entry.template), origin }
}
