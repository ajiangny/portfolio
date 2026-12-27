/** OpenButton.tsx — covers a small tile, which opens over the page when pressed (useOpenOver.ts). */
import type { Ref } from 'react'

export default function OpenButton({ ref, open, label, text, onClick }: { ref: Ref<HTMLButtonElement>; open: boolean; label: string; text?: string; onClick: () => void }) {
  return (
    <button ref={ref} type="button" className="over-open" data-sfx aria-expanded={open} aria-label={label} onClick={onClick}>
      {text}
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 4 6 8.5 10.5 4" /></svg>
    </button>
  )
}
