import { useId } from 'react'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  AUDIT_ICONS,
  AUDIT_ICON_TONE,
  type AuditIconTone,
} from '@/lib/audit-icons'
import type { AuditEventKind } from '@/lib/audit-types'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type AuditLogRowProps = {
  name: string
  // Already-resolved action label (e.g. "joined", "took a break"). Mapping
  // from event kind → label is the feature layer's job; the component layer
  // is intentionally agnostic so V2's expanded kind set requires no change
  // to this primitive.
  description: string
  // Absolute timestamp in ms. Rendered as relative ("5s ago") in the row.
  ts: number
  // Current wall-clock ms used to compute the "ago" string. Required so the
  // component is pure during render — the panel ticks this and re-passes.
  now: number
  // Optional context shown on hover (and to screen readers) — V2-P6 routes
  // the AI judgement reasoning here so off-task events surface the "why"
  // without claiming a permanent slot in the row. Empty string disables.
  hoverDetail?: string
  // Optional audit-event kind. When supplied the row swaps its avatar
  // for a kind-specific icon (V2-P8) — V2-P6 covered ai_warning/ai_alert
  // tooltips but not distinct icons. Omitting it falls back to the avatar.
  iconKind?: AuditEventKind
  className?: string
}

// Single audit-log row — an icon tile, "<name> <description>" and a relative
// time under it (DESIGN-SYSTEM.md §8.3). Rows have no lines between them; the
// tiles hold the list together. V2-P8 added the per-kind icon mode.
export function AuditLogRow({
  name,
  description,
  ts,
  now,
  hoverDetail,
  iconKind,
  className,
}: AuditLogRowProps) {
  const initials = makeInitials(name)
  const hover = hoverDetail?.trim() || undefined
  const Icon = iconKind ? AUDIT_ICONS[iconKind] : null
  const tone: AuditIconTone = iconKind ? AUDIT_ICON_TONE[iconKind] : 'default'
  const descId = useId()
  return (
    <li
      className={cn('flex items-start gap-3 px-5 py-1.5 text-sm', className)}
      data-testid="audit-log-row"
      title={hover}
      aria-describedby={hover ? descId : undefined}
    >
      {Icon ? (
        <span
          aria-hidden="true"
          className={cn(
            'pixel-notch mt-0.5 inline-flex size-8 shrink-0 items-center justify-center',
            toneClassName(tone)
          )}
        >
          <Icon className="size-4" />
        </span>
      ) : (
        <Avatar aria-hidden="true" className="mt-0.5">
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      )}
      <div className="flex min-w-0 flex-1 flex-col leading-snug">
        <span className="line-clamp-2 break-words text-text-secondary">
          <span className="font-semibold text-text-primary">{name}</span>{' '}
          {description}
        </span>
        <time
          dateTime={new Date(ts).toISOString()}
          className="text-xs text-text-muted"
        >
          {formatAgo(ts, now)}
        </time>
      </div>
      {hover ? (
        <span id={descId} className="sr-only">
          {hover}
        </span>
      ) : null}
    </li>
  )
}

// The icon carries the tone. Only an off-task event also changes its tile, so
// it is the one that stands out in a long log.
function toneClassName(tone: AuditIconTone): string {
  switch (tone) {
    case 'warning':
      return 'bg-bg-surface text-status-warning'
    case 'alerted':
      return 'bg-bg-danger text-status-alerted'
    case 'focused':
      return 'bg-bg-surface text-status-focused'
    case 'accent':
      return 'bg-bg-surface text-accent-default'
    default:
      return 'bg-bg-surface text-text-secondary'
  }
}

function makeInitials(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  const parts = trimmed.split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function formatAgo(ts: number, now: number): string {
  const time = strings.common.time
  const seconds = Math.max(0, Math.floor((now - ts) / 1000))
  if (seconds < 5) return time.justNow
  if (seconds < 60) return time.secondsAgo(seconds)
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return time.minutesAgo(minutes)
  const hours = Math.floor(minutes / 60)
  return time.hoursAgo(hours)
}
