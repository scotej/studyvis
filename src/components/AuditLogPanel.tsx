import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import { AuditLogRow } from '@/components/AuditLogRow'
import { tokens } from '@/design/tokens'
import type { AuditEventKind } from '@/lib/audit-types'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type AuditLogEntry = {
  seq: number
  name: string
  // Pre-resolved action label, e.g. "joined" / "took a break".
  description: string
  ts: number
  // Optional context surfaced on hover (V2-P6 routes the AI reasoning here
  // for `ai_warning` / `ai_alert` rows; V2-P8 extended the hover context
  // to the V2-P7 break + topic kinds).
  hoverDetail?: string
  // V2-P8 — when supplied, the row renders a kind-specific icon (sourced
  // from `lib/audit-icons`) instead of the V1 avatar-initials placeholder.
  iconKind?: AuditEventKind
}

export type AuditLogPanelProps = {
  events: ReadonlyArray<AuditLogEntry>
  // Override "now" for deterministic timestamp rendering in stories/tests.
  // When omitted, the panel ticks its own clock once a minute.
  now?: number
  className?: string
}

const TICK_INTERVAL_MS = 60_000

// Right-rail audit log per DESIGN-SYSTEM.md §4 inventory + §8.3 wireframe +
// ARCHITECTURE.md §9 (the audit log is a live region). Fixed 320 wide
// (`tokens.sizes.auditPanelWidth`); auto-scrolls to the newest row only
// when the user is already at the bottom — preserving scroll position on
// read-back. V3-P7 hardens the SR semantics: `role="log"` around the live list
// (implies aria-live="polite") + aria-relevant="additions" so new rows
// announce without interrupting; the surrounding named `<section>` provides
// an audit region within the session.
export function AuditLogPanel({ events, now, className }: AuditLogPanelProps) {
  const headingId = useId()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  // Track whether the user is pinned to the bottom. We don't use
  // `behavior: 'smooth'` because chained smooth-scrolls fight rapid arrivals.
  const [pinnedToBottom, setPinnedToBottom] = useState(true)
  // Tick `nowState` every minute so relative timestamps re-format. Lazy init
  // keeps Date.now() out of the render body (react-hooks/purity rule).
  const [nowState, setNowState] = useState(() => Date.now())

  useEffect(() => {
    if (now !== undefined) return
    const handle = setInterval(() => setNowState(Date.now()), TICK_INTERVAL_MS)
    return () => clearInterval(handle)
  }, [now])

  // Pin-to-bottom is a layout read-then-write; run it before paint so a new
  // row doesn't flash at the old scroll position for one frame in this live
  // (role="log") region.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (pinnedToBottom) el.scrollTop = el.scrollHeight
  }, [events.length, pinnedToBottom])

  const onScroll: React.UIEventHandler<HTMLDivElement> = (e) => {
    const el = e.currentTarget
    // 16px slack tolerates fractional scrolls + the briefly-misaligned
    // moment after a mutation observer fires before the layout settles.
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 16
    setPinnedToBottom(atBottom)
  }

  const effectiveNow = now ?? nowState

  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex h-full flex-col bg-bg-side', className)}
      style={{ width: tokens.sizes.auditPanelWidth }}
      data-testid="audit-log-panel"
    >
      <header
        id={headingId}
        className="px-5 pt-4 pb-2 text-lg font-bold text-text-primary"
      >
        {strings.session.audit.panelHeading}
      </header>
      {/* The rows hold no button or link, so without a tab stop of its own
          this scroller is reachable by pointer only and the read-back the
          panel is built for is unavailable to a keyboard (WCAG 2.1.1).
          WebView2 auto-focuses childless scrollers, WKWebView does not.
          The outline is pulled inside because the panel's edges would hide
          one drawn around it. */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto focus-visible:-outline-offset-2"
      >
        {events.length === 0 ? (
          <p className="px-5 py-1 text-sm text-text-muted">
            {strings.session.audit.empty}
          </p>
        ) : (
          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-labelledby={headingId}
          >
            <ul className="m-0 list-none p-0 pb-3">
              {events.map((e) => (
                <AuditLogRow
                  key={e.seq}
                  name={e.name}
                  description={e.description}
                  ts={e.ts}
                  now={effectiveNow}
                  hoverDetail={e.hoverDetail}
                  iconKind={e.iconKind}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
