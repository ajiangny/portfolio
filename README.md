# Portfolio

Personal portfolio — a single-page scroll experience built with **React 19 +
Vite**, **Tailwind v4**, **Framer Motion**, **Lenis** smooth scroll, and a
**Three.js** WebGL fluid-gradient background.

Five sections in one scroll: `Hero → About → Projects → Gallery → Contact`.

**→ [ARCHITECTURE.md](ARCHITECTURE.md)** — full system map, design tokens, and
how-to-update recipes (add a project, add gallery artwork, edit bento content,
add a section, tune the background). This file covers setup and the motion
system.

## Getting started

```bash
npm install
npm run dev      # Vite dev server + in-process /api/* functions
npm run lint     # ESLint
npm run build    # production build
node --test 'test/*.test.mjs'
```

The About section's Spotify player needs a `.env` with `SPOTIFY_CLIENT_ID` and
`SPOTIFY_CLIENT_SECRET` for per-song cover art (everything else degrades
gracefully without it). Deploys on Vercel: static build + `api/` serverless
functions, with the same two env vars set in the dashboard.

## Motion: the ink dissolve system

Things appear through the site's **dither**: the 8×8 Bayer matrix on a 2px grid,
filling in one more dot of each cell at a time.

| File | Use |
| --- | --- |
| `src/components/style/DitherReveal.tsx` | Wrapper: drive it with `t` or `on`, or let it run once on scroll-into-view. Gallery's stage, Contact. |
| `src/components/style/ditherMask.ts` | The masks behind it, for any element (the wordmark). |
| `src/components/about/ditherLine.ts` | A line of text that dissolves into another. |
| `src/components/about/inkMask.ts` | The About tiles, soaking in. |

There is no mask at rest. Reduced motion gets a plain fade.

The About art wall forms from dither grains in WebGL instead; see
[ARCHITECTURE.md](ARCHITECTURE.md).

### The full-screen covers

- **Loading screen** (`LoadingScreen.tsx`) — covers the page while fonts load
  and the fluid gradient prewarms (`FluidScene.prewarm()`, batched-async so
  this can animate between chunks). The logo gathers out of dither grains
  (`public/intro.js`), a new visitor is asked about sound (`EntryPrompt.tsx`),
  then the cover fades into the page. Below-fold sections
  (About/Projects/Gallery/Contact) don't mount until loading is done, so their
  layout cost doesn't compete with the prewarm for main-thread time.
- **Page transition** (`PageTransition` + `TransitionProvider`) — a dithered
  ripple from the click (`rippleVeil.ts`, WebGL, one pixel per dither cell)
  covers the page, the Lenis jump happens under full cover, then a second
  ripple opens the new section.
