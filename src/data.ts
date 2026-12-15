import { hillCountry, recapDestinations, travelCovers } from './travelPhotos'

export type RSVP = 'confirmed' | 'in' | 'maybe' | 'invited' | 'out'
export type Status = 'Confirmed' | 'Planning' | 'Idea' | 'Completed' | 'Happening' | 'Cancelled'
export type Block = 'Morning' | 'Midday' | 'Afternoon' | 'Evening' | 'Late night'
export type Person = { id?: string; initials: string; name: string; rsvp: RSVP; city?: string; role?: string; styles?: string[]; instagram?: string; photo?: string; timezone?: string; tripCount?: number; connections?: number }
export type Activity = {
  id: string; title: string; day: number; block: Block; time?: string; area?: string; address?: string; price?: string; bookingUrl?: string; mapsUrl?: string;
  duration?: number; reservation?: 'Resy' | 'OpenTable'; notes?: string; url?: string; provider?: string; kind?: string; votes?: number; liked?: boolean;
  booked?: boolean; confirmation?: string; draft?: boolean; pinId?: string; linkKind?: 'booking' | 'map' | 'reference'; photo?: string; backups?: Omit<Activity, 'backups'>[]; comments?: string[];
}
export type Poll = {
  id: string; question: string; deadline: string; options: { label: string; detail?: string; votes: number; start?: string; end?: string }[];
  kind?: 'dates' | 'activity'; day?: number; time?: string; choice?: number; closed?: boolean; winner?: number; multiple?: boolean; anonymous?: boolean; reveal?: boolean; choices?: number[];
}
export type LinkRecommendation = { title: string; address?: string; kind?: string; block?: Block; context?: string; price?: string; duration?: number }
export type Pin = { id: string; title: string; url?: string; photo?: string; source: string; category?: 'inspo' | 'address' | 'link' | 'itinerary'; address?: string; note?: string; extracted?: LinkRecommendation[] }
export type Arrival = { id?: string; person: Person; route: string; time: string; status: string; minutes: number; mode?: 'Flight' | 'Car' | 'Train'; date?: string; origin?: string; service?: string; arrivalPoint?: string; departurePoint?: string; companions?: Person[] }
export type PackingItem = { id?: string; label: string; done: boolean; assigned?: string; personal?: boolean; section?: 'outfits' | 'personal' }
export type TripPhoto = { id: string; src: string; caption?: string; place?: string; category?: string; owner?: string }
export type Stay = { id?: string; name: string; address?: string; bookingUrl?: string; room?: string; wifi?: string; checkIn?: string; checkInDate?: string; checkInTime?: string; checkOutDate?: string; checkOutTime?: string }
export type PlanningMode = 'collaborate' | 'host'
export type TripTask = { id: string; label: string; done: boolean }
export type Trip = {
  id: string; name: string; destination: string; type: string; status: Status; start: string; end: string; length: number;
  cover: string[]; tags: string[]; people: Person[]; items: Activity[]; polls: Poll[]; pins: Pin[]; packing: PackingItem[];
  expenses: { label: string; amount: number; payer: string; split?: Record<string, number> }[]; note?: string; label?: string; icon?: string; dateLabel?: string;
  month?: number; dateShort?: string; arrivals?: Arrival[]; departures?: Arrival[]; playlist?: string; photos?: TripPhoto[]; stay?: string; flightBudget?: string; currency?: string; archived?: boolean;
  stayDetails?: Stay; stays?: Stay[]; targetMonth?: string; planningBy?: string; planningMode?: PlanningMode;
  todos?: TripTask[]; hiddenItineraryStops?: string[]; inviteSnapshotItemIds?: string[];
  availability?: Record<string, 'free' | 'maybe' | 'busy'>; inviteCode?: string; shareCode?: string;
}
export const uid = () => crypto.randomUUID()
export const profileDefault = { name: 'Joie Li', city: 'New York', since: '2023', styles: ['Early bird', 'Planner', 'Packed days', 'Adventure', 'Food'], dietary: '', accessibility: '', quiet: '', photo: '', birthday: '', bio: '', instagram: '', timezone: '', shareTravelProfile: false }
export const me: Person = { initials: 'JL', name: 'You', city: 'New York', rsvp: 'confirmed', role: 'Organizer' }
const jess: Person = { initials: 'JR', name: 'Jessica R.', rsvp: 'confirmed', city: 'New York' }
const ana: Person = { initials: 'AK', name: 'Ana K.', rsvp: 'confirmed', city: 'Denver' }
const priya: Person = { initials: 'PS', name: 'Priya S.', rsvp: 'in', city: 'Boston' }
const tessa: Person = { initials: 'TN', name: 'Tessa N.', rsvp: 'maybe', city: 'Seattle' }
const hannah: Person = { initials: 'HR', name: 'Hannah R.', rsvp: 'confirmed', city: 'Chicago' }
const daniel: Person = { initials: 'DW', name: 'Daniel W.', rsvp: 'confirmed', city: 'London' }
const jack: Person = { initials: 'JH', name: 'Jack H.', rsvp: 'in', city: 'Houston' }

