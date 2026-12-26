// dogPlaces.ts — what each dog has to say about the frame it is standing in
//
// A tile puts what it is showing right now in `data-now` (the year and its
// contributions, the lit logo, the status, the song), so the lines can be about that.
// Same letters as dogThoughts.ts: every character is spoken.

type Lines = Record<'chanel' | 'coco', string[]>

export const PLACES = ['bonsai', 'photo', 'clock', 'tech', 'bio', 'status', 'player', 'social', 'contact'] as const
export type PlaceId = typeof PLACES[number]
export interface Place {
  id: PlaceId
  /** What it is showing, '' if nothing in particular. */
  now: string
}

/** The place a frame's element is. Contact's is not a tile. */
export function placeOf(el: Element | undefined): Place | null {
  if (!el) return null
  if (el.classList.contains('ab-profile')) return { id: 'photo', now: '' }
  const tile = el.querySelector<HTMLElement>('.ab-tile')
  if (!tile) return { id: 'contact', now: (el as HTMLElement).dataset?.now ?? '' }
  const id = PLACES.find((p) => tile.classList.contains(p))
  return id ? { id, now: tile.dataset.now ?? '' } : null
}

/** As it can be said aloud; '' if it can't, or takes too long. */
export function sayable(name: string, most = 22) {
  const s = name.replace(/\s*[([].*$| - .*$/, '').replace(/#/g, ' sharp').replace(/\+\+/g, ' plus plus').replace(/&/g, 'and').replace(/['’]/g, '').trim()
  return s.length <= most && /^[a-z0-9][a-z0-9 .,!?-]*$/i.test(s) ? s : ''
}

const ALWAYS: Record<PlaceId, Lines> = {
  bonsai: {
    chanel: ['I guard this tree. Slowly.', 'Each leaf is a commit. I counted.', 'Do not water it. It runs on code.'],
    coco: ['This tree is so big! Or am I small?', 'I did not pee on the tree! Promise!', 'More code, more leaves!'],
  },
  photo: {
    chanel: ['That is my human. Decent hair.', 'Good photo. It lacks a dog.', 'I taught Andrew that smile.'],
    coco: ['That is Andrew! That is my human!', 'I am in the photo now! Cheese!', 'Look at the water! Can we swim?'],
  },
  clock: {
    chanel: ['Time passes. I nap.', 'This clock is never dinner time.', 'New York never sleeps. I do.'],
    coco: ['The numbers keep changing! Magic!', 'Tick tock! Is it walk time?', 'Hello from New York!'],
  },
  tech: {
    chanel: ['So many logos. None are edible.', 'I know one language. Bark.', 'I reviewed the code. Needs treats.'],
    coco: ['So many shiny logos!', 'I can code too! Woof world!', 'Which one makes the snacks?'],
  },
  bio: {
    chanel: ['I am not mentioned here. Odd.', 'It says cooking. I am available.', 'Long read. I did it twice.', 'Hiking. I prefer to be carried.'],
    coco: ['Andrew cooks! I taste test!', 'So many words! Is my name there?', 'I helped write this! With my paws!', 'We go hiking! I sniff every tree!'],
  },
  status: {
    chanel: ['My status? Unimpressed.', 'Status: lying down soon.'],
    coco: ['My status is happy!', 'Status: very fluffy!'],
  },
  player: {
    chanel: ['Good stage. Poor lighting.', 'I prefer vinyl.'],
    coco: ['The record spins! Can I ride it?', 'DJ Coco is here!'],
  },
  social: {
    chanel: ['Read the resume. I approved it.', 'I do not do social media.'],
    coco: ['Follow Andrew! And me!', 'Say hi on LinkedIn! Say Coco sent you!'],
  },
  contact: {
    chanel: ['You reached the end. Well done.', 'Write to Andrew. Mention steak.', 'I guard this fire. It is mine.', 'The tent is also mine.', 'Steak goes on the fire. Just saying.'],
    coco: ['Send an email! I love mail!', 'Do not go yet! Stay a bit!', 'The fire is so warm! And bright!', 'Can we have marshmallows? Please?', 'Say hi to Andrew for me!'],
  },
}

// By a word in the status line (STATUS_ITEMS in aboutData.ts)
const STATUS: Record<string, Lines> = {
  internships: { chanel: ['Hire Andrew. I need steak money.'], coco: ['Please hire Andrew! Please please!'] },
  President: { chanel: ['President? I run this house.'], coco: ['My human is a president! Wow!'] },
  Fellow: { chanel: ['A fellow. How distinguished.'], coco: ['Tech Prep! I prep snacks!'] },
  Burrow: { chanel: ['A burrow game. I dig it.'], coco: ['Andrew makes games! Am I in it?'] },
  HackKnight: { chanel: ['HackKnight. I guard the castle.'], coco: ['HackKnight! I want a tiny sword!'] },
  system: { chanel: ['System design. I designed the nap.'], coco: ['Studying! I sit on the notes!'] },
  Tactics: { chanel: ['Tactics. Mine is staring.'], coco: ['Game time! I pick the cute ones!'] },
  Sketching: { chanel: ['Sketch my good side. Both.'], coco: ['Draw me! Draw me! I sit still!'] },
}

function showing({ id, now }: Place): Lines | null {
  if (!now) return null
  if (id === 'bonsai') {
    const [year, count] = now.split(' ')
    return {
      chanel: [`${count} contributions. I made zero.`, `${year} was a leafy year.`],
      coco: [`${count} contributions! That is a lot!`, `The ${year} tree is so pretty!`],
    }
  }
  if (id === 'status') return Object.entries(STATUS).find(([word]) => now.includes(word))?.[1] ?? null
  if (id === 'contact') return { chanel: ['Stars. Too many to guard.'], coco: ['So many stars! I counted ten!'] }
  const it = sayable(now)
  if (!it) return null
  if (id === 'clock') return {
    chanel: [`${it}. They are all the same.`],
    coco: [`Happy ${it}! Best day of the week!`],
  }
  if (id === 'tech') return {
    chanel: [`${it}. I have opinions.`, `${it}. Is that a treat?`],
    coco: [`${it}! I know that one!`, `Ooh! ${it}! Can I lick it?`],
  }
  if (id === 'player') return {
    chanel: [`${it}. Fine choice.`],
    coco: [`${it} is my favorite song!`],
  }
  return null
}

/** What it might say of the place: of what is on show, and of the place itself. */
export function remarksOn(who: 'chanel' | 'coco', place: Place): string[][] {
  const now = showing(place)
  return [...(now ? [now[who]] : []), ALWAYS[place.id][who]]
}
