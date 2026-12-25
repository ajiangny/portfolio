// newYork.ts — the time and calendar where Andrew is, whatever the visitor's zone

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', // Intl knows its daylight saving
  hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit',
})

export function newYorkAt(at: Date) {
  const p = Object.fromEntries(format.formatToParts(at).map((x) => [x.type, x.value]))
  return {
    year: +p.year, month: +p.month - 1, day: +p.day,
    hour: String(+p.hour % 12 || 12),
    minute: p.minute.padStart(2, '0'),
    second: p.second.padStart(2, '0'),
    half: +p.hour < 12 ? 'AM' : 'PM',
  }
}

/** A month's weeks, Sunday first; 0 for days outside it. */
export function weeksOf(year: number, month: number) {
  const lead = new Date(Date.UTC(year, month, 1)).getUTCDay()
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const n = w * 7 + d - lead + 1
      return n > 0 && n <= days ? n : 0
    }))
}
