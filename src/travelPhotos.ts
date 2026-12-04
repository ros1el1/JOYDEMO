const photo = (name: string) => '/images/' + name + '.webp'

export const recapDestinations = [
  { key: 'singapore', place: 'Singapore', photo: photo('recap-singapore'), tags: ['Culture', 'Food'], activities: ['Walk under the Cloud Forest waterfall', 'Eat at Maxwell Food Centre', 'Visit the National Gallery Singapore', 'Explore Kampong Glam'] },
  { key: 'phuket', place: 'Phuket, Thailand', photo: photo('recap-phuket'), tags: ['Beach', 'Food'], activities: ['Spend a morning at Kata Beach', 'Walk through Old Phuket Town', 'Visit Wat Chalong', 'Try local dishes at a night market'] },
  { key: 'bali', place: 'Bali, Indonesia', photo: photo('recap-bali'), tags: ['Adventure', 'Wellness'], activities: ['Book a guided Mount Batur sunrise walk', 'Visit the Tegalalang rice terraces', 'Explore Ubud’s art markets', 'Spend an afternoon at a spa'] },
  { key: 'new-york', place: 'New York City, New York', photo: photo('recap-new-york'), tags: ['City', 'Food'], activities: [] },
  { key: 'los-angeles', place: 'Los Angeles, California', photo: photo('recap-los-angeles'), tags: ['Food', 'City'], activities: ['Find a coffee spot in Koreatown', 'Visit the Getty Center', 'Walk through Grand Central Market', 'Catch sunset at Griffith Observatory'] },
  { key: 'venice', place: 'Venice, Italy', photo: photo('recap-venice'), tags: ['Culture', 'Romantic'], activities: ['Cross the Rialto Bridge early', 'Visit the Doge’s Palace', 'Walk through Dorsoduro', 'Take a vaporetto along the Grand Canal'] },
]

export const hillCountry = ['fredericksburg-main', 'fredericksburg-vineyard', 'fredericksburg-rock', 'fredericksburg-table'].map(photo)
const vibes = {
  outdoors: photo('vibe-outdoors'), food: photo('vibe-food'), nightlife: photo('vibe-nightlife'), beach: photo('vibe-beach'),
  culture: photo('vibe-culture'), city: photo('vibe-city'), wellness: photo('vibe-wellness'), family: photo('vibe-family'),
}
const destinations: [RegExp, string[]][] = [
  [/\bfredericksburg\b(?!.*\bvirginia\b|.*\bva\b|.*\bpennsylvania\b|.*\bpa\b)/i, hillCountry],
  [/guatemala|antigua|atitl[aá]n/i, [photo('guatemala'), photo('atitlan')]],
  [/portugal|lisbon/i, [photo('lisbon')]],
  [/\baustin\b/i, [photo('austin')]],
  ...recapDestinations.map((entry): [RegExp, string[]] => [new RegExp(entry.key.replaceAll('-', ' ') + (entry.key === 'new-york' ? '|\\bnyc\\b' : ''), 'i'), [entry.photo]]),
]
export const travelPhotoPaths = new Set([...destinations.flatMap(([, photos]) => photos), ...Object.values(vibes)])
const moods: [RegExp, keyof typeof vibes][] = [
  [/outdoor|adventure|hiking|sports/, 'outdoors'], [/food|shopping|wine/, 'food'], [/nightlife|festiv|music|celebration|girls/, 'nightlife'],
  [/beach|island|coast/, 'beach'], [/culture|heritage|sightseeing|romantic/, 'culture'],
  [/city|fashion|work/, 'city'], [/wellness|chill|relax|solo|couples/, 'wellness'], [/family|picnic/, 'family'],
]
export function travelCovers(destination: string, tags: string[] = [], type = '') {
  const byPlace = destinations.find(([match]) => match.test(destination))?.[1] || []
  const context = [destination, ...tags, type].join(' ').toLowerCase()
  const byMood = moods.filter(([match]) => match.test(context)).map(([, mood]) => vibes[mood])
  return [...new Set([byPlace[0], ...byMood, ...byPlace.slice(1), vibes.culture, vibes.outdoors, vibes.food, vibes.city].filter(Boolean))]
}
