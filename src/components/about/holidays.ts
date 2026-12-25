// holidays.ts — the days the calendar marks and the dogs look forward to
//
// Months are 0..11, as in newYork.ts.

export interface Holiday { id: HolidayId; name: string }
export type HolidayId = keyof typeof NAMES

const NAMES = {
  newyear: 'New Year’s Day', mlk: 'Martin Luther King Jr. Day', lunar: 'Lunar New Year', valentine: 'Valentine’s Day',
  patrick: 'St. Patrick’s Day', april: 'April Fools’ Day', easter: 'Easter', mother: 'Mother’s Day', memorial: 'Memorial Day',
  juneteenth: 'Juneteenth', father: 'Father’s Day', july4: 'Independence Day', dog: 'International Dog Day', labor: 'Labor Day',
  halloween: 'Halloween', thanksgiving: 'Thanksgiving', eve: 'Christmas Eve', christmas: 'Christmas Day', nye: 'New Year’s Eve',
}

const FIXED: [number, number, HolidayId][] = [
  [0, 1, 'newyear'], [1, 14, 'valentine'], [2, 17, 'patrick'], [3, 1, 'april'], [5, 19, 'juneteenth'], [6, 4, 'july4'],
  [7, 26, 'dog'], [9, 31, 'halloween'], [11, 24, 'eve'], [11, 25, 'christmas'], [11, 31, 'nye'],
]
// Month, weekday (0 = Sunday), which one of the month; -1 is the last.
const NTH: [number, number, number, HolidayId][] = [
  [0, 1, 3, 'mlk'], [4, 0, 2, 'mother'], [4, 1, -1, 'memorial'], [5, 0, 3, 'father'], [8, 1, 1, 'labor'], [10, 4, 4, 'thanksgiving'],
]
const LUNAR: Record<number, [number, number]> = {
  2026: [1, 17], 2027: [1, 6], 2028: [0, 26], 2029: [1, 13], 2030: [1, 3], 2031: [0, 23], 2032: [1, 11], 2033: [0, 31], 2034: [1, 19], 2035: [1, 8],
}

/** Easter Sunday (the Gregorian computus). */
function easter(y: number): [number, number] {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return [Math.floor(n / 31) - 1, (n % 31) + 1]
}

export function holidayOn(year: number, month: number, day: number): Holiday | null {
  const is = (d?: [number, number]) => !!d && d[0] === month && d[1] === day
  const weekday = new Date(Date.UTC(year, month, day)).getUTCDay()
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const id = FIXED.find(([m, d]) => is([m, d]))?.[2]
    ?? NTH.find(([m, w, n]) => m === month && w === weekday && (n < 0 ? day + 7 > last : Math.ceil(day / 7) === n))?.[3]
    ?? (is(LUNAR[year]) ? 'lunar' : is(easter(year)) ? 'easter' : null)
  return id && { id, name: NAMES[id] }
}

/** A holiday and how many days off it is: below 0 has been. */
export type Occasion = Holiday & { days: number }

/** The next one, today's included, if it is no more than `within` days off. */
export function nextHoliday(year: number, month: number, day: number, within: number): Occasion | null {
  for (let days = 0; days <= within; days++) {
    const at = new Date(Date.UTC(year, month, day + days))
    const h = holidayOn(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
    if (h) return { ...h, days }
  }
  return null
}

export const daysAway = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : days > 0 ? `in ${days} days` : `${-days} days ago`

/** Sent on window as the visitor points at a holiday in the calendar; the dogs may have something to say. */
export const POINTED = 'calendar:holiday'
export const pointAt = (o: Occasion) => window.dispatchEvent(new CustomEvent<Occasion>(POINTED, { detail: o }))
