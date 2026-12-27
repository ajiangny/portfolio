/**
 * SittingDogs.tsx — Chanel and Coco beside the tree (upright phones)
 *
 * They stay where they are, one each side of the pot, and bark once when tapped.
 * Everywhere else they are Dogs.tsx, with a mind of their own.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { bark, warmDogs } from '../../style/dogSounds'

// In the art's own pixels, as in Dogs.tsx: a frame, the body's middle, and the body.
const DOGS = [
  { id: 'chanel', name: 'Chanel', w: 80, h: 76, mid: 42, body: [36, 62] },
  { id: 'coco', name: 'Coco', w: 64, h: 61, mid: 32, body: [32, 40] },
] as const
const SCALE = 1.5
const MOUTH_MS = 220 // into the bark, when the mouth is open

export default function SittingDogs() {
  const dpr = window.devicePixelRatio || 1
  const px = Math.max(1, Math.round(SCALE * dpr)) / dpr // whole pixels of the screen's
  const [barking, setBarking] = useState<string | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const timer = useRef(0)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { warmDogs(); io.disconnect() } })
    if (boxRef.current) io.observe(boxRef.current)
    return () => { io.disconnect(); window.clearTimeout(timer.current) }
  }, [])
  const tap = (id: 'chanel' | 'coco') => {
    if (barking) return
    setBarking(id)
    timer.current = window.setTimeout(() => bark(id), MOUTH_MS)
  }
  return (
    <div ref={boxRef} className="sit-dogs">
      {DOGS.map((d) => (
        <button
          key={d.id}
          type="button"
          aria-label={`${d.name} the dog`}
          data-dog={d.id}
          style={{ '--px': `${px}px`, '--w': d.w, '--h': d.h, '--mid': d.mid, width: d.body[0] * px, height: d.body[1] * px } as CSSProperties}
          onClick={() => tap(d.id)}
        >
          {(['idle', 'bark'] as const).map((sheet) => {
            const now = (barking === d.id) === (sheet === 'bark')
            return (
              <span key={sheet} hidden={!now}>
                <i data-sheet={sheet} style={{ backgroundImage: `url(/animation/${d.id}/${sheet}.png)` }} onAnimationEnd={() => setBarking(null)} />
              </span>
            )
          })}
        </button>
      ))}
    </div>
  )
}
