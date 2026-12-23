import { useEffect, useId, useState } from 'react'

import { useReduceMotion } from '@/design/reduce-motion'
import { tokens } from '@/design/tokens'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type ScoreGaugeProps = {
  // Final score in [0, 100]. Values outside the range clamp.
  score: number
  // Width of the health bar in px. The bar rounds down so that every segment
  // is a whole number of pixels wide.
  size?: number
  // When true, the bar fills from empty over `duration-reveal` in the six
  // frames of `ease-step`. Defaults to true; pass false in Storybook so the
  // visual snapshot is deterministic.
  animate?: boolean
  // Accessible label, and the words beside the number.
  label?: string
  className?: string
}

const DEFAULT_SIZE = tokens.sizes.scoreGaugeSize

// The post-session score (DESIGN-SYSTEM.md §4): the number, its name, and a
// health bar under them. The number carries the meaning; the bar's length and
// color only repeat it.
export function ScoreGauge({
  score,
  size = DEFAULT_SIZE,
  animate = true,
  label = strings.report.score.label,
  className,
}: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const headingId = useId()
  return (
    <div
      role="img"
      aria-labelledby={headingId}
      className={cn('inline-flex flex-col gap-3', className)}
      data-testid="score-gauge"
    >
      <span id={headingId} className="sr-only">
        {strings.report.score.ariaLabel(label, clamped)}
      </span>
      <div aria-hidden="true" className="flex items-end gap-2.5">
        <span className="text-3xl leading-none font-bold tracking-tight text-text-primary tabular-nums">
          {clamped}
        </span>
        <span className="flex flex-col text-sm leading-tight whitespace-nowrap">
          <span className="font-medium text-text-primary">{label}</span>
          <span className="text-text-muted">{strings.report.score.outOf}</span>
        </span>
      </div>
      <HealthBar score={clamped} size={size} animate={animate} />
    </div>
  )
}

const SEGMENTS = 20
const SEGMENT_GAP = tokens.space[1] / 2
// The 2px frame, and 2px of air inside it.
const BAR_INSET = tokens.space[1]

// A full bar means 100 and an empty one means 0, so nothing in between may
// round to either.
function filledSegments(score: number): number {
  if (score <= 0) return 0
  return Math.max(1, Math.floor((score / 100) * SEGMENTS))
}

function toneFor(score: number): string {
  if (score >= 70) return 'bg-status-focused'
  if (score >= 40) return 'bg-status-warning'
  return 'bg-status-alerted'
}

// Decorative: always put the number beside it. A null score draws the empty
// bar, so a report without a score keeps the same footprint.
export function HealthBar({
  score,
  size = DEFAULT_SIZE,
  animate = false,
}: {
  score: number | null
  size?: number
  animate?: boolean
}) {
  const gaps = (SEGMENTS - 1) * SEGMENT_GAP
  const segment = Math.max(
    1,
    Math.floor((size - 2 * BAR_INSET - gaps) / SEGMENTS)
  )
  const filled = filledSegments(score ?? 0)
  const fillWidth = filled * (segment + SEGMENT_GAP)

  // Reduced motion source of truth (V3-P7): OR of the V1-P11 setting and
  // the OS `prefers-reduced-motion: reduce` query. The CSS kill switch in
  // index.css would already clamp the transition under reduced motion, but
  // the bar also needs to skip the empty→full reveal entirely, so that it
  // never paints one frame of a score of zero.
  const reveal = useReduceMotion() ? false : animate
  const [revealed, setRevealed] = useState(false)
  useEffect(() => {
    if (!reveal) return
    // Defer one frame so the empty bar paints before the transition,
    // otherwise the browser composites both states in the same paint and
    // the reveal is invisible.
    const raf = window.requestAnimationFrame(() => setRevealed(true))
    return () => window.cancelAnimationFrame(raf)
  }, [reveal])

  return (
    <div
      aria-hidden="true"
      className="relative pixel-notch h-6 max-w-full overflow-hidden bg-bg-sunk edge-border-default"
      style={{ width: SEGMENTS * segment + gaps + 2 * BAR_INSET }}
    >
      <Segments count={SEGMENTS} width={segment} className="bg-border-subtle" />
      <div
        className={cn(
          'absolute inset-y-0 left-0 overflow-hidden',
          reveal && 'transition-[width] duration-reveal ease-step'
        )}
        style={{ width: reveal && !revealed ? 0 : BAR_INSET + fillWidth }}
      >
        <Segments
          count={filled}
          width={segment}
          className={toneFor(score ?? 0)}
        />
      </div>
    </div>
  )
}

function Segments({
  count,
  width,
  className,
}: {
  count: number
  width: number
  className: string
}) {
  return (
    <div className="absolute inset-y-1 left-1 flex gap-0.5">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn('h-full shrink-0', className)}
          style={{ width }}
        />
      ))}
    </div>
  )
}
