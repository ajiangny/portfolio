/**
 * /api/track?id=<trackId> — one track's cover art (+ name/artist).
 *
 * The embed harvest (/api/playlist) gives title/artist/uri but no cover, and
 * Spotify's BATCH /v1/tracks endpoint is 403 for Development-Mode apps — but
 * the SINGLE /v1/tracks/{id} endpoint still works with a Client Credentials
 * token. The player calls this lazily as each song becomes current, so the
 * cover swaps in when a track plays.
 *
 * Without SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET, or if that fails, the cover
 * comes from Spotify's public oEmbed (smaller, and no artist).
 */
import type { ApiRequest, ApiResponse } from './_types'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'

let cachedToken: { value: string; expiresAt: number } | null = null

async function getToken(clientId: string, clientSecret: string): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 5000) return cachedToken.value
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${basic}` },
    body: 'grant_type=client_credentials',
  })
  if (!res.ok) throw new Error(`token request failed (${res.status})`)
  const data = await res.json() as { access_token: string; expires_in: number }
  cachedToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }
  return cachedToken.value
}

async function fromOembed(id: string) {
  const r = await fetch(`https://open.spotify.com/oembed?url=https://open.spotify.com/track/${id}`)
  if (!r.ok) throw new Error(`oembed request failed (${r.status})`)
  const o = await r.json() as { title?: string; thumbnail_url?: string }
  return { id, name: o.title ?? null, artist: '', cover: o.thumbnail_url ?? null }
}

async function fromApi(id: string, clientId: string, clientSecret: string) {
  const token = await getToken(clientId, clientSecret)
  const r = await fetch(`https://api.spotify.com/v1/tracks/${id}?market=US`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!r.ok) throw new Error(`track request failed (${r.status})`)
  const t = await r.json() as {
    name?: string
    artists?: { name: string }[]
    album?: { images?: { url: string }[] }
  }
  return {
    id,
    name: t.name ?? null,
    artist: (t.artists ?? []).map((a) => a.name).join(', '),
    cover: t.album?.images?.[0]?.url ?? null,
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'method not allowed' })
  }

  const rawId = req.query?.id ?? new URL(req.url ?? '', 'http://x').searchParams.get('id')
  const id = typeof rawId === 'string' ? rawId : ''
  if (!id || !/^[A-Za-z0-9]+$/.test(id)) {
    return res.status(400).json({ error: 'missing or invalid id' })
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
  try {
    const payload = clientId && clientSecret
      ? await fromApi(id, clientId, clientSecret).catch((e: Error) => {
        console.warn('[track]', e.message)
        return fromOembed(id)
      })
      : await fromOembed(id)
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800')
    return res.status(200).json(payload)
  } catch (err) {
    return res.status(502).json({ error: (err as Error).message || 'upstream error' })
  }
}
