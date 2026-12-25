# Architecture & Maintenance Guide

Single-page portfolio: **React 19 + Vite**, **Tailwind v4** (CSS-first config in
`src/index.css`), **Framer Motion** for all animation, **Lenis** for smooth
scroll, **Three.js** for the WebGL fluid background. No router — the whole site
is five sections stacked in one scroll ([src/App.tsx](src/App.tsx)).

For the visual style (frosted glass over the fluid background) and the
ink-dissolve motion language, see [README.md](README.md) and § "Glass style"
below — README stays the reference for `useInkFilter` / `InkDissolve` tuning.

```
Hero → About → Projects → Gallery → Contact
```

---

## 1. App shell & global systems

Everything global is mounted once in `App.tsx`:

| System | Files | What it does |
| --- | --- | --- |
| Smooth scroll | `hooks/useLenis.ts`, `context/LenisContext.ts` | One Lenis instance driven by rAF; a context ref (`useLenisContext()`) lets sections read `lenis.scroll`, listen to scroll events, `scrollTo()`, and `stop()/start()` (lightbox). Reduced motion keeps Lenis (sections depend on its events) but disables smoothing. |
| Section registry | `config/sections.ts` | **Single source of truth** for section ids, nav labels, theme colours, and landing offsets. Header + Contact both navigate through `goToSection()`. |
| Loading gate | `context/LoadingContext.ts`, `components/LoadingScreen.tsx` | `App.tsx` gates on two signals — `document.fonts.ready` and the fluid gradient's `onReady` callback (fired after `FluidScene.prewarm()`, or immediately under reduced motion). Below-fold sections (About/Projects/Gallery/Contact) don't mount until both fire, so their layout cost doesn't compete with the WebGL prewarm; `LoadingScreen` covers the page meanwhile and ink-dissolves away (min 800ms display). On a first visit it also asks Sound on / Stay silent (two glass pills under the logo) and waits for the answer. |
| Page transition | `context/TransitionProvider.tsx`, `context/TransitionContext.ts`, `components/PageTransition.tsx` | `navigate(href, opts, color)` raises a fixed veil (backdrop blur + section-tinted ink dissolve, 600 ms), performs an instant Lenis jump under cover, then dissolves away. A ref lock prevents re-entry mid-transition. Mobile skips the backdrop blur and renders the dissolve via `InkVeilCanvas` (GPU shader) instead of the SVG filter. |
| Global nav | `components/SiteHeader.tsx` | Morphing glass pill: full bar on Hero (monogram, links, sound toggle), collapses to a monogram + scroll-progress ring after, re-expands after a 1s hover (`EXPAND_DELAY`), so clicking the monogram opens the menu without throwing the bar open first. The monogram opens the StyleMenu on every screen size (via `style/menuSignal.ts`); the bar links are the compact shortcut form of the same nav. Light/dark text derives from the **gradient's** top base colour (`SECTION_PALETTES`), not `themeRgb`. Hovering a link previews that section's palette in the background (via `gradient/hoverSignal.ts`, only while Hero is centred). |
| Style menu | `components/StyleMenu.tsx` | Full-screen game-style menu — the expanded form of the nav, opened by the header monogram (every screen size) or the M key. The screen frosts over (translucent navy + 28px backdrop blur), big Nevera items with a glass pill that glides to the selection, keyboard nav; navigates via `goToSection()`. z 9000, under the transition veil. One of Andrew's paintings (`style/Cutout.tsx`, chosen per highlighted item by `MENU_FIGURES` in `data/cutoutsData.ts`) stands on the right and cross-fades as the highlight moves. |
| Sound effects | `style/sfx.ts`, speaker button in `SiteHeader.tsx`, `components/style/SettingsPanel.tsx` | Synthesized Web Audio UI sounds (no files): `tick(step)` for selection moves (pitched on a pentatonic scale), `confirm()` for clicks/Enter, `open()`/`close()`/`wipe()` noise swooshes for the menu and page transition. OFF until the visitor opts in: first-time visitors get a Sound on / Stay silent choice on the loading screen (which waits for it), and the speaker icon at the expanded nav bar's right end (`components/style/SoundIcon.tsx`: waves pulse while on, the strike draws in when off, every click punches and bursts; still under reduced motion) or Settings in the game menu changes it later; the speaker's cursor label opens leftward via `data-cursor-side="left"`; choice persists in localStorage. Hooked in StyleMenu, SiteHeader links, PageTransition. |
| Music + volume | `style/music.ts`, `components/about/SpotifyPrompt.tsx`, `public/audio/bgm.mp3` | Background track (128 kbps, looped with a faded seam) that follows the sound switch with Web Audio gain fades; it ducks (fades out and pauses) while the Spotify player plays and fades back after. The Spotify card never autoplays; its first play asks "log in for full songs or skip to previews" (remembered in localStorage `spotify-choice`; "I'm logged in" rebuilds the embed). The game menu's last entry, Settings (`SettingsPanel`), has Sound on/off plus Music (`setMusicVolume`, `riot-music-volume`) and Effects (`sfx.setVolume`, `riot-volume`) sliders, keyboard-driven like the menu (↑↓ row, ←→ adjust, Esc back). |
| Spotify Premium player | `components/about/spotifyAuth.ts`, `spotifySdk.ts`, `public/spotify-callback.html`, `api/spotify-client.ts` | "Log in with Premium" in SpotifyPrompt runs OAuth PKCE in a popup (no secret; tokens in localStorage `spotify-token`, auto-refreshed), then SpotifyCard swaps the embed for the Web Playback SDK behind the same controller interface: full songs, and the Music slider sets Spotify's volume. Not Premium / not allowlisted / revoked → back to the embed with a notice. Skippers keep the embed, whose volume only follows the device; the prompt says so and points to Settings, whose Spotify row (shown when a Client ID is set) logs in ("Previews" → "Premium") or out at any time. `onLinkChange` keeps the row and the card in step. |
| Fluid background | `components/gradient/*` | One fixed WebGL2 canvas at `z-index:-1` behind the whole site (details below). |
| Custom cursor | `components/Cursor.tsx` | Fine-pointer only. Blend-difference dot; scales on interactive elements; swaps to a cream label pill over `[data-cursor-label]` (opens leftward with `data-cursor-side="left"`); `[data-cursor-hint]` shows a one-time "Click me!" teaching hint. |
| Active section | `hooks/useActiveSection.ts` | Which section holds the viewport centre + hysteresis "settled" flag — drives the header morph, mirrors the gradient's palette math. |

