// api/weather-month.ts — Vercel serverless function
// New York's weather for each day of this month, for the calendar, from Open-Meteo
// (no key): as it was, as forecast up to 15 days ahead, and past that as it
// usually is, from the last ten years.

import type { ApiRequest, ApiResponse } from './_types'

const PLACE = 'latitude=40.71&longitude=-74.01&daily=temperature_2m_mean,weather_code&temperature_unit=fahrenheit&timezone=America%2FNew_York'
const AHEAD = 15
const YEARS = 10
const ROUND = 2 // days either side that count towards what is usual

export interface Daily { time: string[]; temperature_2m_mean: (number | null)[]; weather_code: (number | null)[] }
export interface DayWeather { f: number; code: number | null; usual?: true }

/** From a month's own days, and all those of the years before. `month` is 'YYYY-MM'. */
export function monthFrom(month: string, length: number, now: Daily, past: Daily | null): (DayWeather | null)[] {
  return Array.from({ length }, (_, i) => {
    const at = now.time.indexOf(`${month}-${String(i + 1).padStart(2, '0')}`)
    const f = now.temperature_2m_mean[at]
    if (typeof f === 'number') return { f: Math.round(f), code: now.weather_code[at] ?? null }
    if (!past) return null
    const temps: number[] = []
    const codes = new Map<number, number>()
    past.time.forEach((day, n) => {
      if (day.slice(5, 7) !== month.slice(5) || Math.abs(+day.slice(8) - i - 1) > ROUND) return
      const t = past.temperature_2m_mean[n]
      const c = past.weather_code[n]
      if (typeof t === 'number') temps.push(t)
      if (typeof c === 'number') codes.set(c, (codes.get(c) ?? 0) + 1)
    })
    if (!temps.length) return null
    const code = [...codes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    return { f: Math.round(temps.reduce((a, b) => a + b) / temps.length), code, usual: true }
  })
}

async function daily(url: string): Promise<Daily> {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`weather HTTP ${r.status}`)
  const d = ((await r.json()) as { daily?: Daily }).daily
  if (!d?.time || !d.temperature_2m_mean || !d.weather_code) throw new Error('no days')
  return d
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method not allowed' })
  }
  try {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) // YYYY-MM-DD
    const month = today.slice(0, 7)
    const [y, m, d] = today.split('-').map(Number)
    const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const beyond = length - d > AHEAD
    const [now, past] = await Promise.all([
      daily(`https://api.open-meteo.com/v1/forecast?${PLACE}&past_days=${d - 1}&forecast_days=${Math.min(AHEAD, length - d) + 1}`),
      beyond ? daily(`https://archive-api.open-meteo.com/v1/archive?${PLACE}&start_date=${y - YEARS}-01-01&end_date=${y - 1}-12-31`).catch(() => null) : null,
    ])
    res.setHeader('Cache-Control', 's-maxage=10800, stale-while-revalidate=21600')
    return res.status(200).json({ month, days: monthFrom(month, length, now, past) })
  } catch (err) {
    return res.status(502).json({ error: (err as Error).message || 'weather error' })
  }
}
