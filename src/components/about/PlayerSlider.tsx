/**
 * PlayerSlider.tsx — the Spotify player's position and volume bars
 *
 * Over it the cursor becomes a bead on the bar, with a liquid strand back to
 * the thumb ("bead" in Cursor.tsx).
 */
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

interface Props {
  label: string
  text: string
  /** 0..1, as are all values here. */
  value: number
  step: number
  disabled?: boolean
  className?: string
  /** While dragging, and on keys. */
  onInput: (v: number) => void
  /** Let go. */
  onCommit?: (v: number) => void
  /** The finger was scrolling the page after all. */
  onCancel?: () => void
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

export default function PlayerSlider({ label, text, value, step, disabled, className = '', onInput, onCommit, onCancel }: Props) {
  const held = useRef(false)
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return clamp01((e.clientX - r.left) / r.width)
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return
    held.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    onInput(at(e))
  }
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (!held.current) return
    held.current = false
    onCommit?.(at(e))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowLeft: value - step, ArrowDown: value - step, ArrowRight: value + step, ArrowUp: value + step, Home: 0, End: 1 }[e.key]
    if (to === undefined || disabled) return
    e.preventDefault()
    onInput(clamp01(to))
    onCommit?.(clamp01(to))
  }
  const pct = `${value * 100}%`
  return (
    <div
      className={`player-slider ${className}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-disabled={disabled || undefined}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      aria-valuetext={text}
      data-cursor-pill={disabled ? undefined : 'bead'}
      onPointerDown={down}
      onPointerMove={(e) => { if (held.current) onInput(at(e)) }}
      onPointerUp={end}
      onPointerCancel={(e) => { if (!onCancel) end(e); else if (held.current) { held.current = false; onCancel() } }}
      onKeyDown={onKeyDown}
    >
      <span className="player-track"><span style={{ width: pct }} /></span>
      <span className="player-thumb" data-cursor-thumb style={{ left: pct }} />
    </div>
  )
}
