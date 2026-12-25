/**
 * projectsData.ts — the list in Projects ("Work" on the page)
 *
 * Shown top to bottom as rows (projects/WorkRow.tsx). A row shows the title,
 * kind and year; hovering it shows the first picture beside the cursor, and
 * opening it the rest. A skill in `tech` gets its logo if data/logos.ts has one.
 *
 * HOW TO ADD A PROJECT: see ARCHITECTURE.md § Projects.
 */
import type { LogoId } from './logos'
import type { ArtFrame } from './sectionArt'

/** What the list can be narrowed to, in order. Experience is what the resume lists
 *  as work experience. */
export const GROUPS = ['Experience', 'Web', 'Games', 'Design'] as const
export type Group = (typeof GROUPS)[number]

export interface Work {
  title: string
  groups: Group[]
  /** What it is, in a word or two. */
  kind: string
  year?: string
  role: string
  text: string
  tech: string[]
  /** What the background gathers into while it is open. */
  art: ArtFrame
  /** In public/thumbnail/, about 2:1. The first is the preview, so a picture;
   *  the others may be silent mp4s, each with a .webp still of the same name. */
  pictures: string[]
  /** A gif or silent mp4 shown in place of the first one once the row is open.
   *  An mp4 also plays in the preview. */
  motion?: string
  live?: { href: string; label: string }
  code?: string
}

// Each is 16:10, dark on white, with its subject on the left: the pictures cover the
// right. Phones crop to the subject.
const art = (name: string, strength: number): ArtFrame => ({
  src: `/art/work-${name}.webp`, focus: [0.3, 0.5], at: [0.3, 0.5], zoom: 1, tall: { at: [0.5, 0.5], zoom: 1 }, strength,
})

