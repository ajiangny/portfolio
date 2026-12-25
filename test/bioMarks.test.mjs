// test/bioMarks.test.mjs — run: node --test test/bioMarks.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { piecesOf, readMarks } from '../src/components/about/bioMarks.ts'
import { BIO_PARAGRAPHS } from '../src/data/aboutData.ts'

test('marks are read and taken out of the text', () => {
  assert.deepEqual(readMarks('*a* b *cd*.'), { text: 'a b cd.', marks: [[0, 1], [4, 6]] })
  assert.deepEqual(readMarks('plain'), { text: 'plain', marks: [] })
})

test('pieces put the text back together, wherever it is cut', () => {
  for (const p of BIO_PARAGRAPHS) {
    const m = readMarks(p)
    assert.ok(!m.text.includes('*') && m.marks.length)
    for (let end = 0; end <= m.text.length; end += 7) {
      const pieces = piecesOf(m, end, [0, 40, 85])
      assert.equal(pieces.map((x) => x.text).join(''), m.text.slice(0, end))
      for (const x of pieces) if (x.marked) assert.ok(m.marks.some(([a, b]) => x.from >= a && x.from < b))
    }
  }
  const hobbies = piecesOf(readMarks(BIO_PARAGRAPHS[2])).filter((x) => x.marked).map((x) => x.text)
  assert.deepEqual(hobbies, ['sketching', 'cooking', 'hiking', 'Teamfight Tactics'])
})
