import { useEffect, useState } from 'react'

import { Sprite } from '@/components/Sprite'
import { tokens } from '@/design/tokens'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type BreakCountdownBadgeProps = {
  // Wall-clock ms epoch the break is scheduled to end. Null suppresses
  // the badge so an upstream "no break active" state has no edge-case
  // branch.
  endsAt: number | null
  className?: string
  // Test seam — production uses Date.now via a 1 s interval.
  now?: () => number
}

// V2-P7 — Persistent countdown badge while an approved break is active.
// Placed like SelfWarningBadge, in the same large frame, with a moon and a
// clock so it reads as "you're on a break" at a glance. The break
// rule layer in features/session/break.ts owns the actual end timer;
// this component is purely presentational and ticks once per second so
// the displayed mm:ss stays current.
export function BreakCountdownBadge({
  endsAt,
  className,
  now = () => Date.now(),
}: BreakCountdownBadgeProps) {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (endsAt == null) return
    const handle = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(handle)
  }, [endsAt])

  if (endsAt == null) return null
  const remainingMs = Math.max(0, endsAt - now())
  const totalSeconds = Math.ceil(remainingMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const label = `${minutes}:${String(seconds).padStart(2, '0')}`

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={strings.session.badges.breakAriaLabel}
      data-testid="break-countdown-badge"
      data-tick={tick}
      style={{ zIndex: tokens.zIndex.toast }}
      className={cn(
        'pixel-box pointer-events-none fixed right-4 bottom-18 flex w-80 shrink-0 items-center gap-3.5 pl-1',
        className
      )}
    >
      <Sprite name="moon" size="md" />
      <div className="flex flex-col">
        <span className="text-sm font-semibold text-text-secondary">
          {strings.session.badges.breakTitle}
        </span>
        <span className="text-xl font-bold text-text-primary tabular-nums">
          {strings.session.badges.breakRemaining(label)}
        </span>
      </div>
    </div>
  )
}