export const images = {
  nyc: '/images/nyc.webp', coffee: '/images/coffee.webp', pizza: '/images/pizza.webp', guatemala: '/images/guatemala.webp',
  rooftop: '/images/rooftop.webp', atitlan: '/images/atitlan.webp', lisbon: '/images/lisbon.webp', austin: '/images/austin.webp',
}
export const cityCovers = {
  nyc: [images.nyc, images.coffee, images.pizza],
  guatemala: [images.guatemala, images.atitlan, images.coffee],
  lisbon: [images.lisbon, images.coffee, images.pizza],
  austin: [images.austin, images.coffee, images.pizza],
}
export const coverFor = travelCovers
export const isReferenceScreenshot = (path: string) => /^\/images\/guatemala-2027-/.test(path)
export function tripCover(trip: Pick<Trip, 'cover' | 'destination' | 'tags' | 'type'>) {
  const photos = trip.cover.filter(photo => !isReferenceScreenshot(photo))
  return [...photos, ...coverFor(trip.destination, trip.tags, trip.type).filter(photo => !photos.includes(photo))].slice(0, 3)
}
const option = (label: string, detail: string, votes: number) => ({ label, detail, votes })
export const lunch: Poll = { id: 'nyc-lunch', question: 'Lunch', kind: 'activity', day: 1, time: '12:30', deadline: 'Vote by 8 PM', choice: 0, options: [option('L’industrie pizza', 'West Village, $', 3), option('Chelsea Market', 'Chelsea, $$', 2)] }
const tripDefaults = {
  cover: cityCovers.nyc, tags: [], people: [me], items: [], polls: [], pins: [], packing: [], expenses: [],
  type: 'Friends', destination: '', start: '', end: '', length: 3,
}
export function blankTrip(id: string, name: string): Trip {
  return { ...tripDefaults, id, name, status: 'Idea', inviteCode: uid() }
}
const item = (id: string, title: string, day: number, block: Block, values: Partial<Activity> = {}): Activity => ({ id, title, day, block, ...values })
export const nyc: Trip = {
  ...tripDefaults, id: 'nyc', name: 'NYC girls’ trip', destination: 'New York', type: 'Friends', status: 'Confirmed', start: '2026-06-12', end: '2026-06-15', length: 4,
  tags: ['City', 'Food', 'Fashion', 'Nightlife'], people: [me, jess, ana, priya, tessa, hannah, daniel], label: 'NYC', dateLabel: 'Jun 12–15', dateShort: '12–15', month: 5,
  polls: [lunch],
  items: [
    item('hotel-nyc', 'Hotel check-in', 0, 'Afternoon', { area: 'Lower East Side', address: '180 Ludlow St, New York, NY', time: '15:00', kind: 'Stay', duration: 30, notes: 'Ask for bag storage if you arrive early. Bring your ID.', url: 'https://ludlowhotel.com/', provider: 'The Ludlow Hotel' }),
    item('coffee', 'Iced lattes and bagels', 1, 'Morning', { area: 'West Village', address: '259 Bleecker St, New York, NY', time: '09:30', price: '$', votes: 5, photo: images.coffee, kind: 'Food', duration: 60, notes: 'Casual. Expect a line around brunch.' }),
    item('soho', 'Shopping in SoHo', 1, 'Afternoon', { area: 'SoHo', address: 'Spring Street and Broadway, New York, NY', time: '14:00', price: '$$', votes: 4, duration: 120, kind: 'Shopping', notes: 'Wear comfortable shoes. Meet at the corner of Spring and Broadway.', backups: [
      item('park', 'Washington Square Park', 1, 'Afternoon', { area: '12 min walk', price: 'free', address: 'Washington Square, New York, NY', kind: 'Outdoors' }),
      item('books', 'Bookstore and café', 1, 'Afternoon', { area: '4 min walk', price: '$', address: '52 Prince St, New York, NY', kind: 'Food' }),
    ] }),
    item('roof', 'Sunset from the rooftop', 1, 'Evening', { time: '19:45', address: '230 Fifth Ave, New York, NY', area: 'Flatiron', duration: 75, photo: images.rooftop, notes: 'Bring a layer and photo ID.', url: 'https://www.230-fifth.com/', provider: '230 Fifth' }),
    item('bridge', 'Bike the Brooklyn Bridge', 2, 'Morning', { time: '07:00', area: 'Brooklyn', address: 'Brooklyn Bridge Bike Path, New York, NY', duration: 90, notes: 'Use the protected cycling lane. Bring water.' }),
    item('pizza', 'L’industrie pepperoni slices', -1, 'Midday', { area: 'West Village', address: '104 Christopher St, New York, NY', price: '$', photo: images.pizza, url: 'https://www.lindustriebk.com/', provider: 'L’industrie', duration: 45, kind: 'Food' }),
  ],
  packing: [{ label: 'Portable charger', done: true, assigned: 'Jessica' }, { label: 'Camera', done: false, assigned: 'Ana' }, { label: 'Comfortable shoes', done: false, personal: true }],
  pins: [{ id: 'p1', title: 'West Village coffee stop', photo: images.coffee, source: 'Photo' }, { id: 'p2', title: 'L’industrie pizza', photo: images.pizza, url: 'https://www.lindustriebk.com/', source: 'Web' }],
}
export const austin: Trip = {
  ...tripDefaults, id: 'austin', name: 'Austin college reunion!!', destination: 'Austin', status: 'Planning', length: 3, cover: cityCovers.austin,
  people: [me, hannah, daniel, ana, jack, priya, tessa], label: 'Austin, Dallas + 1', icon: '🤠', dateLabel: 'Dates TBD', month: 8,
  polls: [{ id: 'austin-dates', question: 'Which weekend works?', kind: 'dates', multiple: true, deadline: 'Closes Friday', options: [{ ...option('Sep 18–20', 'Friday to Sunday', 3), start: '2026-09-18', end: '2026-09-20' }, { ...option('Sep 25–27', 'Friday to Sunday', 2), start: '2026-09-25', end: '2026-09-27' }, { ...option('Oct 2–4', 'Friday to Sunday', 1), start: '2026-10-02', end: '2026-10-04' }] }],
  arrivals: [
    { person: hannah, route: 'Chicago, United 1532', time: '1:05 PM', status: 'AUS, on time', minutes: 65, mode: 'Flight', date: '2026-09-18', departurePoint: 'Chicago', arrivalPoint: 'AUS · Austin', service: 'UA1532' },
    { person: me, route: 'New York, Delta 1287', time: '4:55 PM', status: 'AUS, on time', minutes: 295, mode: 'Flight', date: '2026-09-18', departurePoint: 'New York', arrivalPoint: 'AUS · Austin', service: 'DL1287' },
    { person: daniel, route: 'London, British Airways', time: '5:05 PM', status: 'AUS, 25 min late', minutes: 305, mode: 'Flight', date: '2026-09-18', departurePoint: 'London', arrivalPoint: 'AUS · Austin' },
    { person: ana, route: 'Denver, Southwest 2210', time: '5:10 PM', status: 'AUS, on time', minutes: 310, mode: 'Flight', date: '2026-09-18', departurePoint: 'Denver', arrivalPoint: 'AUS · Austin', service: 'WN2210' },
    { person: jack, route: 'Houston, driving', time: '6:30 PM', status: 'By car', minutes: 390, mode: 'Car', date: '2026-09-18', departurePoint: 'Houston', arrivalPoint: 'Austin' },
  ],
}
export const tulum: Trip = { ...tripDefaults, id: 'tulum', name: 'Tulum birthday trip', destination: 'Tulum', type: 'Celebration', status: 'Planning', planningMode: 'host', month: 11, label: 'Tulum', dateLabel: 'Dates TBD', cover: cityCovers.guatemala, people: [{ name: 'Sam', initials: 'SA', rsvp: 'confirmed', role: 'Organizer' }] }
const past = (id: string, name: string, destination: string, month: number, dateShort: string, icon: string, start: string, end: string) => ({
  ...tripDefaults, id, name, destination, month, dateShort, icon, start, end, status: 'Completed' as const,
})
export const pastTrips = [
  { ...past('sf', 'San Francisco', 'San Francisco', 1, '13–16', '🌉', '2026-02-13', '2026-02-16'), length: 4, people: [me, jess, ana],
    cover: [images.rooftop, images.coffee, images.pizza], items: [item('sf-ferry', 'Ferry Building market', 0, 'Midday', { kind: 'Food', address: '1 Ferry Building, San Francisco, CA' }), item('sf-bridge', 'Walk the Golden Gate Bridge', 1, 'Morning', { kind: 'Outdoors', address: 'Golden Gate Bridge Welcome Center, San Francisco, CA' })] },
  { ...past('asia', 'Singapore, Thailand', 'Singapore, Thailand', 3, '3–10', '🌴', '2026-04-03', '2026-04-10'), length: 8, people: [me, ana, hannah],
    cover: [images.atitlan, images.coffee, images.pizza], items: [item('asia-gardens', 'Gardens by the Bay', 0, 'Afternoon', { kind: 'Outdoors', address: '18 Marina Gardens Drive, Singapore' }), item('asia-market', 'Visit a night market', 4, 'Evening', { kind: 'Food', area: 'Bangkok' })] },
  { ...past('paris', 'Paris weekend', 'Paris', 9, '10–12', '🥐', '2025-10-10', '2025-10-12'), people: [me, jess, hannah],
    cover: [images.lisbon, images.coffee, images.pizza], items: [item('paris-seine', 'Walk along the Seine', 0, 'Afternoon', { kind: 'Outdoors', area: 'Paris' }), item('paris-bakery', 'Bakery breakfast', 1, 'Morning', { kind: 'Food', area: 'Saint-Germain-des-Prés' })] },
]

