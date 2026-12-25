/**
 * aboutData.ts — About Section Static Content
 *
 * Exports all data consumed by the About section:
 *   • GRID_IMAGES / GRID_COLS / GRID_PROFILE_INDEX — gallery-montage grid shown
 *     on the white entry panel (profile photo dead-centre). On scroll the outer
 *     cells dissolve inward, leaving only the profile (see GridMontage.tsx).
 *   • TAGLINE / BIO_PARAGRAPHS / RESUME_URL / TECH_STACK /
 *     STATUS_ITEMS / SPOTIFY / SOCIALS — bento tile content (AboutBento.tsx)
 */
import type { LogoId } from './logos'

// ── Gallery-montage grid — shown on the white entry panel ───────────────────
// Row-major. The centre cell is the profile photo; it survives the dissolve
// and expands into the About portrait. Desktop is a 5×3 wall, mobile a 3×3.
export const GRID_COLS = 5;
export const GRID_PROFILE_INDEX = 7; // row 1, col 2 — dead-centre of 5×3
export const GRID_IMAGES = [
  '/art/art1.webp', '/art/art2.webp', '/art/art3.webp', '/art/art4.webp', '/art/art5.webp',
  '/art/art6.webp', '/art/art7.webp', '/art/profile.webp', '/art/art8.webp', '/art/art9.webp',
  '/art/art10.webp', '/art/art11.webp', '/art/art12.webp', '/art/art13.webp', '/art/art14.webp',
];

export const GRID_COLS_MOBILE = 3;
export const GRID_PROFILE_INDEX_MOBILE = 4; // centre of 3×3
export const GRID_IMAGES_MOBILE = [
  '/art/art1.webp', '/art/art3.webp', '/art/art5.webp',
  '/art/art7.webp', '/art/profile.webp', '/art/art9.webp',
  '/art/art11.webp', '/art/art13.webp', '/art/art2.webp',
];

// ═══════════════════════════════════════════════════════════════════════════
// Bento layout content — consumed by AboutBento.tsx (the 7-tile settled state)
// ═══════════════════════════════════════════════════════════════════════════

// ── Tagline tile ────────────────────────────────────────────────────────────
export const TAGLINE = 'Hi there! My name is Andrew';

// ── About description tile ───────────────────────────────────────────────────
// *Marked* words glow (bioMarks.ts).
export const BIO_PARAGRAPHS = [
  `I'm a computer science student at *Queens College* in New York, looking for *software engineering internships*.`,
  `I'm *President of Code For All*, a coding community of over 2,000 on campus. We run *HackKnight*, a hackathon for 200+ people, and I *lead development* of the platform behind it. I'm always building something else too: lately a Unity roguelike with a small team, and a tool that matches any image to public-domain paintings.`,
  `Outside of code, I'm *sketching*, *cooking*, *hiking*, or grinding *Teamfight Tactics*.`,
];

// ── Resume (first in the socials tile) ─────────────────────────────────────────────
export const RESUME_URL = '/docs/resume.pdf';

// ── Tech stack tile ──────────────────────────────────────────────────────────
// The skills on the resume, by their id in logos.ts. The first three start in
// the large cells and the next twelve in the small ones; the rest take turns.
export const TECH_STACK: LogoId[] = [
  'react', 'typescript', 'nextjs',
  'python', 'nodejs', 'postgresql', 'tailwindcss', 'supabase', 'docker',
  'html5', 'unity', 'java', 'git', 'claude-code', 'vite',
  'threejs', 'javascript', 'prisma', 'csharp', 'figma', 'css', 'gemini',
  'github', 'framer-motion', 'azure', 'cplusplus', 'expressjs', 'sqlite', 'vercel',
];

// ── Status tile ──────────────────────────────────────────────────────────────
// Auto-rotates through these lines (dissolving in dither; the first alone under reduced motion).
export interface StatusItem {
  label: string
  value: string
}

export const STATUS_ITEMS: StatusItem[] = [
  { label: 'Current Status', value: 'Seeking internships' },
  { label: 'Current Status', value: 'President of Code For All' },
  { label: 'Current Status', value: 'CUNY Tech Prep Fellow' },
  { label: 'Current Status', value: 'Working on Burrow & Blade' },
  { label: 'Current Status', value: "Maintaining HackKnight's site" },
  { label: 'Current Status', value: 'Studying system design' },
  { label: 'Current Status', value: 'Playing Teamfight Tactics' },
  { label: 'Current Status', value: 'Sketching in my notebook' },
];

// ── Spotify tile ─────────────────────────────────────────────────────────────
// Custom glass player bridged to the Spotify iframe API for playback. Live
// playlist name + cover + tracklist come from /api/playlist (public-embed
// harvest); per-song covers from /api/track (Client Credentials). `track`/
// `author` are the static fallbacks shown before (or if) those fetches resolve.
export const SPOTIFY = {
  playlistId: '13dthduoXicGhZ7rRTUz4D',
  url: 'https://open.spotify.com/playlist/13dthduoXicGhZ7rRTUz4D?si=1e9fb7a9c380461a&pt=d7d5f2e01d2d3d37ca62a792c4633f22',
  embedUri: 'spotify:playlist:13dthduoXicGhZ7rRTUz4D',
  track: 'My Playlist',
  author: 'Andrew Jiang',
};

// ── Socials tile ─────────────────────────────────────────────────────────────
// Also linked from Contact.tsx.
export interface Social {
  label: string
  href: string
  icon: LogoId
}

export const SOCIALS: Social[] = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/ajiangnyc/', icon: 'linkedin' },
  { label: 'GitHub', href: 'https://github.com/ajiangny', icon: 'github' },
  { label: 'Instagram', href: 'https://instagram.com/ajiang.art/', icon: 'instagram' },
];