export const works: Work[] = [
  {
    title: 'Burrow & Blade',
    groups: ['Games'],
    kind: 'Game',
    year: '2026',
    role: 'Lead developer, team of four',
    text: 'An action roguelike with a cozy animal village to rebuild between runs. I programmed the core combat, saving, interface and a two-phase boss, and a map generator that joins hand-painted rooms into a new layout each run. I also wrote more than 1,400 of its 1,700 automated tests.',
    tech: ['Unity', 'C#', 'Python', 'Claude Code', 'PixelLab', 'ElevenLabs'],
    art: art('burrow', 0.75),
    pictures: ['burrow-fight.webp', 'burrow-boss.mp4', 'burrow-intro.mp4', 'burrow-thorns.webp', 'burrow-village.webp'],
    motion: 'burrow-fight.mp4',
    live: { href: 'https://anjujiang.itch.io/burrow-blade', label: 'Play in browser' },
  },
  {
    title: 'HackKnight 2026',
    groups: ['Web'],
    kind: 'Website',
    year: '2026',
    role: 'Lead developer',
    text: 'The official platform for a hackathon of more than 200 people, with registration, scheduling and an admin dashboard where organizers can move sessions while the event is running.',
    tech: ['React', 'TypeScript', 'Tailwind', 'Express', 'PostgreSQL', 'Supabase'],
    art: art('hackknight', 0.75),
    pictures: ['hackknight.webp', 'hackknight-schedule.webp', 'hackknight-events.webp', 'hackknight-sponsors.webp', 'hackknight-faq.webp'],
    motion: 'hackknight.mp4',
    live: { href: 'https://hackknight.org/', label: 'Visit site' },
  },
  {
    title: 'SplitBill',
    groups: ['Experience', 'Web'],
    kind: 'Web app',
    year: '2026',
    role: 'Web development fellow at CUNY Tech Prep, team of five',
    text: 'Scan a receipt with AI, share a link, and everyone at the table picks what they ordered from their own phone. I built the upload, item editing and assigning screens, and the rounding that makes every share add up to the exact total.',
    tech: ['Next.js', 'TypeScript', 'PostgreSQL', 'Prisma', 'Azure'],
    art: art('splitbill', 0.75),
    pictures: ['splitbill.webp', 'splitbill-assign.webp', 'splitbill-total.webp'],
    motion: 'splitbill.mp4',
    live: { href: 'https://ctpsplitbill-web.orangemoss-ffd1e12f.northcentralus.azurecontainerapps.io/', label: 'Visit site' },
    code: 'https://github.com/CTP-Split-Bill/CTP-Split-Bill',
  },
  {
    title: 'Pear Protocol',
    groups: ['Experience'],
    kind: 'Software tool',
    year: '2024',
    role: 'Software developer, January 2024 to January 2025',
    text: 'A Python tool that generated a collection of more than 10,000 images. It layers the artwork, controls how rare each trait is, and writes and checks the metadata.',
    tech: ['Python', 'Photoshop'],
    art: art('pear', 0.75),
    pictures: ['pear.webp'],
    motion: 'pear.gif',
    live: { href: 'https://www.pear.garden/', label: 'Visit site' },
  },
  {
    title: 'Color Palette Explorer',
    groups: ['Web'],
    kind: 'Web app',
    year: '2026',
    role: 'Developer',
    text: "Matches any image to 7,600 public-domain paintings with pgvector search reranked by Earth Mover's Distance, then explains the artists' use of color with cited sources.",
    tech: ['Python', 'React', 'TypeScript', 'Supabase', 'Gemini'],
    art: art('palette', 0.75),
    pictures: ['palette.webp'],
    motion: 'palette.mp4',
    code: 'https://github.com/ajiangny/RAG-Palette-Explorer',
  },
  {
    title: "Ronin's Revenge",
    groups: ['Games'],
    kind: 'Game',
    year: '2026',
    role: 'Solo developer',
    text: 'A Unity game with a C# dialogue engine that reacts to how you play, choosing from more than 600 conversations. Its 1,300 voice lines, sound effects and music tracks were made with ElevenLabs.',
    tech: ['Unity', 'C#', 'Node.js', 'Claude Code', 'ElevenLabs'],
    art: art('ronins', 0.75),
    pictures: [
      'ronins.webp', 'ronins-shirogane.mp4', 'ronins-benibana.mp4', 'ronins-dialogue.webp', 'ronins-boons.webp',
      'ronins-tutorial.mp4', 'ronins-poguru.webp', 'ronins-army.webp', 'ronins-beam.webp',
    ],
    motion: 'ronins-fight.mp4',
    live: { href: 'https://anjujiang.itch.io/ronins-revenge', label: 'Play in browser' },
    code: 'https://github.com/ajiangny/ronins_revenge',
  },
  {
    title: 'Code For All Brand',
    groups: ['Design'],
    kind: 'Brand identity',
    year: '2025',
    role: 'Designer',
    text: "A full redesign of the club's identity, with a new logo and a set of graphics that hold together across campus.",
    tech: ['Figma', 'Adobe CC'],
    art: art('cfa', 0.75),
    pictures: ['CFA.webp', 'CFA-logo.webp', 'CFA-cody.webp', 'CFA-variations.webp', 'CFA-colors.webp'],
    live: { href: '/docs/cfa-brand-guidelines.pdf', label: 'View brand guidelines' },
  },
  {
    title: 'Blind Box Trading App',
    groups: ['Web'],
    kind: 'Web app',
    year: '2023',
    role: 'Developer',
    text: 'Keep track of a blind box collection, trade with other collectors, and settle the deal in a live chat.',
    tech: ['React', 'TypeScript', 'Firebase', 'Vercel'],
    art: art('blindbox', 0.75),
    pictures: ['luckidraw.webp'],
    live: { href: 'https://lucki-draw.vercel.app/', label: 'Visit site' },
  },
  {
    title: 'Kanto Pokédex',
    groups: ['Web'],
    kind: 'Website',
    year: '2023',
    role: 'Developer',
    text: 'A pixel-art Pokédex of all 151 Kanto Pokémon, with live stats from PokéAPI, filters by type and animated sprites.',
    tech: ['HTML', 'CSS', 'JavaScript'],
    art: art('pokedex', 0.75),
    pictures: ['pokedex.webp'],
    live: { href: 'https://ajiangny.github.io/kanto-pokedex/', label: 'Visit site' },
  },
]

export const MORE_WORK = 'https://github.com/ajiangny'

/** The logos for the names used in `tech`. */
export const TECH_LOGOS: Record<string, LogoId> = {
  'Unity': 'unity', 'C#': 'csharp', 'Python': 'python', 'Claude Code': 'claude-code',
  'React': 'react', 'TypeScript': 'typescript', 'JavaScript': 'javascript', 'Tailwind': 'tailwindcss',
  'Express': 'expressjs', 'PostgreSQL': 'postgresql', 'Supabase': 'supabase', 'Next.js': 'nextjs',
  'Prisma': 'prisma', 'Azure': 'azure', 'Gemini': 'gemini', 'Node.js': 'nodejs', 'Figma': 'figma',
  'Vercel': 'vercel', 'Firebase': 'firebase',
  'PixelLab': 'pixellab', 'ElevenLabs': 'elevenlabs', 'Photoshop': 'photoshop', 'Adobe CC': 'adobe-cc', 'HTML': 'html5', 'CSS': 'css',
}
