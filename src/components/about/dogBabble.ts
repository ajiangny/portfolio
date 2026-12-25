// dogBabble.ts — a line of text as babble, one syllable per letter
//
// The villagers' voice from Burrow & Blade (BabbleSchedule.cs): every letter
// plays its own clip from a spoken alphabet, vowels sit a little higher, a
// question rises at the end, and spaces and punctuation are rests.

export interface Blip {
  /** When, in letters from the start. */
  slot: number
  /** Which clip: a = 0 … z = 25. */
  clip: number
  semis: number
  loud: number
}

const PAUSE = 3
const isPause = (c: string) => '.,!?;:…'.includes(c)
const isSaid = (c: string) => /[a-z0-9]/i.test(c)
const rest = (c: string) => (isSaid(c) || c === ' ' ? 1 : isPause(c) ? PAUSE : 0)

export function babble(text: string): Blip[] {
  const blips: Blip[] = []
  let slot = 0
  let from = 0 // the sentence's first
  for (const c of text) {
    if (isSaid(c)) {
      const l = c.toLowerCase()
      const n = l.charCodeAt(0) - 97
      blips.push({ slot, clip: n >= 0 ? n : (l.charCodeAt(0) * 7919 + 13) % 26, semis: 'aeiouy'.includes(l) ? 2 : 0, loud: 1 })
    } else if (isPause(c)) {
      if (c === '?' && blips.length > from) blips[blips.length - 1].semis += 3
      if (c === '!') for (let i = from; i < blips.length; i++) blips[i].loud = 1.2
      from = blips.length
    }
    slot += rest(c)
  }
  return blips
}

/** For each character, the slot it is written at, in step with the voice. */
export function slotsOf(text: string) {
  let slot = 0
  return [...text].map((c) => { const at = slot; slot += rest(c); return at })
}
