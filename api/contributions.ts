/**
 * /api/contributions — GitHub contributions per month, for the About bonsai.
 *
 * Reads the public calendar github.com renders on the profile page, one request
 * per year. No token. The page shape is undocumented, so anything unexpected
 * is a 502 and the tile keeps its saved numbers (src/data/contributions.ts).
 */
import type { ApiRequest, ApiResponse } from './_types'

const USER = 'ajiangny'
const FIRST_YEAR = 2023 // nothing before it

/** Monthly totals from one year's calendar page. Throws if it isn't one. */
export function parseCalendar(html: string, year: number): number[] {
  const dates = new Map<string, string>()
  for (const [cell] of html.matchAll(/<td\b[^>]*\bdata-date="[^>]*>/g)) {
    const date = cell.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1]
    const id = cell.match(/\bid="([^"]+)"/)?.[1]
    if (date && id) dates.set(id, date)
  }
  const months = Array<number>(12).fill(0)
  let days = 0
  for (const [, id, n] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*([\d,]+|No) contributions?\b/g)) {
    const date = dates.get(id)
    if (!date?.startsWith(`${year}-`)) continue
    days++
    if (n !== 'No') months[+date.slice(5, 7) - 1] += +n.replace(/,/g, '')
  }
  if (!days) throw new Error(`no calendar found for ${year}`)
  return months
}

async function readYear(year: number) {
  const page = await fetch(`https://github.com/users/${USER}/contributions?from=${year}-01-01&to=${year}-12-31`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortfolioBot/1.0)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!page.ok) throw new Error(`calendar page failed (${page.status})`)
  return { year, months: parseCalendar(await page.text(), year) }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method not allowed' })
  }
  try {
    const count = new Date().getUTCFullYear() - FIRST_YEAR + 1
    const years = await Promise.all(Array.from({ length: count }, (_, i) => readYear(FIRST_YEAR + i)))
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
    return res.status(200).json({ years })
  } catch (err) {
    return res.status(502).json({ error: (err as Error).message || 'harvest error' })
  }
}
