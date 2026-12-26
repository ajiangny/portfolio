# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**First: peers and community.** Code For All members, other students, developers and artists. They come out of interest, to look around and play with the site, and to see what Andrew makes.

**Also welcome: people with opportunities, in tech or art.** Recruiters, engineers and creative teams, often arriving from a resume or profile link. They need to find the work, the resume and a way to get in touch without effort. When the two audiences pull apart, the first one decides.

## Product Purpose

The personal portfolio of Andrew Jiang, a computer science student at Queens College in New York who programs, designs and draws. It lives at https://www.ajiangart.com.

It is first of all something Andrew is proud of. It works when people explore it and share it. Internships and job opportunities, in tech or art, are a good result but not the measure.

## Positioning

Creative web craft: interactive graphics and motion that most frontend developers can't build. The site is itself the evidence, so the claim is shown by using it rather than stated in the copy.

## Operating Context

- One page, scrolled through in order: Hero, About, Work, Gallery, Contact. The nav jumps between them.
- Visited on desktop with a mouse and on phones. Hovering is never the only way to reach something.
- A new visitor is asked on the loading screen whether they want sound. If so, they can also log in to Spotify, which is optional. Both answers are remembered and can be changed in Settings.
- Contact follows the real time of day in New York.
- Deployed on Vercel from the `main` branch of a public GitHub repository.

## Capabilities and Constraints

- **Built with** React, TypeScript, Vite, Tailwind, Framer Motion, Lenis and Three.js/WebGL. `ARCHITECTURE.md` is the map of the code.
- **Live data:** GitHub contributions and a Spotify playlist, through serverless functions in `api/`. The page has to hold up when either is unavailable.
- **Spotify:** previews are 30 seconds. Full songs need the visitor's own Spotify Premium login.
- **Undecided:** whether the Spotify login is open to everyone. While the Spotify app is in Development Mode, only people added by hand can log in. Its current state is not confirmed.
- **Font licence:** the wordmark's font, Gutenberg Textura, may be used but its file may not be published. Font files never go in the repository; the wordmark ships as outlines.
- **Secrets** stay in `.env` and in Vercel's settings, never in the repository.

## Brand Commitments

- **Name:** Andrew Jiang, with the AJ monogram (`public/favicon/logo.svg`).
- **The artwork is Andrew's own and stays central.** It is never swapped for stock or generated pictures.
- **Chanel and Coco**, Andrew's two dogs, stay on the site as characters.
- **No signs of AI design,** in looks or in wording.
- **Voice:** first person, plain and friendly. Short, concrete sentences.

## Evidence on Hand

- **Artwork:** 24 titled pieces in `src/data/galleryData.ts`, images in `public/art/`. Nine are only 600 to 800 px.
- **Projects:** nine, with roles, dates and figures, in `src/data/projectsData.ts`. Reuse those figures as written.
- **Bio, skills and status lines:** `src/data/aboutData.ts`.
- **Resume:** `public/docs/resume.pdf`.
- **Not on hand:** testimonials, client names, press, awards and visitor numbers. Don't invent them.

## Product Principles

1. **Show it, don't claim it.** The craft is proved by the experience, not described.
2. **Reward curiosity.** Someone who pokes at things should find something.
3. **The art leads.** Effects serve the artwork and the work, and never hide or replace them.
4. **Always a short way through.** Work, resume and contact stay easy to reach for someone in a hurry.
5. **Smooth for everyone.** An effect that can't run well on a phone, or without motion, isn't finished.

## Accessibility & Inclusion

- Speed, phones, keyboard use and reduced motion matter as much as the effects.
- Every effect has a calm version for reduced motion, and the page stays usable without WebGL.
- Sound is off until the visitor chooses it.
- No formal standard, such as a WCAG level, has been set.
