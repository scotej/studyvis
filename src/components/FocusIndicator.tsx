import {
  AlertCircle,
  CircleDashed,
  Coffee,
  RefreshCw,
  TriangleAlert,
  Unplug,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type V1FocusState = 'online' | 'on_break' | 'offline'
export type V2FocusState = 'focused' | 'warning' | 'alerted' | 'offline'
// F4 — WebRTC transport states for peer tiles. Distinct from the focus
// states above; surfaced when a peer is mid-handshake or its connection
// failed so a frozen offline tile is no longer ambiguous.
export type ConnectionFocusState = 'connecting' | 'failed' | 'reconnecting'
export type FocusState = V1FocusState | V2FocusState | ConnectionFocusState

// Each state gets a grayscale-distinct mark so the status reads without
// relying on color (WCAG 1.4.1). The three everyday states are pixel dots:
// `online` is solid, `offline` is hollow and `focused` is a ring with a dot in
// it, like the app mark. The rest are icons, tellable apart by silhouette
// alone: `warning` (circle), `alerted` (triangle), `on_break` (cup). F4 adds
// `connecting` (dashed ring) and `failed` (unplug); #264 adds `reconnecting`
// (circling arrows) for a peer whose transport dropped while the session holds
// their place.
type DotState = 'online' | 'focused' | 'offline'
const STATE_ICONS: Record<Exclude<FocusState, DotState>, LucideIcon> = {
  on_break: Coffee,
  warning: AlertCircle,
  alerted: TriangleAlert,
  connecting: CircleDashed,
  failed: Unplug,
  reconnecting: RefreshCw,
}

// F4 reuses existing status tokens rather than minting new ones: `connecting`
// shares the amber `status-warning` (in-progress) and `failed` shares the red
// `status-alerted` (problem) — both pairings already clear WCAG AA in
// check-contrast.ts.
const STATE_COLORS: Record<Exclude<FocusState, DotState>, string> = {
  on_break: 'text-status-warning',
  warning: 'text-status-warning',
  alerted: 'text-status-alerted',
  connecting: 'text-status-warning',
  failed: 'text-status-alerted',
  reconnecting: 'text-status-warning',
}

const STATE_LABELS: Record<FocusState, string> = {
  online: strings.session.focusStates.online,
  on_break: strings.session.focusStates.onBreak,
  focused: strings.session.focusStates.focused,
  warning: strings.session.focusStates.warning,
  alerted: strings.session.focusStates.alerted,
  offline: strings.session.focusStates.offline,
  connecting: strings.session.focusStates.connecting,
  failed: strings.session.focusStates.failed,
  reconnecting: strings.session.focusStates.reconnecting,
}

export type FocusIndicatorProps = {
  state: FocusState
  size?: 'sm' | 'md'
  className?: string
}

// Every mark takes the same box, so names line up from tile to tile.
export function FocusIndicator({
  state,
  size = 'sm',
  className,
}: FocusIndicatorProps) {
  return (
    <span
      role="img"
      aria-label={STATE_LABELS[state]}
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        size === 'sm' ? 'size-3.5' : 'size-4',
        className
      )}
    >
      <Mark state={state} />
    </span>
  )
}

function Mark({ state }: { state: FocusState }) {
  switch (state) {
    case 'online':
      return (
        <span
          aria-hidden="true"
          className="pixel-notch size-2.5 bg-status-online"
        />
      )
    case 'offline':
      return (
        <span
          aria-hidden="true"
          className="pixel-notch size-3 edge-status-offline"
        />
      )
    case 'focused':
      return (
        <span
          aria-hidden="true"
          className="pixel-notch flex size-full items-center justify-center edge-status-focused"
        >
          <span className="size-1.5 bg-status-focused" />
        </span>
      )
    default: {
      const Icon = STATE_ICONS[state]
      return (
        <Icon
          aria-hidden="true"
          className={cn('size-full', STATE_COLORS[state])}
        />
      )
    }
  }
}
