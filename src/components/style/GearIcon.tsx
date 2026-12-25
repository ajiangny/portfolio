/**
 * GearIcon.tsx — the nav's Settings mark: a gothic gear
 *
 * Eight diamond-headed teeth (the terminals of the blackletter name) round a
 * body with a four-point star cut out of it. Hover cranks it a quarter turn;
 * open holds it at 45°, where the teeth line up again and only the star has
 * turned (.gear-icon in index.css).
 */
const GEAR = 'M10.9 5.09L11.02 4.26L10.05 2.81L12 0.4L13.95 2.81L12.98 4.26L13.1 5.09A7 7 0 0 1 16.11 6.34L16.11 6.34L16.78 5.84L17.12 4.12L20.2 3.8L19.88 6.88L18.16 7.22L17.66 7.89A7 7 0 0 1 18.91 10.9L18.91 10.9L19.74 11.02L21.19 10.05L23.6 12L21.19 13.95L19.74 12.98L18.91 13.1A7 7 0 0 1 17.66 16.11L17.66 16.11L18.16 16.78L19.88 17.12L20.2 20.2L17.12 19.88L16.78 18.16L16.11 17.66A7 7 0 0 1 13.1 18.91L13.1 18.91L12.98 19.74L13.95 21.19L12 23.6L10.05 21.19L11.02 19.74L10.9 18.91A7 7 0 0 1 7.89 17.66L7.89 17.66L7.22 18.16L6.88 19.88L3.8 20.2L4.12 17.12L5.84 16.78L6.34 16.11A7 7 0 0 1 5.09 13.1L5.09 13.1L4.26 12.98L2.81 13.95L0.4 12L2.81 10.05L4.26 11.02L5.09 10.9A7 7 0 0 1 6.34 7.89L6.34 7.89L5.84 7.22L4.12 6.88L3.8 3.8L6.88 4.12L7.22 5.84L7.89 6.34A7 7 0 0 1 10.9 5.09ZM12 7Q12.78 11.22 17 12Q12.78 12.78 12 17Q11.22 12.78 7 12Q11.22 11.22 12 7Z'

export default function GearIcon({ size = 22 }: { size?: number }) {
  return (
    <svg className="gear-icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path fillRule="evenodd" d={GEAR} />
    </svg>
  )
}
