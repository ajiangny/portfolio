# Architecture & Maintenance Guide

Single-page portfolio: **React 19 + Vite**, **Tailwind v4** (CSS-first config in
`src/index.css`), **Framer Motion** for all animation, **Lenis** for smooth
scroll, **Three.js** for the WebGL fluid background. No router — the whole site
is five sections stacked in one scroll ([src/App.tsx](src/App.tsx)).

For the visual style see [DESIGN.md](DESIGN.md), and for the motion system
[README.md](README.md).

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
| Loading screen | `index.html`, `public/intro.js`, `components/LoadingScreen.tsx`, `App.tsx`, `gradient/introSignal.ts` | The cover is plain markup, and `intro.js` draws its logo out of dither grains in a worker (OffscreenCanvas; on the page where there is none), so it is up before the site's script and nothing the site does can hold it up. `App.tsx` waits for the fonts and the fluid gradient's `onReady` (after `FluidScene.prewarm()`), mounts the sections below one at a time, then waits for frames to run on time. `LoadingScreen` then lets the logo finish and fades the cover; the background only starts drawing at that point (`introOpened`). Reduced motion: a still logo |
| Page transition | `context/TransitionProvider.tsx`, `context/TransitionContext.ts`, `components/PageTransition.tsx`, `components/rippleVeil.ts` | `navigate(href, opts, color, origin)` spreads a dithered ripple in the section's colour from the click, jumps with Lenis once it reports full cover, then opens a second ripple from the same point. The wordmark bends just ahead of it (`gradient/pulseSignal.ts`). No re-entry mid-transition. Reduced motion or no WebGL: a plain fade. |
| Title morph | `WORDS` in `hero/wordmarkGlyphs.ts`, `updateWords()` in `FluidGradient.tsx`, `inkType` in `three/shaders.ts` | Over the hero, hovering a nav entry thins the name into ink and dither cells that gather into that section's name; leaving brings the name back. The DOM title stays "Andrew Jiang". `MORPH_S` in `gradientConfig.ts`. |
| Pulse | `pulseAt` in `three/shaders.ts`, `pulse()` in `FluidGradient.tsx` | A ripple that bends and fringes the wordmark, liquid and artwork: in full from a click on empty ground, faintly from the centre when the artwork changes over the hero by itself. `PULSE_*` in `gradientConfig.ts`. |
| Artwork in the background | `data/sectionArt.ts`, `gradient/artCloseup.ts`, `artTone` in `three/shaders.ts` | The dither gathers into a close-up chosen per section, or for the nav entry under the pointer. Those previews go dark, light, dark, light (`PREVIEW_PALETTES`), Contact's whatever the hour. The hero opens clean for `ART_FIRST_S` (or until a click), then draws from `HERO_ART` at random every `ART_HOLD_S` or on a click, spreading from it. Off with reduced motion; strength and timing are `ART_*` in `gradientConfig.ts`. |
| Global nav | `components/SiteHeader.tsx`, `gradient/toneSignal.ts` | Set like a museum wall label, no bar: AJ monogram top-left (goes Home), section list + Settings top-right. Past Hero the list folds to the current entry and unfolds on hover, focus or click; phones show monogram + current entry, which opens a panel with the sections and settings. Settings (gothic gear, `style/GearIcon.tsx`; rows in `style/SettingsPanel.tsx`: sound, music, effects, Spotify) is an ink panel under the list; Esc or a click outside closes it. Each entry is ink or bone by what is behind it: FluidGradient samples the canvas after a draw and answers `toneSignal.probe`; DOM that passes under it can set `data-nav-tone` (project pictures). Nothing sits behind the type on desktop (a halo of the ground's tone, stronger over `data-nav-tone` content); nor on phones, where in About and Work what scrolls under it fades into the ground's tone (`data-fades`). The entry the cursor's pill is under carries `data-inked` (`Cursor.tsx`), which turns its type over. Hovering a link previews that section's palette in the background (via `gradient/hoverSignal.ts`, only while Hero is centred). |
| Sound effects | `style/sfx.ts`, `components/style/SettingsPanel.tsx` | Synthesized Web Audio UI sounds (no files): `tick(step)` for selection moves (pitched on a pentatonic scale), `confirm()` for clicks/Enter, `open()`/`close()`/`wipe()` noise swooshes for the nav panel and page transition. OFF until the visitor turns them on in Settings in the nav; choice persists in localStorage. Hooked in SiteHeader, PageTransition. |
| Music + volume | `style/music.ts`, `components/style/SettingsPanel.tsx`, `public/audio/bgm.mp3` | One switch, Sound, covers everything: the site's track, the Spotify player and the effects. Under it are two remembered volumes: Music (`musicVolume`, 25% until the visitor changes it: the site's track and the Spotify player alike, and the same value as the slider on the player; `LEVEL` / `CLIP_LEVEL` keep the two equally loud) and Effects (`sfx.setVolume`). The site track (128 kbps, looped with a faded seam) fades with Web Audio gain; it steps aside while the player plays (`duck`) and while the tab is hidden. Sound off pauses the player, sound on resumes it. Pressing play with the sound off turns it on for this visit, for the player only (`soundForPlayer`): the site track stays out until the visitor flips the switch. |
| Spotify playback | `components/about/previewPlayer.ts`, `spotifySdk.ts`, `spotifyAuth.ts`, `SpotifyPrompt.tsx`, `public/spotify-callback.html`, `api/spotify-client.ts` | Three players behind one interface. Usual: the 30-second clips from `/api/playlist`, played on the page (volume, fades). "Log in with Premium" (the first play asks; also Full songs in Settings, shown when a Client ID is set) runs OAuth PKCE in a popup (no secret; tokens in localStorage `spotify-token`, auto-refreshed) and switches to the Web Playback SDK; not Premium / not allowlisted / revoked goes back to the clips with a notice. Spotify's hidden embed is left for a login on spotify.com when there is no Client ID, and for when a clip is missing or refused; it has no volume, so the slider hides. `onLinkChange` keeps Settings and the card in step. |
| Fluid background | `components/gradient/*` | One fixed WebGL2 canvas at `z-index:-1` behind the whole site (details below). |
| Custom cursor | `components/Cursor.tsx` | Fine-pointer only. Blend-difference ink drop, one liquid outline traced each frame (`style/goo.ts`): swells on interactive elements, drags a trail as long as the pointer is fast, and melts into a solid pill behind the nav entries, or a round seal behind the monogram and gear (`[data-cursor-pill]`, `="round"`, painted into the nav's `[data-cursor-goo]` path); on the Spotify player it is `="disc"` over buttons, `="ring"` round the record and `="bead"` on the bars; swaps to a cream label pill over `[data-cursor-label]` (opens leftward with `data-cursor-side="left"`); `[data-cursor-hint]` shows a one-time "Click me!" teaching hint. |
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
- **What keeps it fast:** `CELLS` works the picture out once per dither cell and `COMPOSITE` scales it up, so only
  the type is worked out for every px, and only inside `setTypeBox()`. The type's canvas is redrawn and uploaded only
  when something in it changed. The nav's tones are read back a few frames late (`askTones` / `readTones`), never
  waited for. Letters that bend on a 2D canvas are drawn from pictures of them (`cellOf` in `projects/rippleWork.ts`):
  as text, the browser cuts each one anew every frame. Tiles of About stop when out of sight (`about/inSight.ts`).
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
| SiteHeader | 200 |
| Gallery viewer | 210 |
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

**Fonts** (Google Fonts, linked in index.html): `--font-display` Grenze
(headings, light) · `--font-sans` Instrument Sans (400-700) ·
`--font-mono` IBM Plex Mono. The wordmark is Gutenberg Textura, shipped
only as outlines.

**Colours**: bone (`cream`, #EEECE7) and ink (#0E0E10). Sections are mostly
transparent — the gradient IS the background colour system.

**Panels** — the one surface recipe for About's tiles (`.ab-tile`), the nav
panel, Settings and the Spotify prompt (`.glass` / `.glass-strong` /
`.glass-pill` in index.css, named after an older look): near-opaque ink, a bone
hairline and 2px corners, from the `--panel-*` tokens. No blur and no shadow.
On hover the ink gets denser and the hairline brighter (`.ab-tile-hover`).

**Component CSS sections** in index.css, in order: font + tokens → Lenis →
body/selection/cursor → About bento grid (`.about-bento`, `.ab-*`) → icon
buttons (`.icon-btn`) → Spotify equalizer → focus-visible + reduced-motion →
Gallery wall/slider/viewer (`.gallery-*`, `.wall`, `.slider`, `.viewer-*`) → panel kit (`.glass*`,
tech flip cards, stack badges, wall-label nav, Settings sliders).

**Accessibility baseline** (keep when editing): `:focus-visible` outlines
(cream on dark sections), `prefers-reduced-motion` kills animations globally
and every component has an explicit reduced path, `inert` on the bento until
assembled, sr-only Gallery heading, aria labels on all icon-only controls,
`MotionConfig reducedMotion="user"` in App.

---

## 3. Sections

### Hero (`Hero.tsx`, `hero/HeroWordmark.tsx`)
100vh, transparent. "PORTFOLIO 2026" eyebrow (one-shot) + the
"ANDREW JIANG" wordmark: an inlined SVG (one `<path>` per letter, exported from
the design file — no font dependency) with per-glyph mouse repulsion in SVG
user space and an dither entrance. To change the wordmark you must re-export the letter paths into
`LETTERS` (viewBox 1440×151).

### About (`About.tsx` + `about/*`) — the big one
A **412vh** container (`ABOUT_END`; on phones as tall as its tiles, see Phones); `progress` rises by 1 per 600vh of scroll (0→0.52, while
pinned) via a Lenis listener; a sticky 100vh child renders everything. Phases:

1. **-0.105→0.08** Pictures form (`ArtWall`; below 0 the Hero is still
   leaving): grains fall out of the ink and gather into the profile, then the
   artworks ring by ring, 1-bit first and then in full tone.
2. **0.15→0.35** They come apart ring by ring and their grains draw the bento
   tiles' outlines (`data-frame`), which thin out as each tile assembles.
3. **0.16→0.39** The photo breaks into grains right after the outermost ring, crosses over and re-forms
   in its bento tile (`PHOTO` in `wallLayout.ts`).
4. **Past 0.39** The other tiles fill in by themselves in 1.3 s, staggered
   (`BUILD` in `wallLayout.ts`), instead of following the scroll. On phones they are all there before the photo lands (`BUILD_PHONE`).

A scroll that stops between resting places (Hero, wall, finished page: `RESTS`
in `About.tsx`) glides on to the next, or back if it had barely set off
(`hooks/useRestSnap.ts`). Wheel, touch, press or key takes over at any time.
The Gallery has the same for Work, itself and Contact (`restsFor` in `gallery/departure.ts`),
and `useCatch` stops one swipe from flying past Work or the Gallery as they arrive (`CATCH`).
On desktop a swipe that would fly past the page as it arrives lands on it
(`hooks/useCatch.ts`).

The wall is one WebGL2 canvas (`wallScene.ts`), fixed to the screen until About
pins; layout and timing are in `wallLayout.ts`. A mouse drags the pictures like
wet ink, its colours parting: strength is `PULL*` / `TRAIL_*` in `ArtWall.tsx`
and `WARP` in `wallScene.ts`. On desktop the canvas keeps drawing the photo in
its tile; phones hand over to the tile's `<img>`. There the photo is hidden in
its own 1-bit dots, which the cursor pushes aside (all of them right out of it,
once `ENOUGH` are); they hover there a moment and drift home (`PhotoDither.tsx`, `photoDots.ts`: a 2D canvas over this one). On upright phones its dots clear once by themselves, or at a tap, and don't come back (`onCleared`); sideways it is always clear. The rest of the finished page
bends too (`pageWarp.ts`): while the cursor's trail is near, the canvas draws the
tiles' outlines and the `data-warp` elements and hides the page's own for that
moment. The tree (`dots`) and the record (`bend`) bend. The large lettering
(`data-glow`: tagline, count, clock, status, song title) stays put and glows round the
cursor instead (`ProximityGlow.tsx`). Small text and icons are left alone. The canvas only redraws when something changes. Reduced motion or no
WebGL2: `GridMontage`, the same layout as images that fade, printed in the same dots.

Bento tiles: **BonsaiTile** (GitHub contributions as a dithered tree: six
levels in `public/animation/bonsai`, read as light and shade and printed live
in the background's 2px Bayer dither by `bonsaiTree.ts`; grows month by month when the tile arrives or a year is
picked; numbers from `/api/contributions`) with the tagline · **ClockTile** (New York time and month, `newYork.ts`;
`clockFace.ts` draws the time and dithers what changes, in Square Sans Serif 7 by Style-7,
outlined to `clockGlyphs.ts` by `node scripts/build-clock-glyphs.mjs <font.ttf>`; the font file
stays out of the repo; holidays have a pixel picture each, `holidaySigns.ts`; `/api/weather` for the weather, its icons in `weatherGlyphs.ts`) · profile photo ·
**TechTile** (three large cells that change among twelve small ones; logos from
`data/logos.ts` drawn and dissolved by `ditherIcon.ts`, the one named underneath glowing; `data-pulse` lets a click on one ripple the background, which other controls don't) ·
**BioTile** (writes itself in dither, glides up as it goes and back to the top; stops for good once scrolled;
`*marked*` words in `aboutData.ts` glow, `bioMarks.ts`, and the cursor melts into a pill round them) · **StatusTicker** (rotating status, one line dissolving into the next, `ditherLine.ts`) · **SpotifyCard**
(real queue player: tracklist from `/api/playlist`, per-song covers from
`/api/track`; `vinyl.ts` draws the record, a picture disc of the cover that glows while playing or hovered (the cursor's ring round it stays while playing, and `Cursor.tsx` takes it over when near: `data-ringed`, `data-held`), turns while playing and can be
dragged round to seek; `PlayerSlider.tsx` is its bars) ·
**SocialTile** (resume and socials, four alike). Layout is pure CSS grid (`.about-bento` in index.css) with
desktop / portrait-tablet / mobile template variants.

**Chanel and Coco** (`Dogs.tsx` draws, `dogBrain.ts` decides; tests in
`test/dogBrain.test.mjs`): one layer over the whole grid. They gather out of
dots (`dogDust.ts`) when the last tile is filled and come apart at `DOGS_OUT`
before the page lets go, or with the tiles on the way back up; behind a page
transition they just wait. They leap between frames by themselves, but only to
where they block no link; one put somewhere by hand stays a while. Sideways phones have
none here; upright ones have `SittingDogs.tsx`, who stay by the tree and bark when tapped. Frames too short to hold
one are stood on. A `data-floor` element in a frame (the
bonsai's months) is ground instead of its lower edge. Frames, and the links they
shouldn't stop in front of, are measured from the page. Sheets: `public/animation/<dog>/`, eight frames facing
right, feet on the lowest row; sizes in `DOGS` in `Dogs.tsx`.
Left alone they nap (sooner when the visitor is still), dance while `isMusicOn()`
(`style/music.ts`) and play catch: `dogGame.ts` moves the ball and tells both dogs what
to do while `playing` is set (tests in `test/dogGame.test.mjs`), `dogBall.ts` draws it as a dithered ball made of loose dots.
They throw between frames too, up to `FAR`, and the one to
catch may go further off first (`goLong`); a ball over the photo pushes its dots too (`onBall`).
A ball nobody wants crumbles after `LIE_S`.
Clicking a dog makes it wait (`attend`, `busy`) and pulls its name apart into three
bubbles (`dogBubble.ts`, real buttons in the dogs' layer): **Play** brings the ball
(`summon`), **Feed** drops something to eat (`dogFood.ts` moves it, `dogDish.ts` draws
it, art in `public/animation/dog-food.png`), **Talk** says something about right now
(`dogThoughts.ts`: weather from `weather.ts`, hour, music, last meal). They look forward to
holidays (`holidays.ts`, `dogHolidays.ts`), dance on the day, and remark on one pointed at in the
calendar (the `POINTED` event). They also comment on
what they ate, and every so often one remarks on something by itself (`remark` in
`Dogs.tsx`) and the other may answer; half of those are about the frame it is in
(`dogPlaces.ts`, from what the tile has in `data-now`), as is the first after being put
down in a new one; never while the visitor is away or a game is on. The words are
written in step with a babble voice (`dogBabble.ts`, ported from Burrow & Blade: one clip
per letter). `style/dogSounds.ts` plays that and the barks (`public/audio/dogs/`) through
`sfx.ts`, so only with Sound on. Tests: `test/dogTalk.test.mjs`.
The visitor can throw the ball too, and pet a dog by rubbing it. `dogMarks.ts` draws the
z's, notes and hearts.

**Tiles soaking in**: `Assemble` masks each tile with `inkMask.ts`, one small seamless
set of ink-blot images with a dithered edge, stepped by `build`; no mask at rest.

### Projects (`Projects.tsx`, `projects/`)
Normal flow, on calm bone (`dye: 0` in its palette: no liquid, only the faint
sketch). One row per entry of `works` (`data/projectsData.ts`): name, kind, year.
Visitors see it as "Work"; the id and file names stay `projects`.
- **Filter:** `GROUPS` in the data, each project in one or more (`groups`). Rows that
  don't match dissolve, then fold away; they stay mounted (`sift` in `Projects.tsx`).
- **Hover** (mouse): the other rows dim, the name dissolves into italic
  (`about/ditherLine.ts` on a canvas over the real text) and `WorkPreview.tsx`
  draws the picture beside the cursor with the About wall's scene, in ink dots.
- **Hover:** the row's `.work-rule` lines soak with ink from the cursor out (CSS,
  `--ink-x`). `Cursor.tsx` runs into any `[data-rule]` inside `[data-cursor-lines]`
  when near, puts a pill round each tool, and a frame round each picture
  (`data-cursor-pill="frame"`).
- **Lettering:** the heading is `data-gl-type`: with a mouse the background shader draws
  it, warped and split like the Hero's name (`FluidGradient.tsx`). The line under it, the
  names and the roles are `data-glow` (`about/ProximityGlow.tsx`, `ink`).
  `previewPlace.ts` keeps it on screen and off the name.
- **Ripple** (`projects/rippleWork.ts`): while the page's ripple passes, copies of the small type's letters bend
  in its place (`style/bend.ts`, shared with `RippleText.tsx`); the lines, link outlines, names and all the
  colour are drawn bent on one canvas behind the list (`.work-bent`). At rest none of it is there.
- **Open** (press, Enter): `WorkRow.tsx` unfolds in place, one at a time.
  `hold()` in `Projects.tsx` scrolls along so the pressed row stays put, or comes
  up just enough to show what opened. Escape closes.
- **Pictures of an open row** (`projects/Stage.tsx`, timing in `stagePlay.ts`): one large,
  the rest as thumbnails. Goes through them by itself (a clip to its end, a screenshot for
  `SHOW_S`), waits while hovered, focused or off screen, and stays once one is picked.
  Only the current and the next are fetched; one clip plays at a time.
- **The end of the list:** folding makes the page shorter, which would pull the Gallery up and set
  off its glide. `roomLeft` in `Projects.tsx` keeps the end where it was.
- **Background of an open row:** `Projects.tsx` writes the project's `art` to
  `gradient/workSignal.ts`, and `updateArt` in `FluidGradient.tsx` shows it in place of the
  section's piece. Files are `public/art/work-*.webp`: grey line drawings on white, 16:10,
  subject on the left. Solid shapes sit too heavily under the text.
- **Touch**: each row ends in a small two-tone picture that gets its colours in
  the middle of the screen.

### Gallery (`Gallery.tsx`, `gallery/*`, `data/galleryData.ts`)
- **Wall** (`gallery/PrintWall.tsx`, desktop and tablets): three straight rows of one
  height, every print uncropped, repeating for ever in both directions. `wallGrid.ts`
  (pure, tested) has the places, the glide and the orb; `pos` is how far the wall has
  moved. Drawn on one canvas with the About wall's scene (`about/wallScene.ts`) so the
  prints bend and split along the cursor's path (`style/cursorTrail.ts`); real buttons
  lie over it. Dragged or left alone, the whole wall lies round a ball (`ORB`, `orb()` in
  `wallScene.ts`; `flatAt` keeps the print under the hand, `boxOn` the buttons on the prints), which turns
  slowly by itself. It waits while the mouse moves on a print, and lies flat for the keys.
  Towards the rim the prints break into the art wall's 1-bit dots (`FAR`; `uFar` in the shader)
  and clear under the mouse. The nav's label asks the wall how light it is behind it (`toneSignal.wall`).
  The print under the mouse comes nearer (`NEAR`) and the others dim (`DIM`), in the drawing.
  The wheel scrolls the page; a sideways swipe moves the wall.
- **Slider** (`gallery/Slider.tsx`, phones): native scroll-snap, plain images.
- **Viewer** (`gallery/GalleryLightbox.tsx`): the wall flies the print to the middle while
  the others come apart, then the viewer shows the full file in the same place
  (`openedAt`). Lenis stops and the nav steps back (`html[data-viewing]`).
- **Pinned** from one screen before its own box, so it can form over the end of Work.
  Reduced motion: plain images, fades and an ink panel; no WebGL2: plain images.

### Contact (`Contact.tsx`)
A camp under New York's sky as it is now: the words in the sky, a fire with Chanel and Coco about it. Pinned
from one screen before its own box, over the Gallery's wall, which holds still.
- **Scene** (`contact/campScene.ts`, run by `CampCanvas.tsx`): one WebGL2 canvas, one px per
  dot (`DOT`). PixelLab art in `public/animation/camp/`, a normal map in the same
  file (R the painted light, G and B the way the surface faces, x and y), so the moon and the
  fire light only what faces them; the tent shades what is behind it. Lit in the shader and printed through the 8×8 Bayer matrix. Only the fire has colour, and what
  it shines on, fading to moonlight (`lightOf`): `fire.png` is
  8 frames, R heat, G light on the logs, B where the logs are and their rim; printed in three tones with
  an orange/blue split at its edges. Stars, moon, sparks and smoke are drawn by code,
  and a shooting star every 5 to 11 seconds (`STREAK`). The cursor
  bends it and stirs sparks near the fire; pressing the fire makes it flare.
- **Sky** (`contact/campSky.ts`, pure, tested): all follows from the sun's height over New York. `lookAt`
  gives one ink in four tones on one paper (slate by day, dusty warm at sunset, then indigo), how much of
  that print lies over the night's (`day`), how much the fire lights (`eve`), and whether the words are ink
  or bone (`light`, which turns over where both read as well). The page's ground takes the paper's colour
  (`updateRise` in `FluidGradient.tsx`); the sky opens round the words (`openOf`). `contact/campNow.ts` keeps
  it up to date. In development: `?hour=17`, or `?day=60` for a whole day in 60 seconds.
- **Stars** (`contact/stars.ts`, pure, tested): over open sky at night the cursor has mass. Stars
  within `REACH` fall to it and go round it, and swing home when it leaves.
- **Clouds** (`contact/clouds.ts`, pure, tested): each is built once as a sheet of cover and shade
  (`sheetOf`) and goes across without end (`acrossAt`), under a dither that stays still on the screen: one
  that went along with it would flicker. A moving cursor stirs the air (`createDraught`), which carries their dots
  along and lets them back. Their white is the page's ground, cut out of the sky. At night
  the moonlight on them is printed instead, dim, and they pass before the stars.
- **Ripple**: a click's, from `FluidGradient.tsx`, is read from `pulseSignal.now` and bends the sky too (`ripple`
  in `campScene.ts`). Small type moves letter by letter
  in the DOM (`style/RippleText.tsx`, `gradient/ripple.ts`), so the cursor's flow never bends it.
  The heading is too, wherever the background doesn't draw it (`DRAWN_TYPE` in `hooks/useMediaQuery.ts`).
- **Sun and moon** are one disc (`disc` in `campScene.ts`): a white sun that sinks behind the mountain's
  shoulder and warms (`sunk`), then takes on the moon's face and tonight's phase (`moon`) and comes up again.
  Under the cursor it glows.
- **Shadows** (`shadeOf`) fall away from the disc and are longer when it is low. The tent's starts at the hem of
  its cloth (`hem`, `roof`), without its ropes and pegs; a pine's starts where its trunk ends (`TRUNK`), as
  its roots lie on the ground. The normals of the art are smooth (its broad shapes only); the detail is in R.
- **Light by day**: the same normals, turned to the sun: shade, light, and a third ink where a thing faces it (`lit`).
  The fire is then a faint warmth on what faces it (`warmed`). The dogs and the ball go over into day tones too
  (`day` in `dogLight.ts`).
- **Layout** (`contact/campLayout.ts`): where each piece goes, wide and portrait. Each stands by its
  real foot (`ART.foot`), the further off the higher and the earlier drawn: pines, tent, fire and dogs.
- **Way in** (`contact/arrival.ts` has every timing): the prints come apart from the top,
  their dots fall in the prints' colours and land on the camp's own dots, from the ground
  up (`CampFall.tsx`, read back from the scene), then the fire catches and the words form.
- **Dogs** keep near `[data-warm]` (`World.warm` in `about/dogBrain.ts`). They and their ball are lit by it and the
  moon as if round (`about/dogLight.ts`), and shade the ground and the tent (`onGround`, `onThings`).
- Reduced motion: one still frame, which fades. No WebGL2: `still.webp` / `still-tall.webp`, always at night;
  take them again if the scene changes. Links come from `SOCIALS` in aboutData.

### API (`api/`, Vercel functions)
`/api/weather` reads New York's temperature from Open-Meteo (no key).
`/api/weather-month` has every day of this month for the calendar: as it was, the forecast
(15 days ahead), and past that the average of ten years, which the tile labels "Usually".
`/api/contributions` reads GitHub's public contribution calendar (no token) →
monthly totals per year since 2023.
`/api/playlist` harvests the public Spotify embed's `__NEXT_DATA__` (no auth) →
name, cover, ordered tracklist. `/api/track?id=` uses Client Credentials
(`SPOTIFY_CLIENT_ID/SECRET` in `.env`) for per-song covers. In dev,
`vite.config.ts` serves these in-process so plain `npm run dev` works; both
degrade gracefully (card falls back to static `SPOTIFY` data).

---

## Sterling style — where each piece lives

| Piece | Files |
| --- | --- |
| Background | `gradient/three/shaders.ts` `COMPOSITE`: the fluid field sampled along a spectrum (chromatic aberration, swells round the moving cursor and in fast flow), then each channel quantised with an 8×8 Bayer matrix on a 2px grid. Knobs: `GRADIENT.DITHER_CSS_PX`, `DITHER_LEVELS`, `ABERRATION`, `ABERRATION_HOT`, `GRAIN` in `gradientConfig.ts`; monochrome `SECTION_PALETTES` (bone Hero/Projects, ink About/Gallery/Contact) |
| Type | `--font-display` = Grenze (headings, menu, project titles); Instrument Sans body; IBM Plex Mono only for running times and counters. The Hero wordmark is Gutenberg Textura, outlined by `node scripts/build-wordmark.mjs <path to GutenbergTextura.ttf>` → `hero/wordmarkGlyphs.ts`. Its licence allows personal and commercial use but not publishing the font file: **never add it to this repo**. In the shader the wordmark is ink on light grounds and bone on dark ones, changing over through the dither (`typeColor` in `COMPOSITE`) |
| Surfaces | `--panel-*` tokens in `:root`: near-opaque ink, hairline bone keyline, 2px corners, no blur. `.ab-tile`, `.glass` / `.glass-strong` / `.glass-pill` (names kept), `SiteHeader` bar |
| Chrome + split | `--chrome` flat silver fill (menu selection bar, solid buttons, slider thumbs, cursor label); `--ca-warm-rgb` / `--ca-cool-rgb` for the orange/blue split where the shader doesn't draw it |
| Type in the shader | Any `g[data-gl-text]` (the wordmark) is traced every frame into a canvas at its live screen position (`FluidGradient.drawText`) and composited in `COMPOSITE` after the dither: crisp at rest, rippled by the flow's velocity and parted into a spectrum along it where the cursor stirs (`TEXT_WARP`, `TEXT_SPLIT`, `MOBILE_TEXT_FLOW`). The DOM letters turn transparent (`html[data-gl-text="on"]`) but stay for screen readers. Reduced motion keeps the DOM letters with a static orange/blue `<use>` split. The Hero name steps across the full width (`STAGGERED`; `STACKED` on phones and portrait screens) and holds still (`elastic={false}`) |
| Hero → About | Ink flood: `COMPOSITE` `uFlood` / `uFloodOrigin` (set each frame by `FluidGradient` `updateFlood()` from the Hero's scroll and About progress 0.27→0.39); the name melts in the same pass. Once full, `uWet` turns the ink into About's own liquid behind the art wall, with no artwork until its pictures come apart. The wall's pictures gather out of that ink as grains (`about/ArtWall.tsx`). Reduced motion: a flat ink panel in `About.tsx` |
| About → Projects | Over the last screen of About, which stays put (its sticky wrapper is a screen longer than the section). `projects/arrival.ts` has every timing, 0..1. Tiles dissolve (`Assemble`, `ditherTo`), `Handoff.tsx` (`DotFlight.tsx`) + `frameDots.ts` fly one GL point per dot from `[data-frame]` and the photo's dither to `[data-rule]`, `COMPOSITE` `uRise` brings the light ground up, and `Projects.tsx` forms the lines and type. Reduced motion: fades, no dots. |
| Work → Gallery | About → Projects told backwards, over one screen in which the end of Work holds still (sticky by its lower edge, `.projects-hold`). `gallery/departure.ts` has every timing. Type and lines go (`Projects.tsx`), `uRise` runs back so the light ground drains from the top, the lines' dots fly to the prints (`projects/DotFlight.tsx`, clock reversed), and the prints gather and fill (`PrintWall.tsx`). The way out to Contact is `contact/arrival.ts`. |
| First visit | The loading screen asks about sound, then Spotify if it's on (`EntryPrompt.tsx`), and keeps the answers where Settings and the player keep theirs (`riot-sound`, `spotify-choice`). To see it again, delete both from the browser's local storage |
| Ornament | AJ monogram (`/favicon/logo.svg`, pen-drawn; header and loading screen) |

The site wore the July glassmorphism look again from Dec 16 to Dec 24, 2026
(PR #13), before this restyle.
The site wore a Persona 5 inspired "riot" style from Oct 18 to Dec 16, 2026
(PR #3 onward). Its full-screen menu, with cutout figures, was removed on Dec 25, 2026.

---

## 4. How to update things (recipes)

### Add / edit a project
1. Put its pictures in `public/thumbnail/`, about 2:1 and at most 1600px wide:
   `cwebp -q 86 -resize 1600 0 in.png -o public/thumbnail/out.webp`.
2. Add an object to `works` in [src/data/projectsData.ts](src/data/projectsData.ts):
   `title`, `kind`, `role`, `text`, `tech`, `pictures` (the first is the preview),
   and optionally `year`, `motion` (a gif or silent mp4 that replaces the first
   picture once open), `live: { href, label }` and `code`.
3. A `tech` name gets a logo if `TECH_LOGOS` (same file) maps it to one in
   [src/data/logos.ts](src/data/logos.ts); otherwise it is just text.

### Add artwork to the Gallery
1. Export as `.webp` into `public/art/`, **downscaled** — oversized sources lag
   the About/Gallery transitions (decode + composite cost scales with source
   pixels, and everything renders over the live WebGL gradient). Targets
   (longest edge): gallery artworks 1600px · About-wall-only art 800px ·
   `profile.webp` 1400px. Use
   `node scripts/optimize-art.mjs convert public/art/<f> public/art/<f> 1600 0.82`
   (untracked script, puppeteer-based; `probe` lists every file's dims + KB).
   Also save a 120px tall copy in `public/art/thumb/` under the same name.
2. Add an entry to `artworks` in [src/data/galleryData.ts](src/data/galleryData.ts)
   with a unique `id`, a `title`, `src`, and the file's **real** `w`/`h`. Phones and
   the viewer go through them in this order.
3. Give it a place in `ROWS` in [wallGrid.ts](src/components/gallery/wallGrid.ts). The
   rows should come out about equally long: `node --test test/wallGrid.test.mjs` says
   if the gaps differ. Light prints go in `LIGHT` in `PrintWall.tsx`, for the nav.

The About gallery wall is separate: it shows `GRID_IMAGES` (desktop 5×3) /
`GRID_IMAGES_MOBILE` (3×3) from `aboutData.ts` — swap paths there, keep
`profile.webp` at the `GRID_PROFILE_INDEX` position (the flight depends on it).

### Bonsai levels
`LEVEL_FROM` in [src/data/contributions.ts](src/data/contributions.ts) sets the
contributions each level needs. `SNAPSHOT` there is what shows when the API is
down; refresh it now and then. Every sheet keeps the pot on the same pixels, so
a redrawn level must too.

### About bento content
All text/data in [src/data/aboutData.ts](src/data/aboutData.ts):
`TAGLINE` (heading of the bonsai tile), `BIO_PARAGRAPHS`
(the bio), `RESUME_URL` (file at `public/docs/resume.pdf`), `STATUS_ITEMS`,
`SOCIALS`, `SPOTIFY` (playlist id + fallbacks). `TECH_STACK`: ids, in order of appearance, from
[src/data/logos.ts](src/data/logos.ts). To add a logo there: a flat, one-colour
path (outline marks filled in), with `s`/`x`/`y` to match the others' visual size.
Languages known by their letters share one tile and alphabet.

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
`localhost`, so run `npm run dev -- --host 127.0.0.1` and open the dev site there). While the app is in
Development Mode, only accounts added under **User Management** can log in;
everyone else falls back to the preview clips.

Known trade-offs (deliberate): one ~1.4 MB JS bundle (440 kB gzipped; three + framer-motion,
no code-splitting — fine for a single-page site, split `three` first if it ever
matters); SVG ink filters rasterize on CPU (see README perf note); the Spotify
playlist harvest reads an undocumented embed payload and degrades gracefully.

## Phones

- "Phone" is one rule, `PHONE` in `hooks/useMediaQuery.ts`: narrow, or on its side (500px high or less). Everything
  that shares a scroll position (About, Projects, Gallery, Contact, the background) has to use it.
- Sections are built on `100vh`, the screen without the browser's bars. Work out distances from an element's own height
  or `screenHeight()` (`style/screen.ts`), never `innerHeight`, which changes as the bars come and go. What has to be
  seen at once stands in `100svh` (the Hero's name) or `100dvh` (the Gallery's and Contact's stages).
- About's tiles scroll with the page, with no code moving them: `.about-run` is sticky at its lower end and
  `.about-column` inside it at its top, so they hold still for `HOLD` screens (`projects/arrival.ts`) while the photo
  lands, scroll to their end, and hold there for `DWELL` and then while Work comes up. The section's height is measured from
  the column.
- Nothing in About waits for the scroll on phones, or covers a tile's text: the tree is there at once, and the bio writes
  itself over its own faint text once it is on the screen. A flick must never pass an empty tile.
- `progressAt` / `screensAt` (`projects/arrival.ts`) turn screens of scroll into About's `progress` and back. Phones go
  faster from the wall to the tiles. The background uses the same function.
- The bonsai's months are a strip to slide a finger along. That and the player's bar are `touch-action: pan-y`, so an
  up-and-down swipe that starts on them still scrolls.
- Upright (`UPRIGHT`), About is two screens in one grid (`COLUMN` in `AboutBento.tsx`): photo with greeting and status,
  bio, clock, links; then tree, record, logos. Each stands inside `100svh` and starts a whole `100vh` after the last; the
  photo and the tree take the spare height, and a screen too short for its tiles is simply taller. A scroll that stops
  between them glides to one (`phoneStops`). The tiles are in that order in the page too, so focus and screen readers follow it.
- The clock has no calendar there: the time is stacked and as wide as its tile (`stacked` in `ClockTile.tsx`, `clockFace.ts`).
- The bio is a small tile that opens over the page (`useOpenOver.ts`, `OpenButton.tsx`): a popover
  that grows out of the tile and back into it, so nothing else moves, and the writing (`bioWriter.ts`) goes on in it. A scroll, a tap outside, Escape or turning the phone closes it.
- A finger can't hover, so an effect that needs pointing at plays by itself or at a tap (the logos cycle as on desktop, `small` in
  `TechTile.tsx`; the links light up when tapped), and nothing may stick after one: check `pointerType` or use `@media (hover: hover)`.
- `html[data-dark]` (SiteHeader) gives the page the section's ground, which Safari's bars take their colour from. It also
  takes it from sticky boxes at the lower edge, so a stage that is waiting has to be `visibility: hidden`.
- `useKeepPlace` keeps the section when the phone is turned.

## Colour split, stars and the resting wall

- **Colour split:** type and the background are sampled several times along the split and weighted by `spectrum()` (`gradient/three/shaders.ts`), so an edge runs orange, amber, ice, blue. Small canvases and CSS use two or four steps of it: `SPECTRUM` in `style/bend.ts`, `--ca-warm-rgb` / `--ca-cool-rgb`.
- **Stars:** only in Contact's sky, where the brightest have arms (`GLINT` in `contact/stars.ts`).
- **The art wall at rest:** `floatOf` in `about/wallLayout.ts` floats the pictures, leans them with the cursor and brings the one under it forward. `restless()` fades that out before they form or come apart. It draws every frame only while the wall is up. The pictures are printed in 1-bit dots (`print` in `wallScene.ts`, each one's tones from `wallTone.ts`); the real one opens round the cursor, or a tap, and the dots come back at `BACK_S` (`bare` in `wallLayout.ts`).
