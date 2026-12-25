// weather.ts — New York's weather, read once for everyone who asks (/api/weather)

export type Sky = 'clear' | 'cloud' | 'fog' | 'rain' | 'snow'
export interface Weather { f: number; sky: Sky | null }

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

/** The last reading, if there has been one. */
export const weatherNow = () => last

export async function readWeather(): Promise<Weather | null> {
  try {
    const r = await fetch('/api/weather')
    if (!r.ok) return null
    const { f, code } = (await r.json()) as { f?: unknown; code?: unknown }
    if (typeof f === 'number') last = { f, sky: skyOf(code) }
    return last
  } catch { return null }
}
