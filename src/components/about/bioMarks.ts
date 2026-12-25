// bioMarks.ts — *marked* words in the bio, which glow (.bio-text mark in index.css)

export interface Marked {
  /** Without the asterisks. */
  text: string
  /** From, to. */
  marks: [number, number][]
}

export function readMarks(source: string): Marked {
  const marks: [number, number][] = []
  let text = ''
  source.split('*').forEach((part, i) => {
    if (i % 2) marks.push([text.length, text.length + part.length])
    text += part
  })
  return { text, marks }
}

export interface Piece {
  text: string
  from: number
  marked: boolean
}

/** `text` up to `end`, in pieces: cut where a mark starts or ends, and at each of `breaks`. */
export function piecesOf({ text, marks }: Marked, end = text.length, breaks: number[] = []): Piece[] {
  const cuts = [...new Set([0, end, ...marks.flat(), ...breaks])].filter((c) => c <= end).sort((a, b) => a - b)
  return cuts.slice(1).map((to, i) => {
    const from = cuts[i]
    return { text: text.slice(from, to), from, marked: marks.some(([a, b]) => from >= a && to <= b) }
  })
}
