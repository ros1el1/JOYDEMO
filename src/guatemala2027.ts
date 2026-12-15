import type { Activity, Block, Template } from './data'

import casaPhoto from '../.fixtures/guatemala-2027/guatemala-2027-casa-del-mundo.webp?inline'
import antiguaBooking from '../.fixtures/guatemala-2027/guatemala-2027-antigua-booking.webp?inline'
const casaTips = [
  'The most gorgeous hotel on the lake.',
  'You can swim here. The water is so nice.',
  'If you can’t stay overnight, you can get a day pass (that’s what we did).',
  'Sooo nice to just spend a day relaxing here.',
  'Didn’t try the restaurant, but you can also get food here.',
  'You can get here by lancha from San Pedro.',
].join('\n')
const lakeStay = 'https://www.airbnb.com/rooms/1130341260862440817'
const stop = (id: string, title: string, day: number, block: Block, details: Partial<Activity> = {}): Activity =>
  ({ id: 'gt27-' + id, title, day, block, ...details })

export const guatemala2027: Template = {
  id: 'guatemala-2027',
  title: 'Guatemala 2027',
  destination: 'Guatemala',
  cover: ['/images/guatemala.webp', '/images/atitlan.webp', '/images/vibe-culture.webp'],
  length: 6,
  budget: 'Varies',
  season: 'February',
  group: '4 friends',
  tags: ['Adventure', 'Outdoors', 'Food'],
  summary: 'Two nights in Antigua, an overnight volcano hike, and two nights on Lake Atitlán.',
  notes: 'The first group lands Friday at 1:00 AM and plans to take a direct transfer to the hostel. The second group’s arrival and the return flight are still open. Around Lake Atitlán, travel between towns by lancha (boat) or tuk-tuk (road).',
  sample: {
    start: '2027-02-04',
    end: '2027-02-09',
    packing: ['Ask a healthcare professional about options for altitude sickness before the hike.'],
    stays: [
      { name: 'Lura Antigua', address: 'Lura Antigua, Antigua Guatemala', checkInDay: 0, checkOutDay: 2 },
      { name: 'Lake Atitlán Airbnb', bookingUrl: lakeStay, checkInDay: 3, checkOutDay: 5 },
    ],
    references: [
      { id: 'gt27-casa-reference', category: 'itinerary', extracted: [], title: 'Casa del Mundo in the photo', photo: casaPhoto, source: 'emily 🦋 · A guide to the towns around Lake Atitlán · October 26, 2025',
        note: casaTips },
      { id: 'gt27-antigua-reference', category: 'itinerary', extracted: [], title: 'Lura Antigua booking details', photo: antiguaBooking, source: 'Booking screenshot in the itinerary',
        note: 'The planning note lists $75.70 per person and free cancellation through January 31, 2027. The screenshot shows four beds in a standard 15-bed mixed dorm, with nightly totals of $132.93 and $167.35. Total price $300.28. Total paid $80.41. GTQ 2,181.41 payable to the property. Local taxes of GTQ 494.75 are paid directly to the property. The property may charge ahead of arrival.' },
      { id: 'gt27-lake-towns', category: 'itinerary', extracted: [], title: 'Lake Atitlán town guide', source: 'Itinerary notes',
        note: '🌃 Nightlife or busier town · 🌅 Nature and quieter evenings\n\n🌃 San Pedro La Laguna — Backpacker base with restaurants and easy access to other towns. The itinerary favors swimming elsewhere.\n🌅 San Marcos La Laguna — Swimming, Cerro Tzankujil, matcha and croissants at Circles Bakery, yoga at Eagle’s Nest, and thrifting. The itinerary notes little nightlife and tuk-tuks stopping around 7 PM.\nSanta Cruz La Laguna — Recommended base for kayaking and paddleboarding. Free Cerveza hostel was recommended.\n🌃 Panajachel — Likely drop-off town. Good for thrift shopping and nightlife. The itinerary favors swimming elsewhere.\nSanta Catarina Palopó — A more local stop about 15 minutes from Panajachel per the itinerary. Tzununá is another option. Check current transport and swimming conditions.' },
    ],
  },
  items: [
    stop('antigua', 'Antigua hostel stay', 0, 'Evening', { kind: 'Stay', area: 'Antigua', address: 'Lura Antigua, Antigua Guatemala',
      notes: 'Keep the hostel from Thursday night to Saturday morning so the first arrivals have a room after landing Friday at 1:00 AM. Lura Antigua is the booked option in the source. Maya Papaya and Casi Casa are alternatives.' }),
    stop('arrival', 'Land and take a direct transfer to Antigua', 1, 'Late night', { time: '01:00', kind: 'Transportation', area: 'Guatemala City → Antigua',
      address: 'La Aurora International Airport, Guatemala City', notes: 'Friday at 1:00 AM is the first group’s arrival. Book a direct transfer to the hostel. The remaining arrivals are TBD.' }),
    stop('hike', 'Start the overnight volcano hike', 2, 'Morning', { kind: 'Outdoors', area: 'Antigua',
      notes: 'One night on the two-day hike. Soy Tours is the option in the source. Confirm the operator, pickup time, and packing requirements.' }),
    stop('hike-return', 'Finish the hike and head to Lake Atitlán', 3, 'Morning', { kind: 'Outdoors', area: 'Antigua → Lake Atitlán',
      notes: 'The hike ends Sunday. Panajachel is the likely lake drop-off. Confirm transfers and leave time before the lake activities.' }),
    stop('panajachel', 'Explore Panajachel and go thrifting', 3, 'Afternoon', { kind: 'Shopping', area: 'Panajachel', address: 'Panajachel, Sololá, Guatemala',
      notes: 'Browse the market, flea stalls, or thrift shops.' }),
    stop('casa', 'Casa del Mundo', 3, 'Afternoon', { kind: 'Sightseeing', area: 'Lake Atitlán', address: 'Hotel La Casa del Mundo, Jaibalito, Guatemala',
      notes: 'Reserve ahead. The photo guide suggests a day pass for swimming and relaxing if you aren’t staying overnight, mentions food at the restaurant, and describes taking a lancha from San Pedro. Confirm hours, access, and boat schedules locally.',
      photo: casaPhoto }),
    stop('lake-stay', 'Check in to the Lake Atitlán Airbnb', 3, 'Evening', { kind: 'Stay', area: 'Lake Atitlán', bookingUrl: lakeStay,
      notes: 'This listing is the option in the source for four guests and two nights, February 7–9. Confirm availability and check-in time.' }),
    stop('san-marcos', 'Take a lancha to San Marcos La Laguna', 4, 'Morning', { kind: 'Transportation', area: 'Lake Atitlán', address: 'San Marcos La Laguna, Guatemala',
      notes: 'Check the return lancha or tuk-tuk schedule before heading out.' }),
    stop('yoga', 'Yoga at Eagle’s Nest', 4, 'Morning', { kind: 'Wellness', area: 'San Marcos La Laguna', address: 'Eagle’s Nest Atitlán, San Marcos La Laguna',
      notes: 'Check the class schedule.' }),
    stop('reserve', 'Swim and cliff jump at Cerro Tzankujil', 4, 'Afternoon', { kind: 'Outdoors', area: 'San Marcos La Laguna',
      address: 'Cerro Tzankujil Nature Reserve, San Marcos La Laguna', notes: 'Check opening hours, local rules, and water conditions before swimming or jumping.' }),
    stop('checkout', 'Check out of the Lake Atitlán Airbnb', 5, 'Morning', { kind: 'Stay', area: 'Lake Atitlán', bookingUrl: lakeStay,
      notes: 'February 9 is the checkout date in the listing link. Departure timing is TBD.' }),
    stop('circles', 'Matcha and croissants at Circles Bakery', -1, 'Morning', { kind: 'Food', area: 'San Marcos La Laguna' }),
    stop('santa-cruz', 'Kayak or paddleboard in Santa Cruz La Laguna', -1, 'Afternoon', { kind: 'Outdoors', area: 'Santa Cruz La Laguna' }),
  ],
}
