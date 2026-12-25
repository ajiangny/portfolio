// contributions.ts — GitHub contributions by year, and the bonsai level they earn
//
// /api/contributions serves the live numbers; SNAPSHOT stands in when it can't.

export interface ContributionYear {
  year: number
  months: number[] // January first; months still to come are 0
}

// Contributions in a year needed for each level. Set against real people: a
// typical active CS student reaches 3 (an estimate; no published average was
// found), and a full-time developer's ~670 commits a year lands in 5.
export const LEVEL_FROM = [1, 20, 100, 250, 500, 1000] as const

/** 0 (an empty pot) to 6. */
export const levelOf = (total: number) => LEVEL_FROM.filter((from) => total >= from).length

/** Running total at the end of each month. */
export const runningTotals = (months: number[]) => {
  let sum = 0
  return months.map((n) => (sum += n))
}

export const totalOf = (y: ContributionYear) => y.months.reduce((a, b) => a + b, 0)

/** The newest year, unless it has barely begun: January shouldn't open on an empty pot. */
export const openingYear = (years: ContributionYear[]) => {
  const newest = years[years.length - 1]
  const before = years[years.length - 2]
  return (!before || levelOf(totalOf(newest)) >= 3 ? newest : before).year
}

// github.com/ajiangny on 2026-12-25, oldest first.
export const SNAPSHOT: ContributionYear[] = [
  { year: 2023, months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 6] }, // 14
  { year: 2024, months: [17, 1, 3, 0, 0, 0, 0, 0, 0, 2, 0, 0] }, // 23
  { year: 2025, months: [3, 0, 0, 7, 3, 7, 10, 15, 38, 0, 2, 0] }, // 85
  { year: 2026, months: [36, 22, 3, 78, 13, 307, 62, 175, 84, 627, 431, 199] }, // 2,037
]
