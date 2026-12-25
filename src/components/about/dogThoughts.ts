// dogThoughts.ts — what is on a dog's mind: asked to talk, by itself, or having eaten
//
// Something about right now (the weather and hour in New York, the music, the
// last meal, the other dog) or nothing much. Chanel is unimpressed; Coco isn't.
// Letters, digits and plain punctuation only: every character is spoken.

import { wordsOn } from './dogHolidays.ts'
import { remarksOn, type Place } from './dogPlaces.ts'
import type { FoodName } from './dogFood'
import type { Occasion } from './holidays'
import type { Weather } from './weather'

export type Speaker = 'chanel' | 'coco'
type Rng = () => number

export interface Mood {
  /** 0–23 in New York. */
  hour: number
  weather: Weather | null
  music: boolean
  /** What it last ate on this visit, and how many seconds ago. */
  ate: { food: string; ago: number } | null
  /** The other one is asleep. */
  alone: boolean
  /** A holiday, today or soon. */
  holiday?: Occasion | null
  /** Where it is standing. */
  place?: Place | null
}

type Lines = Record<Speaker, string[]>
const FULL_S = 90

const SKY: Record<string, Lines> = {
  rain: {
    chanel: ['It is raining. I refuse to go out.', 'Rain again. My beard will never dry.'],
    coco: ['It is raining! Puddles!', 'Rain makes me extra fluffy!'],
  },
  snow: {
    chanel: ['Snow. It gets between my toes.', 'It is snowing. Wake me in spring.'],
    coco: ['It is snowing! I am camouflaged!', 'Snow! Can we go eat it?'],
  },
  fog: {
    chanel: ['It is foggy. Suits my mood.'],
    coco: ['So foggy! Where did the city go?'],
  },
  cloud: {
    chanel: ['Cloudy. Good. No squinting.'],
    coco: ['That cloud looks like me!'],
  },
  clear: {
    chanel: ['Clear skies. I may consider a walk.'],
    coco: ['The sky is so clear! Walk? Walk?'],
  },
}

function warmth(f: number): Lines {
  if (f <= 35) return {
    chanel: [`${f} degrees. My paws object.`, `${f} degrees. I need a coat.`],
    coco: [`It is ${f} degrees! Snuggle time!`, `Brrr! ${f} degrees! Hold me!`],
  }
  if (f <= 60) return {
    chanel: [`${f} degrees. Tolerable.`],
    coco: [`${f} degrees! Perfect for zoomies!`],
  }
  if (f <= 80) return {
    chanel: [`${f} degrees. I will allow it.`],
    coco: [`${f} degrees! Park day?`],
  }
  return {
    chanel: [`${f} degrees. I am wearing fur.`],
    coco: [`${f} degrees! Ice cube please!`],
  }
}

function time(hour: number): Lines {
  if (hour < 5) return {
    chanel: ['It is late. Go to bed.', 'Why are we awake?'],
    coco: ['Shh! Everyone is asleep!', 'Midnight snack?'],
  }
  if (hour < 11) return {
    chanel: ['Morning. Do not talk to me yet.', 'Is it breakfast? It should be.'],
    coco: ['Good morning! Good morning!', 'I woke up and you are here!'],
  }
  if (hour < 17) return {
    chanel: ['Afternoon. Nap time.', 'I have been up for hours. Two.'],
    coco: ['Is it walk time yet?', 'The sunny spot moved again!'],
  }
  if (hour < 21) return {
    chanel: ['Evening. Where is dinner?', 'A long day of doing nothing.'],
    coco: ['Is it dinner time? I think it is!', 'Today was the best day!'],
  }
  return {
    chanel: ['Getting late. Dim the lights.', 'I am going to bed soon.'],
    coco: ['One more game before bed?', 'I am not sleepy! Yawn.'],
  }
}

