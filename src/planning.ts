import { dayBlocks, templates, uid, type Activity, type Block, type PackingItem, type Trip } from './data'

const normalize = (value: string) => value.trim().toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z\d]+/g, ' ').trim()

export function highestEstimate(value?: string) {
  const text = value?.trim()
  if (!text) return undefined
  if (/^free(?:\b|$)/i.test(text)) return 0
  const amounts = text.match(/\d[\d,]*(?:\.\d+)?/g)?.map(amount => Number(amount.replaceAll(',', '')))
  return amounts?.length ? Math.max(...amounts) : undefined
}

export function budgetSummary(trip: Trip, privateMaximum?: string, groupMaximum?: number | null) {
  const scheduled = trip.items.filter(item => item.day >= 0)
  const estimates = scheduled.map(item => highestEstimate(item.price))
  const activities = estimates.reduce<number>((sum, price) => sum + (price ?? 0), 0)
  const flights = highestEstimate(trip.flightBudget)
  const privateLimit = privateMaximum?.trim() ? Number(privateMaximum) : undefined
  const limits = [privateLimit, groupMaximum].filter((amount): amount is number => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0)
  const total = activities + (flights ?? 0)
  const limit = limits.length ? Math.min(...limits) : undefined
  return { activities, flights, total, limit, remaining: limit === undefined ? undefined : limit - total,
    unpriced: estimates.filter(price => price === undefined).length, priced: estimates.filter(price => price !== undefined).length }
}

export function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)
}

export function starterItinerary(trip: Trip, budget?: string): Activity[] {
  if (!trip.destination.trim()) return []
  const destination = normalize(trip.destination)
  const template = templates.find(entry => {
    if (entry.sample) return false
    const city = normalize(entry.destination.split(',')[0])
    if (entry.id === 'fredericksburg' && /\b(virginia|va|pennsylvania|pa)\b/.test(destination)) return false
    return (' ' + destination + ' ').includes(' ' + city + ' ') || (entry.id === 'new-york' && /\bnyc\b/.test(destination))
  })
  const context = normalize([trip.destination, trip.type, ...trip.tags].join(' '))
  let remaining = budgetSummary(trip, budget).remaining
  const draft = (day: number, block: Block, title: string, kind: string, free = false): Activity => ({
    id: uid(), title, day, block, kind, draft: true, area: trip.destination, price: free ? 'Free' : undefined,
    notes: 'Suggested starting point. Choose a place and check hours and prices before booking.',
  })
  const initial: Activity[] = []
  for (const item of template?.items || []) {
    if (item.day < 0 || item.day >= trip.length) continue
    const price = highestEstimate(item.price)
    if (remaining !== undefined && price !== undefined && price > Math.max(0, remaining)) continue
    initial.push({ ...item, id: uid(), draft: true })
    if (remaining !== undefined) remaining -= price ?? 0
  }
  const occupied = (day: number, block: Block) => initial.some(item => item.day === day && item.block === block)
  for (let day = 0; day < trip.length; day++) {
    const first = day === 0
    const last = day === trip.length - 1 && !first
    if (!initial.some(item => item.day === day)) {
      const outdoor = /beach|hiking|outdoor|adventure|lake|park/.test(context)
      const morning = first ? 'Arrival and getting settled' : last ? 'Check out and depart' : outdoor ? 'Pick an outdoor walk or viewpoint' : 'Explore a neighborhood on foot'
      initial.push(draft(day, 'Morning', morning, first || last ? 'Travel' : 'Outdoors', !first && !last))
    }
    if (last || initial.filter(item => item.day === day).length >= 2) continue
    const block = occupied(day, 'Afternoon') ? 'Evening' : 'Afternoon'
    if (!occupied(day, block)) {
      initial.push(remaining !== undefined && remaining <= 0
        ? draft(day, block, 'Find a free local sight', 'Culture', true)
        : draft(day, block, first ? 'Find a local spot for dinner' : 'Pick a local market or cultural stop', first ? 'Food' : 'Culture'))
    }
  }
  return initial
}

export function placeIdea(trip: Trip, idea: Activity): { day: number; block: Block; replaces?: string } | undefined {
  const scheduled = trip.items.filter(item => item.day >= 0 && item.id !== idea.id)
  const blocks = idea.time ? [idea.block] : [idea.block, ...dayBlocks.filter(block => block !== idea.block)]
  const slots = blocks.flatMap(block => Array.from({ length: trip.length }, (_, day) => ({ day, block })))
  const bySlot = new Map<string, Activity[]>()
  for (const item of scheduled) {
    const key = item.day + ':' + item.block
    const entries = bySlot.get(key)
    if (entries) entries.push(item)
    else bySlot.set(key, [item])
  }
  const matching = (slot: { day: number; block: Block }) => bySlot.get(slot.day + ':' + slot.block) || []
  const preferred = slots.filter(slot => slot.block === idea.block)
  const isReplaceable = (item: Activity) => item.draft && !item.booked && !item.confirmation && !item.liked && !item.votes && !item.comments?.length
  // Fill a gap at the suggested time, then make room in a draft slot at that time, before trying a different block.
  for (const candidates of [preferred, slots]) {
    const empty = candidates.find(slot => matching(slot).length === 0)
    if (empty) return empty
    for (const slot of candidates) {
      const items = matching(slot)
      if (items.length === 1 && isReplaceable(items[0])) return { ...slot, replaces: items[0].id }
    }
  }
}

