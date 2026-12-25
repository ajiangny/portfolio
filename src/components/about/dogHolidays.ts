// dogHolidays.ts — what each dog makes of a holiday: on the day, before it and after
//
// Same letters as dogThoughts.ts: every character is spoken.

import { sayable } from './dogPlaces.ts'
import type { HolidayId, Occasion } from './holidays'

type Lines = Record<'chanel' | 'coco', string[]>

const ON: Record<HolidayId, Lines> = {
  newyear: { chanel: ['A new year. Same naps.', 'My resolution is more steak.'], coco: ['Happy New Year! I am one year fluffier!', 'New year! New snacks!'] },
  mlk: { chanel: ['A day for kindness. Even to Coco.'], coco: ['Be kind to everyone today! Every day!'] },
  lunar: { chanel: ['Happy Lunar New Year. Dumplings, please.', 'I accept red envelopes.'], coco: ['Happy Lunar New Year! Dumplings!', 'Red envelope? For me?'] },
  valentine: { chanel: ['Valentines Day. You may pet me twice.', 'I love steak. There. I said it.'], coco: ['Be my Valentine! Please!', 'I love you! And you! And you!'] },
  patrick: { chanel: ['I am not wearing green.'], coco: ['I found a lucky clover! I ate it!'] },
  april: { chanel: ['I love baths. April Fools.', 'Coco told a joke. I did not laugh.'], coco: ['I am a cat! April Fools!', 'Meow! Did I trick you?'] },
  easter: { chanel: ['I know where the eggs are. All of them.'], coco: ['Egg hunt! I am so good at sniffing!', 'Am I a bunny? I hop like one!'] },
  mother: { chanel: ['Call your mother. I will wait.'], coco: ['Happy Mothers Day! Hug your mom!'] },
  memorial: { chanel: ['A quiet day. We remember.'], coco: ['Today we remember. I will sit nicely.'] },
  juneteenth: { chanel: ['Juneteenth. A day for freedom.'], coco: ['Happy Juneteenth! Freedom for everyone!'] },
  father: { chanel: ['Call your father. Bring me a steak.'], coco: ['Happy Fathers Day! Hug your dad!'] },
  july4: { chanel: ['Fireworks. I will be under the sofa.', 'I smell a barbecue. Lead the way.'], coco: ['Happy Fourth of July! Hot dogs! Not me!', 'Boom! Was that a firework?'] },
  dog: { chanel: ['It is Dog Day. Bow to me.', 'My day. Finally. Bring steak.'], coco: ['It is Dog Day! That is us! That is us!', 'Happy me day! Happy Chanel day!'] },
  labor: { chanel: ['Labor Day. I have never worked.'], coco: ['No work today! Only play!'] },
  halloween: { chanel: ['I am dressed as a dog.', 'Boo. That was my best effort.'], coco: ['Trick or treat! Treat! Treat!', 'Boo! Did I scare you? Sorry!'] },
  thanksgiving: { chanel: ['I am thankful for turkey. Pass it.', 'I will be under the table.'], coco: ['I am thankful for you!', 'Turkey! Turkey! Turkey!'] },
  eve: { chanel: ['Santa comes tonight. I will allow it.', 'Those cookies are for Santa. Were.'], coco: ['Santa comes tonight! I was so good!', 'I can not sleep! It is Christmas Eve!'] },
  christmas: { chanel: ['Merry Christmas. Where is my steak?', 'I got a sweater. It is on Coco now.'], coco: ['Merry Christmas! Merry Christmas!', 'Did Santa bring me a ball?', 'You are my favorite present!'] },
  nye: { chanel: ['Wake me at midnight. Or do not.', 'Last nap of the year.'], coco: ['Is it midnight yet? How about now?', 'Ten! Nine! Eight! What comes next?'] },
}
/** Days that are not for jokes, or dancing. */
export const SOLEMN: HolidayId[] = ['mlk', 'memorial', 'juneteenth']

/** What it might say of it, however far off. */
export function wordsOn(who: 'chanel' | 'coco', { id, name, days }: Occasion): string[] {
  if (days === 0) return ON[id][who]
  const it = sayable(name, 30)
  if (SOLEMN.includes(id)) return who === 'chanel' ? [`${it}. An important day.`] : [`${it}! A day to be kind!`]
  if (days < 0) return who === 'chanel' ? [`${it} is over. I slept well.`, `I am still full from ${it}.`] : [`I miss ${it} already!`, `Can we do ${it} again?`]
  if (days === 1) return who === 'chanel' ? [`${it} is tomorrow. Noted.`] : [`${it} is tomorrow! Tomorrow!`]
  return who === 'chanel'
    ? [`${days} days until ${it}. I can wait.`, `${it} is coming. I want steak.`]
    : [`Only ${days} days until ${it}!`, `${days} more sleeps until ${it}!`]
}