export const lisbon: Trip = {
  ...blankTrip('lisbon', 'Euro Summer in Lisbon'), destination: 'Lisbon, Portugal', targetMonth: '2027-07', planningBy: '2027-05', cover: cityCovers.lisbon,
  tags: ['Food', 'Culture'], people: [me, jess, ana, priya, tessa, hannah], icon: '🚋',
}

export type Template = { id: string; title: string; destination: string; cover: string[]; length: number; budget: string; season: string; group: string; tags: string[]; summary: string; notes?: string; items: Activity[];
  sample?: {
    start: string; end: string; packing: string[]; references: Pin[];
    stays: (Pick<Stay, 'name' | 'address' | 'bookingUrl'> & { checkInDay: number; checkOutDay: number })[];
  };
}
export const templates: Template[] = [
  {
    id: 'guatemala', title: 'Five days in Guatemala', destination: 'Guatemala', cover: cityCovers.guatemala, length: 5, budget: '$350–650', season: 'November–April', group: '2–6 friends', tags: ['Adventure', 'Culture', 'Food'],
    summary: 'Two nights in Antigua, two nights on Lake Atitlán, and a little room to slow down in between.',
    notes: 'Fly roundtrip into Guatemala City (GUA). Compare flight prices before agreeing on dates. The estimate is per person for ground costs, excluding flights. November–April is generally drier. Allow extra time for road transfers, especially before a flight.',
    items: [
      item('gua1', 'Arrive and transfer to Antigua', 0, 'Afternoon', { area: 'Guatemala City → Antigua', address: 'La Aurora International Airport, Guatemala City', duration: 120, kind: 'Travel', notes: 'Arrange a hotel transfer or a licensed shuttle ahead of time. Road travel varies with traffic.' }),
      item('gua2', 'Walk beneath the Santa Catalina Arch', 0, 'Evening', { area: 'Antigua', address: 'Arco de Santa Catalina, Antigua Guatemala', duration: 45, price: 'Free', photo: images.guatemala, kind: 'Culture', notes: 'Try just before sunset. The cobblestones can be uneven.' }),
      item('gua3', 'Antigua coffee farm tour', 1, 'Morning', { time: '09:00', area: 'Jocotenango', address: 'Finca Filadelfia, Jocotenango, Guatemala', duration: 120, price: '$$', kind: 'Tour', notes: 'Bring a light layer, trainers, and water. Confirm available departure times with the operator.', url: 'https://www.viator.com/Antigua-tours/Coffee-and-Tea-Tours/d4599-g6-c5325', provider: 'Viator' }),
      item('gua4', 'Cerro de la Cruz viewpoint', 1, 'Afternoon', { area: 'Antigua', address: 'Cerro de la Cruz, Antigua Guatemala', duration: 60, price: 'Free', kind: 'Outdoors', notes: 'Go in daylight with water and sturdy shoes.' }),
      item('gua5', 'Shuttle to Panajachel', 2, 'Morning', { time: '09:00', area: 'Antigua → Lake Atitlán', address: 'Panajachel, Sololá, Guatemala', duration: 210, kind: 'Travel', notes: 'Confirm your pickup point. Keep cash for the boat if your lodging is in another lakeside village.' }),
      item('gua6', 'Lakefront stay check-in', 2, 'Afternoon', { area: 'Lake Atitlán', address: 'Panajachel, Sololá, Guatemala', duration: 30, kind: 'Stay', photo: images.atitlan, notes: 'Check road and boat access before booking. Confirm your host’s check-in time.', url: 'https://www.airbnb.com/lake-atitlan-guatemala/stays', provider: 'Airbnb' }),
      item('gua7', 'Lake boat to San Juan La Laguna', 3, 'Morning', { time: '09:00', area: 'Lake Atitlán', address: 'San Juan La Laguna, Guatemala', duration: 180, price: '$', kind: 'Tour', notes: 'Visit a weaving cooperative and a café. Bring cash, sun protection, and a dry bag. Boats depend on weather.' }),
      item('gua8', 'Transfer back to Guatemala City', 4, 'Morning', { area: 'Lake Atitlán → Guatemala City', address: 'La Aurora International Airport, Guatemala City', duration: 240, kind: 'Travel', notes: 'Choose a late flight or leave a night near the airport to avoid a tight connection.' }),
    ],
  },
  { id: 'new-york', title: 'A long weekend in New York', destination: 'New York', cover: cityCovers.nyc, length: 4, budget: '$560–720', season: 'April–June', group: '3–7 friends', tags: ['Food', 'Shopping'], summary: 'West Village coffee, Brooklyn mornings, and pizza worth waiting for.', items: nyc.items.filter(idea => !['Stay', 'Travel'].includes(idea.kind || '')) },
  { id: 'lisbon', title: 'Lisbon in three days', destination: 'Lisbon, Portugal', cover: cityCovers.lisbon, length: 3, budget: '$300–550', season: 'April–October', group: '2–6 friends', tags: ['Food', 'Culture'], summary: 'Slow mornings, tiled streets and golden rooftops.', items: [
    item('lis1', 'Explore Alfama', 0, 'Afternoon', { area: 'Alfama', address: 'Alfama, Lisbon', duration: 120, kind: 'Culture' }),
    item('lis2', 'Pastéis de Belém', 1, 'Morning', { area: 'Belém', address: 'Rua de Belém 84, Lisbon', duration: 45, kind: 'Food', url: 'https://pasteisdebelem.pt/en/', provider: 'Pastéis de Belém' }),
    item('lis3', 'Miradouro da Senhora do Monte', 2, 'Evening', { address: 'Largo Monte, Lisboa', duration: 60, kind: 'Outdoors' }),
  ] },
  { id: 'fredericksburg', title: 'Two days in Texas Hill Country', destination: 'Fredericksburg, Texas', cover: hillCountry.slice(0, 3),
    length: 2, budget: '$180–350', season: 'March–May or September–November', group: 'Friends or couples', tags: ['Food', 'Outdoors', 'Culture'],
    summary: 'Main Street storefronts, vineyards, and a pink granite summit.',
    items: [
      item('fb1', 'Browse historic Main Street', 0, 'Morning', { kind: 'Shopping', address: 'Main Street, Fredericksburg, TX' }),
      item('fb2', 'Visit a Texas Hill Country vineyard', 0, 'Afternoon', { kind: 'Tour', area: 'Texas Wine Trail' }),
      item('fb3', 'Hike Enchanted Rock', 1, 'Morning', { kind: 'Outdoors', address: 'Enchanted Rock State Natural Area, Fredericksburg, TX', notes: 'Check entry passes, trail conditions, and opening hours before you go.' }),
      item('fb4', 'Explore the Pioneer Museum', 1, 'Afternoon', { kind: 'Culture', address: '325 W Main St, Fredericksburg, TX' }),
    ] },
  { id: 'catskills', title: 'A Catskills weekend with friends', destination: 'Catskills, New York', cover: coverFor('Catskills', ['Outdoors', 'Wellness', 'Food']).slice(0, 3),
    length: 3, budget: 'Varies', season: 'May–October', group: 'Friends or a celebration', tags: ['Outdoors', 'Wellness', 'Food'],
    summary: 'A cabin base, a relaxed group dinner, and afternoons outside in the Hudson Valley.',
    items: [
      item('cat1', 'Browse the shops on Tinker Street', 0, 'Afternoon', { area: 'Woodstock, NY', kind: 'Shopping' }),
      item('cat2', 'Plan a group dinner in Woodstock', 0, 'Evening', { area: 'Woodstock, NY', kind: 'Food' }),
      item('cat3', 'Visit the Ashokan Rail Trail', 1, 'Morning', { address: 'Ashokan Rail Trail, West Hurley, NY', kind: 'Outdoors' }),
      item('cat4', 'Stop for breakfast in Phoenicia', 2, 'Morning', { area: 'Phoenicia, NY', kind: 'Food' }),
    ] },
  { id: 'newport', title: 'A coastal weekend in Newport', destination: 'Newport, Rhode Island', cover: coverFor('Newport', ['Beach', 'Culture', 'Food']).slice(0, 3),
    length: 2, budget: 'Varies', season: 'May–September', group: 'Friends, couples, or family', tags: ['Beach', 'Culture', 'Food'],
    summary: 'Cliff Walk views, a harbor stroll, and a seafood dinner by the water.',
    items: [
      item('np1', 'Walk the open section of Cliff Walk', 0, 'Morning', { address: 'Cliff Walk, Newport, RI', kind: 'Outdoors', notes: 'Check for path closures before heading out.' }),
      item('np2', 'Seafood by the harbor', 0, 'Evening', { area: 'Bowen’s Wharf, Newport', kind: 'Food' }),
      item('np3', 'Visit the Breakers or Easton’s Beach', 1, 'Morning', { area: 'Newport, RI', kind: 'Sightseeing' }),
    ] },
  { id: 'joshua-tree', title: 'Sunsets in Joshua Tree', destination: 'Joshua Tree, California', cover: coverFor('Joshua Tree', ['Outdoors', 'Adventure']).slice(0, 3),
    length: 3, budget: 'Varies', season: 'March–May or October–November', group: 'Friends, couples, or family', tags: ['Outdoors', 'Adventure', 'Chill'],
    summary: 'A desert base, big sunset skies, and short walks among the Joshua trees.',
    items: [
      item('jt1', 'Visit the Joshua Tree Visitor Center', 0, 'Afternoon', { address: '6554 Park Boulevard, Joshua Tree, CA', kind: 'Sightseeing' }),
      item('jt2', 'Walk Hidden Valley Nature Trail', 1, 'Morning', { address: 'Hidden Valley Nature Trail, Joshua Tree National Park', kind: 'Outdoors', notes: 'Check park conditions and bring water.' }),
      item('jt3', 'Watch sunset at Keys View', 1, 'Evening', { address: 'Keys View, Joshua Tree National Park', kind: 'Outdoors' }),
    ] },
  ...recapDestinations.filter(entry => entry.activities.length).map((entry): Template => ({
    id: entry.key, title: 'Two days in ' + entry.place.split(',')[0], destination: entry.place,
    cover: coverFor(entry.place, entry.tags).slice(0, 3), length: 2, budget: 'Varies', season: 'Check local weather', group: 'Flexible',
    tags: entry.tags, summary: 'A two-day starting point for exploring ' + entry.place + '.',
    items: entry.activities.map((title, index) => item(entry.key + '-' + index, title, Math.floor(index / 2), index % 2 ? 'Afternoon' : 'Morning', { area: entry.place })),
  })),

]
export const dayBlocks: Block[] = ['Morning', 'Midday', 'Afternoon', 'Evening', 'Late night']
export const tripTypes = ['TBD', 'Friends', 'Couples', 'Family', 'Celebration', 'Solo', 'Work + play']
export const vibes = ['City', 'Fashion', 'Food', 'Nightlife', 'Outdoors', 'Culture', 'Beach', 'Wellness', 'Adventure', 'Shopping', 'Chill', 'Sports', 'Music', 'Romantic', 'Family-friendly']
