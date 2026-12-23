import {
  SPRITES,
  SPRITE_GRID,
  SPRITE_PALETTE,
  type SpriteName,
} from '@/design/sprites'
import { cn } from '@/lib/utils'

// Whole multiples of the 14-pixel grid, so a sprite never blurs.
const SIZES = { sm: 28, md: 42, lg: 56, xl: 84 } as const

export type SpriteProps = {
  name: SpriteName
  size?: keyof typeof SIZES
  className?: string
}

// A decorative pixel picture. The words beside it carry the meaning, so it is
// always hidden from assistive tech.
export function Sprite({ name, size = 'sm', className }: SpriteProps) {
  const px = SIZES[size]
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-slot="sprite"
      data-sprite={name}
      width={px}
      height={px}
      viewBox={`0 0 ${SPRITE_GRID} ${SPRITE_GRID}`}
      shapeRendering="crispEdges"
      className={cn('block shrink-0', className)}
    >
      {pathsOf(SPRITES[name]).map(([color, d]) => (
        <path key={color} d={d} fill={`var(--sprite-${color})`} />
      ))}
    </svg>
  )
}

// One path for each color, with neighbouring pixels of a row joined.
function pathsOf(rows: readonly string[]): Array<[string, string]> {
  const paths = new Map<string, string>()
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const letter = row[x]
      let end = x + 1
      while (end < row.length && row[end] === letter) end++
      const color = SPRITE_PALETTE[letter]
      if (color) {
        const run = `M${x} ${y}h${end - x}v1h${x - end}z`
        paths.set(color, (paths.get(color) ?? '') + run)
      }
      x = end
    }
  })
  return [...paths]
}
