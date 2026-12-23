import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { tokens } from '@/design/tokens'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type SelfWarningBadgeProps = {
  // Reasoning text from the score machine's warning event. Empty string
  // suppresses the badge so an upstream "no warning active" state has no
  // edge-case branch.
  reasoning: string
  // Clears the warning now instead of waiting out the store's 30 s TTL.
  // Required, not optional: a caller that forgets it re-arms issue #235.
  onDismiss: () => void
  className?: string
}

// V2-P6 — the silent, off-task-user-only warning surface, in the large frame.
// It sits at the bottom right, clear of a one-line footer. A layout with a
// better place for it passes `relative inset-auto` and lays it out there, as
// SessionView does between the session log and the chat. `aria-live=polite` so
// screen readers announce it without snatching focus mid-task. Auto-dismissal
// is owned by `useAlertsUiStore` (30 s TTL, or the next on_task sample).
//
// Issue #235 — the card was `pointer-events-none` so it could never be waved
// off early, and a hover-revealed dismiss needs the pointer over the card, so
// it takes pointer events and the X clears it. The reveal classes match
// SessionOverlayWindow's dismiss so the two warning surfaces behave
// identically, including keeping the invisible button out of the hit-testing
// path until it is actually shown.
export function SelfWarningBadge({
  reasoning,
  onDismiss,
  className,
}: SelfWarningBadgeProps) {
  if (!reasoning) return null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={strings.session.badges.selfWarningAriaLabel}
      data-testid="self-warning-badge"
      style={{ zIndex: tokens.zIndex.toast }}
      className={cn(
        'group pixel-box fixed right-4 bottom-18 w-80 shrink-0',
        className
      )}
    >
      <div className="flex items-center gap-3.5 pr-7 pl-1">
        <Sprite name="warning" size="md" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold text-text-primary">
            {strings.session.badges.selfWarningTitle}
          </span>
          <span className="text-sm break-words text-text-secondary">
            {reasoning}
          </span>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={onDismiss}
        aria-label={strings.session.badges.selfWarningDismissAriaLabel}
        className="pointer-events-none absolute -top-1 -right-1 text-text-secondary opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
      >
        <span aria-hidden="true" className="pixel-cross" />
      </Button>
    </div>
  )
}
