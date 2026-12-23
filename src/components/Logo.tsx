import { cn } from '@/lib/utils'
import { strings } from '@/strings'

const SIZES = {
  sm: 24,
  md: 32,
  lg: 48,
  xl: 96,
} as const

export type LogoSize = keyof typeof SIZES

// o square, h its lit edge, d its shaded edge, g the focus dot, i the line that
// keeps the dot apart from the square.
const COLORS: Record<string, string> = {
  o: 'var(--color-accent-default)',
  h: 'var(--color-accent-shine)',
  d: 'var(--color-accent-shade)',
  g: 'var(--color-status-focused)',
  i: 'var(--color-text-inverse)',
}

const MARK = [
  '..hhhhhhhhhhhh..',
  '.oooooooooooooo.',
  'oooooooooooooooo',
  'ooooooiiiioooooo',
  'ooooiiggggiioooo',
  'ooooiggggggioooo',
  'oooiggggggggiooo',
  'oooiggggggggiooo',
  'oooiggggggggiooo',
  'oooiggggggggiooo',
  'ooooiggggggioooo',
  'ooooiiggggiioooo',
  'ooooooiiiioooooo',
  'oooooooooooooooo',
  '.dddddddddddddd.',
  '..dddddddddddd..',
]

// 24 is not a multiple of 16, so the smallest size has a drawing of its own.
const SMALL_MARK = [
  '.hhhhhhhhhh.',
  'oooooooooooo',
  'ooooiiiioooo',
  'oooiggggiooo',
  'ooiggggggioo',
  'ooiggggggioo',
  'ooiggggggioo',
  'ooiggggggioo',
  'oooiggggiooo',
  'ooooiiiioooo',
  'oooooooooooo',
  '.dddddddddd.',
]

export function Logo({
  size = 'md',
  className,
  monochrome = false,
}: {
  size?: LogoSize
  className?: string
  monochrome?: boolean
}) {
  const px = SIZES[size]
  const mark = size === 'sm' ? SMALL_MARK : MARK

  return (
    <svg
      role="img"
      aria-label={strings.chrome.logoAriaLabel}
      width={px}
      height={px}
      viewBox={`0 0 ${mark.length} ${mark.length}`}
      shapeRendering="crispEdges"
      className={cn('inline-block shrink-0', className)}
    >
      {monochrome ? (
        // One color can't draw the line around the dot, so it is cut out.
        <path d={pathOf(mark, 'ohdg')} fill="currentColor" />
      ) : (
        Object.entries(COLORS).map(([letter, color]) => (
          <path key={letter} d={pathOf(mark, letter)} fill={color} />
        ))
      )}
    </svg>
  )
}

function pathOf(mark: readonly string[], letters: string): string {
  let d = ''
  mark.forEach((row, y) => {
    for (const run of row.matchAll(new RegExp(`[${letters}]+`, 'g'))) {
      d += `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`
    }
  })
  return d
}