### The fluid gradient (`components/gradient/`)

- `FluidGradient.tsx` — React shell: canvas, pointer/touch feed, palette
  selection per frame, mobile downscaling (~30 fps, half-res), prewarm on load
  (`scene.prewarm()` runs a batch of sim steps before the first paint, then
  calls the loading gate's `onReady`), static frame under reduced motion
  (calls `onReady` immediately), pause when tab hidden. Falls back to the
  CSS cream body if WebGL2/float buffers are missing.
- `three/FluidScene.ts` — renderer + composite pass (base gradient → ink by dye
  density, refraction, film grain).
- `three/Simulation.ts` — stable-fluids solve (splat → divergence → Jacobi →
  gradient subtract → advect) on half-float ping-pong targets.
- `three/ShaderPass.ts` / `three/shaders.ts` — fullscreen-quad plumbing + GLSL.
- `gradientConfig.ts` — **all tuning lives here**: `SECTION_PALETTES`
  (per-section `base` 2-stop gradient, `ink` accent, `energy` stir level), `SIM`
  (resolution, forces, dissipation), `GRADIENT` (seam fade, grain).
- `paletteSelect.ts` / `colors.ts` / `ambient.ts` — pure helpers (palette
  crossfade by viewport centre, colour lerp, Lissajous drift points). These have
  unit tests in `test/*.test.mjs` (`node test/<file>` to run).

### Z-index map

| Layer | z |
| --- | --- |
| Fluid gradient canvas | -1 |
| Section content | 0–5 |
| Projects/About sticky content | normal flow |
| Gallery fixed stage | 50 |
| SiteHeader | 200 |
| Gallery lightbox | 200 (mounts after header, sibling stacking) |
| PageTransition veil, Cursor | 9999 |
| LoadingScreen veil | 10000 (above everything, including PageTransition) |

---

## 2. Design system (src/index.css)

Tailwind v4 — tokens are declared in the `@theme` block and become both
utilities (`text-cream`, `font-display`, `text-label`…) and CSS vars
(`var(--text-body)`) for inline style objects.

**Type scale** (single source of truth, `--text-*`):
`hero` (fluid, wordmark only) · `section` (fluid display) · `title` · `body`
(fluid 12→14 px) · `label` (11 px, tracked uppercase) · `meta` (10 px).

**Fonts**: `--font-display` Nevera (self-hosted, preloaded in index.html) ·
`--font-sans` DM Sans · `--font-mono` IBM Plex Mono · `--font-heading`
Instrument Sans. Google Fonts loads the latter three (+ Abril Fatface as the
display fallback).

**Colours**: cream (#FFF), cobalt family (#1B3A8C…), ink. Sections are mostly
transparent — the gradient IS the background colour system. `--color-riot`
(name kept from the Persona era) is the site accent that Projects swaps per
card; `--color-slab` is the dark glass tint.

**The glass material** — the one surface recipe the whole UI shares (bento
tiles `.ab-tile`, navbar pill, project cards, menu hints, Settings, Spotify
prompt; `.glass` / `.glass-strong` / `.glass-pill` in index.css):

```css
border: 1px solid rgba(255,255,255,0.18);
background: rgba(18,22,46,0.40);
border-radius: 22px;
backdrop-filter: blur(16px);
box-shadow: 0 8px 30px rgba(8,12,40,0.18);
```

Hover (pointer devices): corners sharpen to 0, background darkens
(`.ab-tile-hover`). If you add a new card anywhere, reuse these values.

**Component CSS sections** in index.css, in order: font + tokens → Lenis →
body/selection/cursor → About bento grid (`.about-bento`, `.ab-*`) → icon
buttons (`.icon-btn`) → Spotify equalizer → focus-visible + reduced-motion →
Gallery stage/pieces/lightbox (`.gallery-*`) → glass kit (`.glass*`,
tech flip cards, stack badges, nav speaker, Settings sliders, Hero eyebrow).

**Accessibility baseline** (keep when editing): `:focus-visible` outlines
(cream on dark sections), `prefers-reduced-motion` kills animations globally
and every component has an explicit reduced path, `inert` on the bento until
assembled, sr-only Gallery heading, aria labels on all icon-only controls,
`MotionConfig reducedMotion="user"` in App.

---

## 3. Sections

### Hero (`Hero.tsx`, `hero/HeroWordmark.tsx`)
100vh, transparent. "PORTFOLIO 2026" eyebrow (one-shot InkReveal) + the
"ANDREW JIANG" wordmark: an inlined SVG (one `<path>` per letter, exported from
the design file — no font dependency) with per-glyph mouse repulsion in SVG
user space and an ink-dissolve entrance. The same component is reused in
Contact. To change the wordmark you must re-export the letter paths into
`LETTERS` (viewBox 1440×151).

### About (`About.tsx` + `about/*`) — the big one
A **700vh** container whose first 600vh drive `progress` 0→1 via a Lenis
listener; a sticky 100vh child renders everything. Phases:

1. **0→0.15** Gallery wall: white panel + `GridMontage` (art grid, profile
   dead-centre; per-ring size/opacity/tilt, per-card ink reveal on viewport
   entry).
2. **0.15→0.32** Outer cards ink-dissolve away ring by ring; the white panel
   fades (flat fill → honest opacity fade).
3. **0.30→0.48** Portrait flight: an overlay `<img>` takes over the centre
   cell's exact rect and morphs (real box, not transform scale) to the measured
   bento profile-tile rect, shell (radius/border/shadow) interpolating
   cell-look → tile-look.
4. **0.50→0.66** `AboutBento` tiles assemble (staggered scrubbed ink dissolves,
   `Assemble` wrapper, starts 0.50/0.52/…/0.60).

Bento tiles: tagline + resume + **DogPet** (sprite-sheet pixel dog, compositor
`steps()` animation, click to pet) · profile (flight landing site) ·
**TechMosaic** (packed icon grid; click a small cell to promote it to 2×2) ·
**TypewriterBio** · **StatusTicker** (rotating status) · **SpotifyCard**
(real queue player: tracklist from `/api/playlist`, per-song covers from
`/api/track`, hidden Spotify iframe controller, ink-dissolve cover swaps) ·
socials. Layout is pure CSS grid (`.about-bento` in index.css) with
desktop / portrait-tablet / mobile template variants; on mobile the
taller-than-viewport grid pans vertically with leftover scroll.

### Projects (`Projects.tsx`, `projects/ProjectCard.tsx`)
Normal-flow section (no pinning). "Selected Projects" heading + one glass card
per entry of `works` (`data/projectsData.ts`), each wrapped in an `InkReveal`.
Card: 12-col grid — sticky info column (title/subtitle/year/role/stack badges/
CTA link) + parallax image (120%-tall, drifts −10%). Optional `hoverThumbnail`
crossfades through the ink filter on hover.
Colour coding: each `works` entry's `accent` takes over from cobalt while its card
crosses the middle of the screen (`style/accent.ts` sets `--color-riot` on
`<html>`, animated via `@property`, and FluidGradient eases the Projects fluid
ink toward it); leaving the section restores cobalt.

### Gallery (`Gallery.tsx`, `gallery/GalleryLightbox.tsx`, `data/galleryData.ts`)
"Drifting print-desk": a **240vh** scroll-pinned section whose visible stage is
a **fixed** full-viewport layer (z-50) that fades/dissolves in over the seam
from Projects and out toward Contact. Pieces are absolutely placed from
`DESKTOP_SPOTS` / `MOBILE_SPOTS`, sized by tier (S/M/L) at their true aspect
ratio, and have three nested transforms: scroll entry/exit → drag (constrained
to the stage) → ambient drift (deterministic per-piece Lissajous, paused on
hover/drag). Pointer-down raises a piece; tapping the front-most piece opens
the lightbox (Lenis stops while open). Mobile: the stage widens to 200vw inside
a native horizontal scroller. The last spot is the "View All" card (flips to
"Coming Soon").

### Contact (`Contact.tsx`)
Min-100vh, transparent. Mail / tagline / socials row (InkReveals) above the
reused `HeroWordmark`, with a second `DogPet` that drops in from the top of the
viewport (`spawnDrop`). Socials come from `SOCIALS` in aboutData — one edit
updates the bento tile and the footer.

### API (`api/`, Vercel functions)
`/api/playlist` harvests the public Spotify embed's `__NEXT_DATA__` (no auth) →
name, cover, ordered tracklist. `/api/track?id=` uses Client Credentials
(`SPOTIFY_CLIENT_ID/SECRET` in `.env`) for per-song covers. In dev,
`vite.config.ts` serves these in-process so plain `npm run dev` works; both
degrade gracefully (card falls back to static `SPOTIFY` data).

---

## Sterling style — where each piece lives

| Piece | Files |
| --- | --- |
| Background | `gradient/three/shaders.ts` `COMPOSITE`: the fluid field sampled three times with red/blue pushed apart (chromatic aberration, swells round the moving cursor and in fast flow), then each channel quantised with an 8×8 Bayer matrix on a 2px grid. Knobs: `GRADIENT.DITHER_CSS_PX`, `DITHER_LEVELS`, `ABERRATION`, `ABERRATION_HOT`, `GRAIN` in `gradientConfig.ts`; monochrome `SECTION_PALETTES` (bone Hero/Projects/Contact, ink About/Gallery) |
| Type | `--font-display` = UnifrakturMaguntia (self-hosted, `public/font/`), never upper-cased; DM Sans body; IBM Plex Mono for lower-case labels. The Hero/Contact wordmark is outlined from the same font by `node scripts/build-wordmark.mjs` → `hero/wordmarkGlyphs.ts` |
| Surfaces | `--panel-*` tokens in `:root`: near-opaque ink, hairline bone keyline, 2px corners, no blur. `.ab-tile`, `.glass` / `.glass-strong` / `.glass-pill` (names kept), `SiteHeader` bar, `ProjectCard` |
| Chrome + split | `--chrome` flat silver fill (menu selection bar, solid buttons, slider thumbs, cursor label); `--ca-red-rgb` / `--ca-cyan-rgb` and `.ca-hover` / `.ca-on` for red/cyan hover splits (wordmark letters, card titles, buttons, gallery prints) |
| Type in the shader | Any `g[data-gl-text]` (the wordmark) is traced every frame into a canvas at its live screen position (`FluidGradient.drawText`) and composited in `COMPOSITE` after the dither: crisp at rest, rippled by the flow's velocity and fringed red/cyan along it where the cursor stirs (`TEXT_WARP`, `TEXT_SPLIT`, `MOBILE_TEXT_FLOW`). The DOM letters turn transparent (`html[data-gl-text="on"]`) but stay for screen readers. Reduced motion keeps the DOM letters with a static red/cyan `<use>` split. The Hero name is stacked (`STACKED` layout) and holds still (`elastic={false}`); Contact keeps the one-line, springy version |
| Hero → About | Ink flood: `COMPOSITE` `uFlood` / `uFloodOrigin` (set each frame by `FluidGradient` `updateFlood()` from the Hero's scroll and About progress 0.27→0.39); the name melts in the same pass. The art wall then develops out of the dither, scrubbed by scroll (`about/DitherDevelop.tsx`, `DEVELOP_*` in `GridMontage.tsx`). Reduced motion: a flat ink panel in `About.tsx` |
| Ornament | spinning logo (`/favicon/logo.svg`, `.star-spin`, Hero); `.dither` overlay class (menu veil) |
| Menu figures | `data/cutoutsData.ts` (`CUTOUT_TREATMENT = 'glass'`: plain cutouts) with a red/cyan drop-shadow split in `StyleMenu` |

The site wore the July glassmorphism look again from Dec 16 to Dec 24, 2026
(PR #13), before this restyle.
The site wore a Persona 5 inspired "riot" style from Oct 18 to Dec 16, 2026
(PR #3 onward). Its keyline / halftone cutout bakes are still in
`public/art/cutouts/` (`-colour`, `-halftone`) if a figure ever needs them.

---

## 4. How to update things (recipes)

### Add / edit a project
1. Drop a thumbnail in `public/thumbnail/` — `.webp`, **≤1152px wide** (2× the
   576×420 display frame; the frame crops to `aspect-576/420`, image renders
   120% tall for parallax). Downscale with
   `node scripts/optimize-art.mjs convert public/thumbnail/<in> public/thumbnail/<out>.webp 1152`.
   `hoverThumbnail` (e.g. a gif) only downloads on first hover, so it can be
   heavier — but keep it sane.
2. Add an object to `works` in [src/data/projectsData.ts](src/data/projectsData.ts):
   `title`, `subtitle`, `tech: []`, `year`, `role`, `github`/`live` (CTA shows
   "Launch Website" if `live`, else "View Code" if `github`), `thumbnail`,
   optional `hoverThumbnail` (e.g. a gif) for the hover crossfade, optional
   `accent` (hex; dark enough for cream text) for the colour coding.
3. Stack badges: if a `tech` label has no entry in `TECH_ICON_MAP`
   ([ProjectCard.tsx](src/components/projects/ProjectCard.tsx)), it renders as a
   2-letter chip. To give it an icon, add the svg to `public/icons/default/`
   (and `white/` if it should also join the About Tech Stack tile) and map
   the label → filename there. Prefer a one-colour [Simple Icons](https://simpleicons.org)
   path in the brand colour; for marks Simple Icons doesn't carry (Adobe,
   Flet), copy the blocky lettered box of `photoshop.svg`. Badges hop and tilt
   on hover and tick via `data-sfx`.
4. Order in the array = order on the page. Keep the GitHub CTA card last.

### Art cutouts (menu figures)
1. Cut the figure out of the painting into a transparent PNG (BiRefNet via
   `rembg` does well on painted figures; clean the edge in your art app).
   Feet or crop point at the bottom, figure facing left, no floor shadow.
   Pencil / pen sketches on white paper: keep the paper inside the figure
   and turn the loose ink (speed lines, dust) into its own alpha, so the
   lines float over the menu without a white box around them.
2. Bake it: `python scripts/bake-cutout.py <cutout>.png public/art/cutouts/<name> 1600`
   writes `<name>-glass.webp` (the one the site uses: plain cutout) plus the
   Persona-era `<name>-halftone.webp` and `<name>-colour.webp` (keyline, hard
   shadow); all transparent around, ~80-320 KB each.
3. Register it in `CUTOUTS` in [src/data/cutoutsData.ts](src/data/cutoutsData.ts)
   and pick the items it stands behind in `MENU_FIGURES`. Wide pieces get
   a smaller `size` and a `right` offset so they stay on screen.
   `CUTOUT_TREATMENT` switches every figure between the treatments.

### Add artwork to the Gallery
1. Export as `.webp` into `public/art/`, **downscaled** — oversized sources lag
   the About/Gallery transitions (decode + composite cost scales with source
   pixels, and everything renders over the live WebGL gradient). Targets
   (longest edge): gallery artworks 1600px · About-wall-only art 800px ·
   `profile.webp` 1400px. Use
   `node scripts/optimize-art.mjs convert public/art/<f> public/art/<f> 1600 0.82`
   (untracked script, puppeteer-based; `probe` lists every file's dims + KB).
2. Add an entry to `artworks` in [src/data/galleryData.ts](src/data/galleryData.ts)
   with a unique `id`, `medium` label (shown on hover + lightbox), `src`, and
   the file's **real** `w`/`h` (pieces and the lightbox use this aspect ratio).
3. There must be one scatter spot per artwork **plus one** trailing spot for
   the View All card: if you now have more artworks than spots, append a
   `{ x, y, t }` entry to **both** `DESKTOP_SPOTS` and `MOBILE_SPOTS` in
   [Gallery.tsx](src/components/Gallery.tsx) (x/y are % of the stage, `t` is
   the size tier S/M/L). The View All card always takes the last spot.
4. Artwork order in `artworks` = spot order, and the lightbox browses in that
   order.

The About gallery wall is separate: it shows `GRID_IMAGES` (desktop 5×3) /
`GRID_IMAGES_MOBILE` (3×3) from `aboutData.ts` — swap paths there, keep
`profile.webp` at the `GRID_PROFILE_INDEX` position (the flight depends on it).

### About bento content
All text/data in [src/data/aboutData.ts](src/data/aboutData.ts):
`TAGLINE_SEGMENTS` (per-word weight/italic/break), `BIO_PARAGRAPHS`
(typewriter), `RESUME_URL` (file at `public/docs/resume.pdf`), `STATUS_ITEMS`,
`SOCIALS`, `SPOTIFY` (playlist id + fallbacks). `TECH_STACK`: `id` doubles as
the icon filename in `public/icons/white/` + `public/icons/default/` (white =
rest, colour = hover; `noWhite: true` if only a colour svg exists). Each cell
is a two-sided card: `alt` is the logo on its back, and TechMosaic flips one
card every 1.7s (paused on hover), so 12 cells cycle through all 24 skills.
**Order matters** — the four `big: true` anchors at positions 1/4/6/9 tile the
4×6 desktop grid hole-free; re-check visually if you reorder.

### Add a whole section
1. Create the component, render it in `App.tsx`, give the root element an
   `id`.
2. Register it in `SECTIONS` ([src/config/sections.ts](src/config/sections.ts))
   with label, `themeRgb` (veil tint), and `scrollOffsetVh` if navigation
   should land past its top.
3. Add a palette entry in
   [gradientConfig.ts](src/components/gradient/gradientConfig.ts) —
   `SECTION_PALETTES` keys must cover every section id (header light/dark logic
   and the background both read it).

### Tune the background
Everything is in `gradientConfig.ts`: section colours (`SECTION_PALETTES`),
liveliness (`energy` per section, `SIM.AMBIENT_FORCE`), calmness/perf
(`SIM.RES*`, `JACOBI*`), grain (`GRADIENT.GRAIN`). Drift paths are in
`ambient.ts`. After palette changes run `node test/gradientConfig.test.mjs`
(it sanity-checks luminance/contrast assumptions).

---

## 5. Dev workflow

```bash
npm run dev      # Vite + in-process /api/* (needs .env for Spotify covers)
npm run lint     # ESLint (react-hooks rules on)
npm run build    # production build
node test/<f>    # gradient unit tests (ambient/colors/gradientConfig/paletteSelect)
```

Deploys on Vercel: static build + `api/` functions; set `SPOTIFY_CLIENT_ID` /
`SPOTIFY_CLIENT_SECRET` in the dashboard.

Spotify Premium login (developer.spotify.com/dashboard, same app as
`SPOTIFY_CLIENT_ID`): tick **Web Playback SDK** and **Web API** under APIs
used, and add each origin's `/spotify-callback.html` as a Redirect URI (the
live domain, any Vercel preview you test on, and
`http://127.0.0.1:5173/spotify-callback.html` for dev; Spotify rejects
`localhost`, so open the dev site at 127.0.0.1). While the app is in
Development Mode, only accounts added under **User Management** can log in;
everyone else falls back to the embed.

Known trade-offs (deliberate): one ~950 kB JS bundle (three + framer-motion,
no code-splitting — fine for a single-page site, split `three` first if it ever
matters); SVG ink filters rasterize on CPU (see README perf note); the Spotify
playlist harvest reads an undocumented embed payload and degrades gracefully.