const HUNGRY: Lines = {
  chanel: ['I have not eaten in years.', 'I smell steak. Is there steak?', 'My bowl is empty. So am I.'],
  coco: ['I am so hungry! Look at my eyes!', 'Snack? Did you say snack?', 'I could eat a whole fish!'],
}
const fed = (food: string): Lines => ({
  chanel: [`The ${food} was acceptable.`, `More ${food}. If you insist.`],
  coco: [`That ${food} was the best thing ever!`, `I still taste the ${food}! Yum!`],
})
const SILENCE: Lines = {
  chanel: ['Too quiet. Put on some jazz.', 'I would dance. If there was music.'],
  coco: ['Can we play a song? Please?', 'My paws want to dance!'],
}
const SONG: Lines = {
  chanel: ['This song is fine. I may sway.', 'Do not watch me dance.'],
  coco: ['I love this song! Dance with me!', 'Turn it up! Turn it up!'],
}
const FRIEND: Lines = {
  chanel: ['Coco is loud. I like Coco anyway.', 'Coco thinks the ball is alive.'],
  coco: ['Chanel is my best friend!', 'Chanel pretends not to have fun!'],
}
const FRIEND_ASLEEP: Lines = {
  chanel: ['Coco is asleep. Finally.'],
  coco: ['Shh. Chanel is snoring.'],
}
const NOTHING: Lines = {
  chanel: ['I was thinking. Now I am not.', 'You may pet me. Briefly.', 'I saw a squirrel once. Once.', 'The bonsai is growing. I checked.'],
  coco: ['Hi! Hi! Hi! Hi!', 'You smell nice!', 'I chased my tail and won!', 'Are you staying? Please stay!'],
}

const HERE: Lines = {
  chanel: ['Andrew codes. I supervise.', 'Mind the tail.'],
  coco: ['Click me! Click me!', 'Andrew made this! And me!', 'Pick me up! I can fly!', 'Is that your cursor? Can I chase it?'],
}
/** To what the other one just said. */
const REPLY: Lines = {
  chanel: ['If you say so.', 'Quiet, Coco.', 'Hm.', 'You said that yesterday.'],
  coco: ['You are so wise, Chanel!', 'Really? Really?', 'I was thinking that too!', 'Haha! Good one!'],
}
const TASTE: Record<FoodName, Lines> = {
  biscuit: {
    chanel: ['Dry. Like my humor.', 'A biscuit. How traditional.'],
    coco: ['Crunchy! Crunchy! Crunchy!', 'It is shaped like a bone! Genius!'],
  },
  steak: {
    chanel: ['Finally. Someone with taste.', 'Medium rare. You may stay.'],
    coco: ['Steak? For me? I am a big dog now!', 'This is the best day of my life!'],
  },
  watermelon: {
    chanel: ['Refreshing. My beard is wet.', 'I ate the seeds. No regrets.'],
    coco: ['So juicy! It is all over my face!', 'It tastes like summer!'],
  },
  strawberry: {
    chanel: ['Small. Sweet. Like Coco.', 'One strawberry? Just one?'],
    coco: ['It is tiny and cute like me!', 'Sweet! Is my nose red now?'],
  },
  fish: {
    chanel: ['Do not smell my breath.', 'Fish. The cat was right.'],
    coco: ['Fishy kisses for everyone!', 'It looked at me! I ate it anyway!'],
  },
}

/** Everything it might say now, by subject. */
export function thoughts(who: Speaker, m: Mood): string[][] {
  const full = m.ate && m.ate.ago < FULL_S
  return [
    ...(m.weather ? [[...(m.weather.sky ? SKY[m.weather.sky][who] : []), ...warmth(m.weather.f)[who]]] : []),
    time(m.hour)[who],
    ...(m.holiday ? [wordsOn(who, m.holiday)] : []),
    full ? fed(m.ate!.food)[who] : HUNGRY[who],
    (m.music ? SONG : SILENCE)[who],
    (m.alone ? FRIEND_ASLEEP : FRIEND)[who],
    NOTHING[who],
    HERE[who],
  ]
}

const oneOf = (groups: string[][], lately: string[], rng: Rng) => {
  const fresh = groups.map((g) => g.filter((l) => !lately.includes(l))).filter((g) => g.length)
  const from = fresh.length ? fresh : groups
  const group = from[Math.floor(rng() * from.length)]
  return group[Math.floor(rng() * group.length)]
}

/** Something of where it is, half the time (or `here`: for certain); else any other
 *  subject, each as likely as the next. Nothing in `lately`. */
export function think(who: Speaker, m: Mood, lately: string[], rng: Rng, here = false) {
  const local = m.place ? remarksOn(who, m.place) : []
  const fresh = local.some((g) => g.some((l) => !lately.includes(l)))
  return oneOf(fresh && (here || rng() < 0.5) ? local : thoughts(who, m), lately, rng)
}
export const reply = (who: Speaker, lately: string[], rng: Rng) => oneOf([REPLY[who]], lately, rng)
/** Of a holiday, today's or one pointed at. */
export const cheer = (who: Speaker, h: Occasion, lately: string[], rng: Rng) => oneOf([wordsOn(who, h)], lately, rng)
/** What it thought of what it has just eaten. */
export const taste = (who: Speaker, food: FoodName, lately: string[], rng: Rng) => oneOf([TASTE[food][who]], lately, rng)
