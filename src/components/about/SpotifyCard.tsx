/**
 * SpotifyCard.tsx — a record player for the site's Spotify playlist
 *
 * Spotify's Web API won't return playlist tracks to a Development-Mode app, so
 * the ordered tracklist comes from the public embed via /api/playlist
 * (title/artist/uri/duration/preview clip) and per-song cover art lazily from
 * /api/track. We own the queue and drive one of three players, all behind the
 * `Player` shape: the 30-second clips played here (previewPlayer.ts, the usual
 * one), the Web Playback SDK after a Premium login (spotifySdk.ts, full songs),
 * or Spotify's hidden embed, for a login on spotify.com itself and as the
 * fallback if a clip won't play. The embed is the only one without a volume.
 *
 * It never autoplays: the site's own track (style/music.ts) is the background
 * music, and fades out while this plays. The first press of play asks whether
 * to log in for full songs or skip to the previews (SpotifyPrompt).
 *
 * The record (vinyl.ts) turns while a song plays; click it to play or pause,
 * drag it round to move through the song.
 */
import { useState, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { SPOTIFY } from '../../data/aboutData'
import useMediaQuery from '../../hooks/useMediaQuery'
import { onSoundChange } from '../../style/sfx'
import { START_VOLUME, duck, musicVolume, soundForPlayer } from '../../style/music'
import SpotifyPrompt from './SpotifyPrompt'
import PlayerSlider from './PlayerSlider'
import { createDitherLine, type DitherLine } from './ditherLine'
import { createPreviewPlayer } from './previewPlayer'
import { createVinyl, type Vinyl } from './vinyl'
import { hasSpotifyChoice, rememberSpotifyChoice, usesEmbed } from './spotifyChoice'
import { isLinked, onLinkChange, unlink } from './spotifyAuth'
import { createSdkController, type SdkError } from './spotifySdk'

// ── Spotify iframe API shapes (the embed SDK ships no types) ────────────────
interface QueueTrack {
  id?: string
  uri: string
  title?: string
  artist?: string
  duration?: number
  preview?: string | null
}

interface PlaylistMeta {
  name: string | null
  cover: string | null
  url: string
  tracks: QueueTrack[]
}

interface PlaybackData {
  position: number
  duration: number
  isPaused: boolean
}

interface EmbedController {
  loadUri(uri: string): void
  play(): void
  togglePlay(): void
  seek(seconds: number): void
  destroy?(): void
  addListener(event: 'ready', cb: () => void): void
  addListener(event: 'playback_update', cb: (e: { data: PlaybackData }) => void): void
}

// What the card drives; all three players fit.
interface Player {
  loadUri(uri: string): void
  play(): void
  togglePlay(): void
  seek(seconds: number): void
  setVolume?(v: number): void
  destroy?(): void
  /** Takes a play() straight after loadUri(); the others drop it. */
  instant?: boolean
}

const SDK_NOTICE: Record<SdkError, string> = {
  account: 'Full songs in this player need a Spotify Premium account.',
  auth: "Spotify didn't let this account connect. While the site's Spotify app is in development mode, only listeners Andrew has added can log in.",
  init: "This browser can't run Spotify's player.",
  playback: "Spotify couldn't start playback here.",
}

interface SpotifyIFrameAPI {
  createController(
    el: HTMLElement,
    opts: { uri: string; width: string; height: string },
    cb: (controller: EmbedController) => void,
  ): void
}

declare global {
  interface Window {
    _spotifyIframeApi?: SpotifyIFrameAPI
    onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void
  }
}

type Backend = 'preview' | 'sdk' | 'embed'
const firstBackend = (): Backend => (isLinked() ? 'sdk' : usesEmbed() ? 'embed' : 'preview')

const SETTLE_MS = 350 // between loadUri() and play()
const TURN_MS = 3600        // of the song per turn of the record by hand, at least…
const TURNS = 12            // …and a long song goes by in this many
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

function fmt(ms: number) {
  const s = Math.floor((ms || 0) / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** `volumeBar`: not on phones, whose own buttons do that. `small` (upright phones): the bar only shows how far the song is. */
export default function SpotifyCard({ volumeBar, small }: { volumeBar: boolean; small: boolean }) {
  const hiddenRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<Player | null>(null)
  const [ready, setReady] = useState(false)
  const [isPaused, setIsPaused] = useState(true)
  const [started, setStarted] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [tracks, setTracks] = useState<QueueTrack[]>([])
  const [playlistMeta, setPlaylistMeta] = useState<PlaylistMeta | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [songCover, setSongCover] = useState<string | null>(null) // last fetched track cover (held across changes)
  const [volume, setVolume] = useState(musicVolume.get)
  const [scrub, setScrub] = useState<number | null>(null) // 0..1 while the bar or the record is dragged

  // Refs mirror state for the once-registered playback listener / queue control.
  const tracksRef = useRef<QueueTrack[]>([])
  const indexRef = useRef(0)
  const positionRef = useRef(0)
  const endGuardRef = useRef(false)

  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  // Load a queue index and play it.
  const goTo = (rawIdx: number) => {
    const ts = tracksRef.current
    const c = controllerRef.current
    if (!ts.length || !c) return
    const idx = ((rawIdx % ts.length) + ts.length) % ts.length
    indexRef.current = idx
    setCurrentIndex(idx)
    endGuardRef.current = true // suppress end-detect across the load transition
    c.loadUri(ts[idx].uri)
    if (c.instant) { c.play(); return }
    setTimeout(() => { try { controllerRef.current?.play() } catch { /* noop */ } }, SETTLE_MS)
  }

  const [embedKey, setEmbedKey] = useState(0)
  const [backend, setBackend] = useState<Backend>(firstBackend)
  const [sdkNotice, setSdkNotice] = useState<string | null>(null)

  // Logging in or out from the nav's Settings swaps the backend (stopped).
  useEffect(() => onLinkChange((linked) => {
    setReady(false)
    setIsPaused(true)
    if (!linked) rememberSpotifyChoice('skip')
    setBackend(linked ? 'sdk' : 'preview')
  }), [])

  // The same volume as the site's own music and the Music slider in Settings.
  useEffect(() => musicVolume.subscribe((v) => { setVolume(v); controllerRef.current?.setVolume?.(v) }), [])
  const hasVolume = backend !== 'embed'
  const lastVolume = useRef(START_VOLUME)
  const toggleMute = () => {
    if (volume > 0) { lastVolume.current = volume; musicVolume.set(0) } else musicVolume.set(lastVolume.current)
  }

  // ── Sharing the air with the background music (style/music.ts) ──────────
  // While Spotify plays, the site track fades out; when it stops, it fades
  // back in. Sound off in Settings pauses the song, and sound on picks it up
  // again; pressing play here with the sound off turns it on.
  const isPausedRef = useRef(true)
  useEffect(() => { isPausedRef.current = isPaused; duck(!isPaused) }, [isPaused])
  useEffect(() => () => duck(false), [])
  const silencedRef = useRef(false)
  useEffect(() => onSoundChange((on) => {
    if (on ? silencedRef.current && isPausedRef.current : !isPausedRef.current) controllerRef.current?.togglePlay()
    silencedRef.current = !on && !isPausedRef.current
  }), [])

  // ── First play asks: log in for full songs, or skip to previews ──────────
  const [askOpen, setAskOpen] = useState(false)
  const pendingRef = useRef<(() => void) | null>(null)
  const playAfterReadyRef = useRef(false)
  // Runs `action` now if the visitor already chose, else after they choose.
  const withChoice = (action: () => void) => {
    const go = () => { silencedRef.current = false; soundForPlayer(); action() }
    if (hasSpotifyChoice() || backend === 'sdk') { go(); return }
    pendingRef.current = go
    setAskOpen(true)
  }
  const onSkip = () => {
    setAskOpen(false)
    if (sdkNotice) { // after an SDK fallback: previews instead
      setSdkNotice(null)
      if (ready) goTo(indexRef.current); else playAfterReadyRef.current = true
      return
    }
    pendingRef.current?.(); pendingRef.current = null
  }
  const onCancel = () => { setAskOpen(false); setSdkNotice(null); pendingRef.current = null }
  // Rebuild the player: on the SDK after a Premium login, else a fresh embed
  // that picks up the new login cookie. Play once it's ready.
  const onLoggedIn = (viaSdk: boolean) => {
    setAskOpen(false)
    pendingRef.current = null
    playAfterReadyRef.current = true
    setReady(false)
    soundForPlayer()
    setBackend(viaSdk ? 'sdk' : 'embed')
    if (!viaSdk) setEmbedKey((k) => k + 1)
  }
  useEffect(() => {
    if (!ready || !playAfterReadyRef.current) return
    playAfterReadyRef.current = false
    goTo(indexRef.current)
  }, [ready])

  // ── Init: fetch the tracklist, then create the controller on the first uri ──
  // embedKey bumps rebuild the player (after a Spotify login, see onLoggedIn);
  useEffect(() => {
    let cancelled = false
    let ctrl: Player | null = null

    const onUpdate = (d: PlaybackData) => {
      positionRef.current = d.position
      setIsPaused(d.isPaused)
      setPosition(d.position)
      setDuration(d.duration)
      if (!d.isPaused) setStarted(true)

      // The index is owned by goTo()/auto-advance — we deliberately do NOT sync
      // it from playingURI. During a loadUri transition the OUTGOING track keeps
      // emitting updates with its own URI, which would flick the cover/title back
      // to the current track and then forward again once the new one starts.
      if (d.duration > 0 && d.position < d.duration - 2000) endGuardRef.current = false
      if (d.duration > 0 && d.position >= d.duration - 900 && !endGuardRef.current) {
        endGuardRef.current = true
        goTo(indexRef.current + 1)
      }
    }

    const init = async () => {
      let loaded: QueueTrack[] = []
      let meta: PlaylistMeta | null = null
      try {
        const d = await fetch('/api/playlist').then((r) => (r.ok ? r.json() : null)) as PlaylistMeta | null
        if (d && Array.isArray(d.tracks)) { loaded = d.tracks; meta = d }
      } catch { /* dev / offline → static fallback */ }
      if (cancelled) return
      tracksRef.current = loaded
      setTracks(loaded)
      setPlaylistMeta(meta)
      const initialUri = loaded[indexRef.current]?.uri || SPOTIFY.embedUri

      if (backend === 'preview') {
        const clips = new Map(loaded.flatMap((t) => (t.preview ? [[t.uri, t.preview] as const] : [])))
        if (clips.size < Math.max(1, loaded.length)) { setBackend('embed'); return } // Spotify left some out
        const c = createPreviewPlayer(clips, musicVolume.get(), {
          update: (d) => { if (!cancelled) onUpdate(d) },
          error: () => {
            if (cancelled) return
            playAfterReadyRef.current = !isPausedRef.current
            setReady(false)
            setIsPaused(true)
            setBackend('embed')
          },
        })
        ctrl = c
        controllerRef.current = c
        c.loadUri(initialUri)
        setReady(true)
        return
      }

      if (backend === 'sdk') {
        const c = createSdkController(musicVolume.get())
        ctrl = c
        controllerRef.current = c
        c.loadUri(initialUri)
        c.addListener('ready', () => setReady(true))
        c.addListener('playback_update', (e) => onUpdate(e.data))
        c.addListener('error', (kind) => {
          // Not usable for this account: explain, then play previews.
          if (kind === 'account' || kind === 'auth') unlink()
          c.destroy()
          setReady(false)
          setIsPaused(true)
          setSdkNotice(SDK_NOTICE[kind])
          setBackend('preview')
        })
        return
      }

      const make = (IFrameAPI: SpotifyIFrameAPI) => {
        if (cancelled || !hiddenRef.current) return
        IFrameAPI.createController(
          hiddenRef.current,
          { uri: initialUri, width: '1', height: '1' },
          (controller) => {
            if (cancelled) { controller.destroy?.(); return }
            ctrl = controller
            controllerRef.current = controller
            controller.addListener('ready', () => setReady(true))
            controller.addListener('playback_update', (e) => onUpdate(e.data))
          },
        )
      }

      if (window._spotifyIframeApi) {
        make(window._spotifyIframeApi)
      } else {
        window.onSpotifyIframeApiReady = (api: SpotifyIFrameAPI) => { window._spotifyIframeApi = api; make(api) }
        if (!document.querySelector('script[src*="spotify.com/embed/iframe-api"]')) {
          const s = document.createElement('script')
          s.src = 'https://open.spotify.com/embed/iframe-api/v1'
          s.async = true
          document.body.appendChild(s)
        }
      }
    }

    init()
    return () => { cancelled = true; ctrl?.destroy?.(); controllerRef.current = null }
  }, [embedKey, backend])

  // ── Lazy per-song cover (single-track lookup) ────────────────────────────────
  useEffect(() => {
    const t = tracks[currentIndex]
    if (!t) return
    let active = true // stale fetches are ignored, so we hold the prior cover until this lands
    fetch(`/api/track?id=${t.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d) => { if (active) setSongCover(d?.cover ?? null) }) // none: the playlist's, not the last song's
    return () => { active = false }
  }, [currentIndex, tracks])

  const current = tracks[currentIndex] || null
  const playlistName = playlistMeta?.name || SPOTIFY.track
  // The playlist introduces itself, cover and all, until its first song plays.
  const playlistBy = `By ${SPOTIFY.author}`
  const songTitle = (started && current?.title) || playlistName
  const songArtist = started && current ? current.artist : playlistBy
  const canPlay = ready && tracks.length > 0
  const playing = ready && !isPaused

  // ── The record ───────────────────────────────────────────────────────────────
  const discRef = useRef<HTMLCanvasElement | null>(null)
  const vinylRef = useRef<Vinyl | null>(null)
  const [turning, setTurning] = useState(false) // by hand
  const cover = (started && songCover) || playlistMeta?.cover || null
  useEffect(() => {
    if (!discRef.current) return
    const v = createVinyl(discRef.current)
    vinylRef.current = v
    return () => { v.destroy(); vinylRef.current = null }
  }, [])
  useEffect(() => { vinylRef.current?.art(cover, reduceMotion) }, [cover, reduceMotion])
  useEffect(() => { vinylRef.current?.play(playing) }, [playing])
  useEffect(() => { vinylRef.current?.spin(playing && !turning && !reduceMotion) }, [playing, turning, reduceMotion])

  // ── The title, dissolving from song to song like the status line ─────────────
  const titleRef = useRef<HTMLCanvasElement | null>(null)
  const lineRef = useRef<DitherLine | null>(null)
  useEffect(() => {
    if (!titleRef.current) return
    const line = createDitherLine(titleRef.current)
    lineRef.current = line
    return () => { line.destroy(); lineRef.current = null }
  }, [])
  useEffect(() => { lineRef.current?.show(songTitle, reduceMotion) }, [songTitle, reduceMotion])

  // ── Transport ────────────────────────────────────────────────────────────────
  const togglePlay = () => {
    if (isPaused) withChoice(() => controllerRef.current?.togglePlay())
    else controllerRef.current?.togglePlay()
  }
  const next = () => withChoice(() => goTo(indexRef.current + 1))
  const prev = () => {
    if (positionRef.current > 3000) seekTo(0)
    else withChoice(() => goTo(indexRef.current - 1))
  }
  // Short of the very end, which would skip to the next song.
  const seekTo = (v: number) => {
    const ms = Math.min(v * duration, Math.max(0, duration - 1000))
    setScrub(null)
    setPosition(ms)
    positionRef.current = ms
    controllerRef.current?.seek(Math.floor(ms / 1000))
  }
  const canSeek = canPlay && duration > 0
  const shown = scrub ?? (duration > 0 ? clamp01(position / duration) : 0)

  // Turning the record by hand: silent while held, like a real one.
  const grip = useRef<{ angle: number; turned: number; from: number } | null>(null)
  const angleAt = (e: ReactPointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2)
  }
  const grab = (e: ReactPointerEvent<HTMLElement>) => {
    if (!canSeek || e.button !== 0 || e.pointerType === 'touch') return // a finger scrolls the page
    e.currentTarget.setPointerCapture(e.pointerId)
    grip.current = { angle: angleAt(e), turned: 0, from: shown }
  }
  const twist = (e: ReactPointerEvent<HTMLElement>) => {
    const g = grip.current
    if (!g) return
    const a = angleAt(e)
    let by = a - g.angle
    by -= Math.PI * 2 * Math.round(by / (Math.PI * 2))
    g.angle = a
    g.turned += by
    if (!turning) {
      if (Math.abs(g.turned) < 0.08) return // still a click
      setTurning(true)
      controllerRef.current?.setVolume?.(0)
    }
    vinylRef.current?.turn(by)
    setScrub(clamp01(g.from + ((g.turned / (Math.PI * 2)) * Math.max(TURN_MS, duration / TURNS)) / duration))
  }
  const release = () => {
    if (!grip.current) return
    grip.current = null
    if (!turning) return
    if (scrub !== null) seekTo(scrub)
    controllerRef.current?.setVolume?.(volume)
  }
  // Runs after release, so a turn isn't also a click.
  const clickDisc = () => { if (turning) setTurning(false); else if (canPlay) togglePlay() }

  return (
    <>
      <SpotifyPrompt open={askOpen || !!sdkNotice} notice={sdkNotice} onLoggedIn={onLoggedIn} onSkip={onSkip} onCancel={onCancel} />
      {/* Hidden Spotify API mount — createController() replaces the inner node
          with its <iframe>; the 0×0 overflow-hidden wrapper clips it away. */}
      <div aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' }}>
        <div ref={hiddenRef} style={{ position: 'absolute', width: '1px', height: '1px' }} />
      </div>

      <div className="ab-tile ab-tile-hover player" data-now={playing ? songTitle : ''} role="group" aria-label="Spotify player">
        {/* The buttons and bar beside it do the same for keyboards. */}
        <div
          className="player-disc"
          aria-hidden="true"
          data-cursor-pill={canPlay ? 'ring' : undefined}
          data-ringed={playing ? '' : undefined}
          onPointerDown={grab}
          onPointerMove={twist}
          onPointerUp={release}
          onPointerCancel={() => { release(); setTurning(false) }}
          onClick={clickDisc}
        >
          <canvas ref={discRef} data-warp="bend" />
        </div>

        <div className="player-side">
          <div className="player-head">
            <p className="sr-only" aria-live="polite">{songTitle}</p>
            <div className="player-title" aria-hidden="true"><canvas ref={titleRef} data-glow className="absolute inset-0 h-full w-full" /></div>
            <p className="player-artist">{songArtist}</p>
          </div>

          <div className="player-seek">
            {small ? <div className="player-line-only"><span style={{ width: `${shown * 100}%` }} /></div> : <PlayerSlider
              label="Playback position"
              text={`${fmt(shown * duration)} of ${fmt(duration)}`}
              value={shown}
              step={duration > 0 ? 5000 / duration : 0}
              disabled={!canSeek}
              onInput={setScrub}
              onCommit={seekTo}
              onCancel={() => setScrub(null)}
            />}
            <p><span>{fmt(shown * duration)}</span><span>{duration > 0 ? fmt(duration) : '–:––'}</span></p>
          </div>

          <div className="player-controls">
            <button type="button" className="player-btn" data-cursor-pill="disc" disabled={!canPlay} onClick={prev} aria-label="Previous song">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14L2 12zM22 5v14l-10-7z" /></svg>
            </button>
            <button type="button" className="player-btn player-play" data-cursor-pill="disc" disabled={!ready} onClick={togglePlay} aria-label={isPaused ? 'Play' : 'Pause'}>
              <span className="player-glyph" data-playing={playing || undefined} aria-hidden="true"><i /><i /></span>
            </button>
            <button type="button" className="player-btn" data-cursor-pill="disc" disabled={!canPlay} onClick={next} aria-label="Next song">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14l10-7zM2 5v14l10-7z" /></svg>
            </button>
          </div>

          {hasVolume && volumeBar && (
            <div className="player-volume">
              <button type="button" className="player-btn" data-cursor-pill="disc" onClick={toggleMute} aria-label="Mute" aria-pressed={volume === 0}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 9v6h4l6 5V4L7 9z" />
                  {volume === 0
                    ? <path className="player-line" d="M16.5 9.5l5 5m0-5l-5 5" />
                    : <path className="player-line" d={volume > 0.5 ? 'M16.5 9a4.2 4.2 0 0 1 0 6M19 6.2a8.2 8.2 0 0 1 0 11.6' : 'M16.5 9a4.2 4.2 0 0 1 0 6'} />}
                </svg>
              </button>
              <PlayerSlider label="Music volume" text={`${Math.round(volume * 100)}%`} value={volume} step={0.05} onInput={musicVolume.set} />
            </div>
          )}
        </div>

        <a
          className="player-btn player-link"
          href={playlistMeta?.url || SPOTIFY.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${playlistName} on Spotify`}
          data-cursor-pill="disc"
        >
          <img src="/icons/white/spotify.svg" alt="" draggable="false" />
        </a>
      </div>
    </>
  )
}
