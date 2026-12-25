// api/weather.ts — Vercel serverless function
// The temperature in New York now, for the clock tile, from Open-Meteo (no key).

import type { ApiRequest, ApiResponse } from './_types'

const URL = 'https://api.open-meteo.com/v1/forecast?latitude=40.71&longitude=-74.01&current=temperature_2m&temperature_unit=fahrenheit'

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method not allowed' })
  }
  try {
    const r = await fetch(URL, { signal: AbortSignal.timeout(6000) })
    if (!r.ok) throw new Error(`weather HTTP ${r.status}`)
    const f = ((await r.json()) as { current?: { temperature_2m?: unknown } }).current?.temperature_2m
    if (typeof f !== 'number') throw new Error('no temperature')
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600')
    return res.status(200).json({ f: Math.round(f) })
  } catch (err) {
    return res.status(502).json({ error: (err as Error).message || 'weather error' })
  }
}
