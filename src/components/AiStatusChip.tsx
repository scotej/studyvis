import {
  CirclePauseIcon,
  EyeOffIcon,
  ScanFaceIcon,
  SquareDashedIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { strings } from '@/strings'

// I83 — 'unconfigured' is distinct from 'off': AI is switched ON and cannot
// run, because no model is active (never picked, or the model list failed to
// read). Reading that as "AI off" during issue #92 pointed the user at the one
// wrong conclusion — that they had left the feature off.
export type AiStatus = 'off' | 'unconfigured' | 'active' | 'paused' | 'error'

// Icon tint carries the status color; the label always renders in a
// neutral text token so small footer text keeps AA contrast on the bar
// behind it. Color only reinforces the label and an icon of its own shape
// for each status, so the chip satisfies no-color-alone (WCAG 1.4.1).
const STATUS_ICON: Record<AiStatus, LucideIcon> = {
  off: EyeOffIcon,
  // An empty slot: the model is missing.
  unconfigured: SquareDashedIcon,
  active: ScanFaceIcon,
  paused: CirclePauseIcon,
  error: TriangleAlertIcon,
}

const STATUS_ICON_TINT: Record<AiStatus, string> = {
  off: 'text-text-secondary',
  // Warning, not alerted: nothing has failed, something is unset. Same token
  // the paused state already uses, so no new contrast pairing.
  unconfigured: 'text-status-warning',
  active: 'text-status-focused',
  paused: 'text-status-warning',
  error: 'text-status-alerted',
}

const STATUS_LABEL: Record<AiStatus, string> = {
  off: strings.session.aiStatus.off,
  unconfigured: strings.session.aiStatus.unconfigured,
  active: strings.session.aiStatus.active,
  paused: strings.session.aiStatus.paused,
  error: strings.session.aiStatus.error,
}

export type AiStatusChipProps = {
  status: AiStatus
  className?: string
}

// Persistent, presentational read-out of whether the camera is being
// analyzed (PLAN.md privacy register). The sample-loop callbacks in
// SessionView drive the status; transient toasts still announce each
// transition, so the chip stays static (role="img" + aria-label) to
// avoid double-announcing alongside those live toasts.
export function AiStatusChip({ status, className }: AiStatusChipProps) {
  const Icon = STATUS_ICON[status]
  const label = STATUS_LABEL[status]
  return (
    <span
      role="img"
      aria-label={label}
      data-testid="ai-status-chip"
      className={cn(
        'inline-flex items-center gap-1.5 text-text-secondary',
        className
      )}
    >
      <Icon
        aria-hidden="true"

        className={cn('size-4 shrink-0', STATUS_ICON_TINT[status])}
      />
      <span>{label}</span>
    </span>
  )
}
