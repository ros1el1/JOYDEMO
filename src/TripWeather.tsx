import { useEffect, useState } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from 'lucide-react'
import { destinationCoordinates } from './locations'
import type { Trip } from './data'

type Forecast = { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[]; precipitation_probability_max?: (number | null)[] }
type DayWeather = { date: string; high: number; low: number; code: number; rain?: number | null }
const conditions = (code: number) => {
  if (code === 0) return { label: 'Clear', Icon: Sun }
  if (code < 3) return { label: 'Partly cloudy', Icon: CloudSun }
  if (code === 3) return { label: 'Cloudy', Icon: Cloud }
  if (code <= 48) return { label: 'Fog', Icon: CloudFog }
  if (code <= 57) return { label: 'Drizzle', Icon: CloudDrizzle }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', Icon: CloudSnow }
  return code >= 95 ? { label: 'Thunderstorms', Icon: CloudLightning } : { label: 'Rain', Icon: CloudRain }
}
const cache = new Map<string, { until: number; days: DayWeather[] }>()

async function tripForecast(destination: string, signal: AbortSignal) {
  const saved = cache.get(destination)
  if (saved && saved.until > Date.now()) return saved.days
  const point = await destinationCoordinates(destination, signal)
  if (!point) return []
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: String(point.latitude), longitude: String(point.longitude), timezone: 'auto',
    forecast_days: '11', temperature_unit: 'fahrenheit',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  }).toString()
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Could not load the forecast')
  const { daily } = await response.json() as { daily?: Forecast }
  const days = daily?.time.flatMap((date, index) => {
    const high = daily.temperature_2m_max[index]
    const low = daily.temperature_2m_min[index]
    const code = daily.weather_code[index]
    return [high, low, code].every(Number.isFinite) ? [{ date, high: Math.round(high), low: Math.round(low), code, rain: daily.precipitation_probability_max?.[index] }] : []
  }) || []
  cache.set(destination, { until: Date.now() + 15 * 60_000, days })
  return days
}

export function TripWeather({ trip }: { trip: Trip }) {
  const now = new Date()
  const start = differenceInCalendarDays(parseISO(trip.start), now)
  const end = differenceInCalendarDays(parseISO(trip.end || trip.start), now)
  const destination = trip.destination.trim()
  const visible = !!destination && start <= 10 && end >= 0 && !['Idea', 'Cancelled', 'Completed'].includes(trip.status)
  const [forecast, setForecast] = useState<{ destination: string; days: DayWeather[] }>()
  useEffect(() => {
    if (!visible) return
    const controller = new AbortController()
    const load = () => void tripForecast(destination, controller.signal).then(days => {
      if (!controller.signal.aborted) setForecast({ destination, days })
    }).catch(() => {
      if (!controller.signal.aborted) setForecast({ destination, days: [] })
    })
    load()
    const timer = setInterval(load, 15 * 60_000)
    return () => { clearInterval(timer); controller.abort() }
  }, [destination, visible])
  if (!visible) return null
  const days = forecast?.destination === destination ? forecast.days.filter(day => day.date >= trip.start && day.date <= (trip.end || trip.start)) : undefined
  return <section className="card compact stack trip-weather" aria-label="Trip weather">
    <div className="row-between"><strong><CloudSun size={17} className="inline-icon" /> Trip weather</strong>
      <a className="muted" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></div>
    {days?.length ? <div className="horizontal weather-days">{days.map(day => {
      const { label, Icon } = conditions(day.code)
      return <div className="weather-day" key={day.date}><small>{format(parseISO(day.date), 'EEE d')}</small>
        <Icon size={20} role="img" aria-label={label} />
        <span aria-label={day.high + ' degrees high, ' + day.low + ' degrees low Fahrenheit'}><strong>{day.high}°</strong> {day.low}°</span>
        {day.rain != null && <small>{day.rain}% precip.</small>}</div>
    })}</div> : <p className="muted">{days ? 'Forecast unavailable for this destination or date.' : 'Loading forecast…'}</p>}
  </section>
}
