import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import type { Arrival, Trip } from './data'
import { airportCode } from './LocationField'
import { destinationCoordinates } from './locations'
import { statusOf } from './ui'
import worldDots from './world-dots.json'

type Point = [longitude: number, latitude: number]
export type FlightPath = { from: string; to: string; key: string }

const seedPoints: Record<string, Point> = { nyc: [-74, 40.7], austin: [-97.7, 30.3], tulum: [-87.5, 20.2], sf: [-122.4, 37.8], asia: [100.5, 13.8], paris: [2.35, 48.86], lisbon: [-9.14, 38.72], guatemala: [-90.5, 14.6] }
const project = ([lng, lat]: Point): Point => [(lng + 180) * 2, (83 - lat) * 276 / 144.9]
const noFlights: FlightPath[] = []

export function flightPaths(trips: Trip[]): FlightPath[] {
  const flights = new Map<string, FlightPath>()
  function add(leg: Arrival, tripId: string) {
    if (leg.mode !== 'Flight') return
    const from = airportCode(leg.departurePoint || leg.origin)
    const to = airportCode(leg.arrivalPoint)
    if (!from || !to || from === to) return
    const key = [tripId, leg.date, leg.service, from, to].join(':')
    flights.set(key, { key, from, to })
  }
  trips.forEach(trip => [...trip.arrivals || [], ...trip.departures || []].forEach(leg => add(leg, trip.id)))
  return [...flights.values()]
}

export function WorldTripMap({ trips, go, flights = noFlights, label = 'Trip map' }: {
  trips: Trip[]; go: (path: string) => void; flights?: FlightPath[]; label?: string
}) {
  const [zoom, setZoom] = useState(1)
  const [pins, setPins] = useState<Record<string, Point>>({})
  const [airports, setAirports] = useState<Record<string, Point>>({})
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const center = useRef<[number, number] | undefined>(undefined)
  const tripKey = JSON.stringify(trips.map(({ id, destination }) => [id, destination]))
  const hasFlights = !!flights.length
  const routes = useMemo(() => flights.filter(leg => airports[leg.from] && airports[leg.to]), [airports, flights])

  useEffect(() => {
    const controller = new AbortController()
    const cities = JSON.parse(tripKey) as [string, string][]
    const load = async () => {
      const entries = await Promise.all(cities.map(async ([id, destination]) => {
        const known = seedPoints[id]
        if (known || !destination) return [id, known] as const
        const place = await destinationCoordinates(destination, controller.signal).catch(() => undefined)
        return [id, place ? [place.longitude, place.latitude] as Point : undefined] as const
      }))
      if (!controller.signal.aborted) setPins(Object.fromEntries(entries.filter(([, point]) => !!point)) as Record<string, Point>)
    }
    void load()
    return () => controller.abort()
  }, [tripKey])

  useEffect(() => {
    if (!hasFlights) return
    let mounted = true
    void import('./airport-map-data.json').then(({ default: index }) => {
      if (mounted) setAirports(Object.fromEntries(Object.entries(index).map(([code, [lng, lat]]): [string, Point] => [code, [lng, lat]])))
    }).catch(() => {})
    return () => { mounted = false }
  }, [hasFlights])

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 720, 276)
    ctx.fillStyle = '#9ea698'
    for (const [x, y] of worldDots) { ctx.beginPath(); ctx.arc(x * 2, y * 2, 1.7, 0, 2 * Math.PI); ctx.fill() }
    ctx.strokeStyle = '#9f4764'
    ctx.lineWidth = 2
    for (const leg of routes) {
      const [x, y] = project(airports[leg.from])
      const [targetX, targetY] = project(airports[leg.to])
      const endX = targetX - x > 360 ? targetX - 720 : x - targetX > 360 ? targetX + 720 : targetX
      for (const shift of [-720, 0, 720]) {
        ctx.beginPath()
        ctx.moveTo(x + shift, y)
        ctx.quadraticCurveTo((x + endX) / 2 + shift, Math.min(y, targetY) - Math.min(31, Math.abs(endX - x) / 6), endX + shift, targetY)
        ctx.stroke()
      }
      ctx.fillStyle = '#c45c7a'
      for (const [x, y] of [project(airports[leg.from]), project(airports[leg.to])]) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 2 * Math.PI); ctx.fill() }
    }
  }, [airports, routes])

  function resize(next: number) {
    const element = frame.current
    if (element) center.current = [(element.scrollLeft + element.clientWidth / 2) / element.scrollWidth,
      (element.scrollTop + element.clientHeight / 2) / element.scrollHeight]
    setZoom(Math.min(4, Math.max(1, next)))
  }
  useLayoutEffect(() => {
    const element = frame.current
    const point = center.current
    if (element && point) element.scrollTo(point[0] * element.scrollWidth - element.clientWidth / 2, point[1] * element.scrollHeight - element.clientHeight / 2)
  }, [zoom])

  return <section className="card year-map stack" aria-label={label}>
    <div className="row-between"><strong>{label}</strong><div className="button-row map-controls">
      <button className="icon-button" aria-label="Zoom out on map" disabled={zoom === 1} onClick={() => resize(zoom / 1.5)}><Minus size={17} /></button>
      <button className="icon-button" aria-label="Zoom in on map" disabled={zoom === 4} onClick={() => resize(zoom * 1.5)}><Plus size={17} /></button>
      <button className="icon-button" aria-label="Reset map zoom" disabled={zoom === 1} onClick={() => resize(1)}><RotateCcw size={16} /></button>
    </div></div>
    <div className="map-scroll" ref={frame} tabIndex={0} aria-label="Map viewport" onKeyDown={event => {
      const delta = { ArrowLeft: [-45, 0], ArrowRight: [45, 0], ArrowUp: [0, -45], ArrowDown: [0, 45] }[event.key]
      if (zoom > 1 && delta && event.target === event.currentTarget) { event.preventDefault(); frame.current?.scrollBy(delta[0], delta[1]) }
    }}>
      <div className="map-art" style={{ width: zoom * 100 + '%' }}><canvas ref={canvas} width={720} height={276} aria-label="World map showing your trips" />
        {trips.map(trip => {
          const location = pins[trip.id]
          if (!location) return null
          const [x, y] = project(location)
          return <button key={trip.id} className={'map-pin ' + statusOf(trip).toLowerCase()} style={{ left: x / 7.2 + '%', top: y / 2.76 + '%' }}
            aria-label={'Open ' + trip.name} onClick={() => go('/trip/' + trip.id + (statusOf(trip) === 'Completed' ? '/recap' : ''))} />
        })}</div>
    </div>
    {zoom > 1 && <small>Scroll or use the arrow keys to pan.</small>}
    {trips.length > 0 && <div className="map-legend"><span><i /> Upcoming</span><span><i /> Past trips</span></div>}
  </section>
}