export function itineraryFromIdeas(trip: Trip, ideas: Activity[], privateMaximum?: string, groupMaximum?: number | null) {
  const summary = budgetSummary(trip, privateMaximum, groupMaximum)
  const ideasByPrice = summary.limit === undefined ? ideas : [...ideas].sort((a, b) => (highestEstimate(a.price) ?? Infinity) - (highestEstimate(b.price) ?? Infinity))
  let current = trip
  let added = 0
  let heldForBudget = 0
  for (const idea of ideasByPrice) {
    const slot = placeIdea(current, idea)
    if (!slot) continue
    const { replaces, ...schedule } = slot
    const remaining = budgetSummary(current, privateMaximum, groupMaximum).remaining
    const freed = highestEstimate(current.items.find(item => item.id === replaces)?.price) ?? 0
    const price = highestEstimate(idea.price)
    if (remaining !== undefined && price !== undefined && price > Math.max(0, remaining + freed)) { heldForBudget++; continue }
    current = { ...current, items: current.items.filter(item => item.id !== replaces).map(item => item.id === idea.id ? { ...item, ...schedule, draft: false } : item) }
    added++
  }
  return { trip: current, added, heldForBudget }
}

export function packingSection(item: PackingItem): NonNullable<PackingItem['section']> {
  return item.section ?? (/\b(outfits?|swimsuit|rain layer|warm layers)\b/i.test(item.label) ? 'outfits' : 'personal')
}

export function packingSuggestions(trip: Trip, history: Trip[]) {
  const context = normalize([trip.destination, trip.type, ...trip.tags, ...trip.items.map(item => item.kind || '')].join(' '))
  const tags = new Set(trip.tags.map(normalize))
  const relevance = (entry: Trip) => Number(!!trip.destination && normalize(entry.destination) === normalize(trip.destination)) * 4
    + Number(entry.type === trip.type) + entry.tags.filter(tag => tags.has(normalize(tag))).length
  const past = history.filter(entry => entry.id !== trip.id && entry.packing.length)
    .sort((a, b) => relevance(b) - relevance(a) || Number(b.status === 'Completed') - Number(a.status === 'Completed') || b.end.localeCompare(a.end))
  const previousItems = past.slice(0, 3).flatMap(entry => entry.packing)
  const reusable = [...new Set([...previousItems.filter(item => item.done || item.personal), ...previousItems].map(item => item.label))]
  const basics = ['ID and travel documents', 'Phone charger', 'Toiletries', 'Medications', 'Comfortable shoes']
  const typical = [
    ...(/beach|lake|swim|tulum|atitlan/.test(context) ? ['Swimsuit', 'Sunscreen', 'Dry bag'] : []),
    ...(/outdoor|adventure|hiking|trail/.test(context) ? ['Reusable water bottle', 'Daypack', 'Light rain layer'] : []),
    ...(/snow|ski|winter|cold/.test(context) ? ['Warm layers', 'Gloves', 'Insulated socks'] : []),
    ...(/work|business/.test(context) ? ['Laptop and charger', 'Headphones'] : []),
    ...(/family/.test(context) ? ['Travel snacks', 'Kids’ essentials'] : []),
    ...(trip.destination && /guatemala|portugal|mexico|thailand|singapore|france|paris|lisbon/.test(context) ? ['Passport', 'Travel adapter'] : []),
    ...(trip.length >= 5 ? ['Laundry bag'] : []),
  ]
  const hiking = /outdoor|adventure|hiking|trail/.test(context)
  const outfitCount = Math.min(3, Math.max(1, Math.ceil(trip.length / 2)))
  const outfits = [
    outfitCount + '× comfortable ' + (outfitCount === 1 ? 'outfit' : 'outfits'),
    '1× nice dinner outfit',
    '1× nice daytime outfit',
    ...(hiking ? [Math.min(2, outfitCount) + '× hiking ' + (outfitCount === 1 ? 'outfit' : 'outfits')] : []),
  ]
  const used = new Set(trip.packing.map(item => normalize(item.label)))
  return [...outfits, ...basics, ...typical, ...reusable.slice(0, 6)].flatMap((label): PackingItem[] => {
    const key = normalize(label)
    if (used.has(key)) return []
    used.add(key)
    return [{ label, done: false, personal: true, section: packingSection({ label, done: false }) }]
  })
}
