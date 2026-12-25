// weather.ts — New York's weather, read once for everyone who asks (/api/weather)

import type { Glyph } from './weatherGlyphs'

export type Sky = 'clear' | 'cloud' | 'fog' | 'rain' | 'snow'
export interface Weather {
  f: number
  sky: Sky | null
  /** How it is drawn, and in words. */
  look: { glyph: Glyph; name: string } | null
}

let last: Weather | null = null

/** WMO weather codes, as Open-Meteo gives them. */
export function skyOf(code: unknown): Sky | null {
  if (typeof code !== 'number') return null
  if (code <= 1) return 'clear'
  if (code <= 3) return 'cloud'
  if (code <= 48) return 'fog'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  return 'rain'
}

export function lookOf(code: unknown, day: boolean): Weather['look'] {
  const sky = skyOf(code)
  if (!sky) return null
  const c = code as number
  if (sky === 'clear') return { glyph: day ? 'sun' : 'moon', name: c ? 'Mostly clear' : 'Clear skies' }
  if (c === 2) return { glyph: day ? 'sunCloud' : 'moonCloud', name: 'Partly cloudy' }
  if (sky === 'cloud') return { glyph: 'cloud', name: 'Overcast' }
  if (sky === 'fog') return { glyph: 'fog', name: 'Fog' }
  if (sky === 'snow') return { glyph: 'snow', name: 'Snow' }
  if (c >= 95) return { glyph: 'storm', name: 'Thunderstorm' }
  return { glyph: 'rain', name: c < 60 ? 'Drizzle' : 'Rain' }
}

/** The last reading, if there has been one. */
export const weatherNow = () => last

export async function readWeather(): Promise<Weather | null> {
  try {
    const r = await fetch('/api/weather')
    if (!r.ok) return null
    const { f, code, day } = (await r.json()) as { f?: unknown; code?: unknown; day?: unknown }
    if (typeof f === 'number') last = { f, sky: skyOf(code), look: lookOf(code, day !== false) }
    return last
  } catch { return null }
}

export interface MonthWeather {
  /** 'YYYY-MM' */
  month: string
  /** `usual`: too far ahead for a forecast, so what past years were like. */
  days: ({ f: number; look: Weather['look']; usual: boolean } | null)[]
}

/** Every day of this month, by its average temperature (/api/weather-month). */
export async function readMonth(): Promise<MonthWeather | null> {
  try {
    const r = await fetch('/api/weather-month')
    if (!r.ok) return null
    const { month, days } = (await r.json()) as { month?: unknown; days?: unknown }
    if (typeof month !== 'string' || !Array.isArray(days)) return null
    return {
      month,
      days: days.map((d: { f?: unknown; code?: unknown; usual?: unknown } | null) =>
        (typeof d?.f === 'number' ? { f: d.f, look: lookOf(d.code, true), usual: !!d.usual } : null)),
    }
  } catch { return null }
}
