// Presentational half of Settings → Sessions. Keeping the SQLite container
// separate lets Storybook cover the populated history, including its explicit
// per-session report action, without needing a desktop runtime.

import { useCallback, useEffect, useRef } from 'react'

import { CursorIdle } from '@/components/CursorScope'
import { onRowClick } from '@/components/cursor'
import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
} from '@/components/RecordTable'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { SessionRecord } from '@/lib/db/sessions'
import { strings } from '@/strings'

import { sessionFacts } from './sessionFacts'

export type SessionHistoryStatus = 'loading' | 'ready' | 'error'

export type SessionsCategoryViewProps = {
  sessions: readonly SessionRecord[]
  status: SessionHistoryStatus
  error?: string | null
  onRetry: () => void
  onOpenSession: (id: string) => void
  onDelete: (session: SessionRecord, opener: HTMLButtonElement) => void
  // Settings retains this ID while a historical report is open. When its
  // Back action remounts this list, focus returns to the originating action.
  focusSessionId?: string | null
  onFocusRestored?: () => void
  // The stateful container owns dialog-close focus restoration, so it needs
  // the same heading fallback the historical-report route uses.
  onHeadingRef?: (heading: HTMLHeadingElement | null) => void
  now?: number
}

export function SessionsCategoryView({
  sessions,
  status,
  error,
  onRetry,
  onOpenSession,
  onDelete,
  focusSessionId,
  onFocusRestored,
  onHeadingRef,
  now,
}: SessionsCategoryViewProps) {
  const copy = strings.settings.sessions
  const reportButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const headingRef = useRef<HTMLHeadingElement>(null)
  const setHeadingRef = useCallback(
    (heading: HTMLHeadingElement | null) => {
      headingRef.current = heading
      onHeadingRef?.(heading)
    },
    [onHeadingRef]
  )

  useEffect(() => {
    if (!focusSessionId) return

    const sourceButton = reportButtonRefs.current.get(focusSessionId)
    if (status === 'ready' && sourceButton) {
      sourceButton.focus()
      onFocusRestored?.()
      return
    }

    // The session query may still be loading after Report unmounts. Give the
    // new screen an immediate, announced focus target; if the source row
    // arrives, the next render restores the more specific action. A missing
    // or deleted row keeps this safe heading fallback.
    headingRef.current?.focus()
    if (status !== 'loading') onFocusRestored?.()
  }, [focusSessionId, onFocusRestored, sessions, status])

  return (
    // The page title already says "Sessions", so the heading that takes the
    // focus back can't be seen; the outline goes around its list instead.
    <div className="relative outline-offset-2 outline-accent-cursor has-[h3:focus-visible]:outline-2">
      <SettingsSection
        heading={copy.heading}
        headingRef={setHeadingRef}
        hideHeading
      >
        {status === 'error' ? (
          <SettingsRow
            label={copy.loadErrorLabel}
            help={copy.loadErrorRowHelp}
            note={
              <span className="text-status-alerted">
                {error ?? copy.loadErrorHelp}
              </span>
            }
            control={
              <Button variant="outline" size="sm" onClick={onRetry}>
                {strings.common.actions.retry}
              </Button>
            }
          />
        ) : null}
        {status === 'ready' && sessions.length === 0 ? (
          <>
            <CursorIdle text={copy.emptyHelp} />
            <SettingsRow label={copy.emptyLabel} help={copy.emptyHelp} />
          </>
        ) : null}
        {status === 'loading' ? <SessionListSkeleton /> : null}
        {status === 'ready' && sessions.length > 0 ? (
          <RecordTable aria-label={copy.heading} columns={COLUMNS}>
            <RecordGroup>
              {sessions.map((session, index) => {
                const facts = sessionFacts(session, now)
                const ordinal = index + 1
                return (
                  <RecordRow
                    key={session.id}
                    onClick={onRowClick}
                    help={
                      session.started_at === null
                        ? copy.rowHelp
                        : `${copy.rowHelp} ${copy.rowStarted(facts.startedAt)}`
                    }
                    name={
                      <span className="flex min-h-8.5 flex-col justify-center whitespace-nowrap">
                        {facts.when}
                        {facts.date ? (
                          <span className="text-xs font-normal text-text-muted">
                            {facts.date}
                          </span>
                        ) : null}
                      </span>
                    }
                  >
                    {/* The one column that gives way, so a long topic wraps
                        rather than pushing the buttons off the page. */}
                    <RecordCell className="w-full max-w-0 align-middle">
                      <span className="line-clamp-2" title={facts.title}>
                        {facts.title}
                      </span>
                      {facts.detail ? (
                        <span className="block text-xs text-text-muted">
                          {facts.detail}
                        </span>
                      ) : null}
                    </RecordCell>
                    <RecordCell
                      numeric
                      className="align-middle whitespace-nowrap"
                    >
                      {facts.length}
                    </RecordCell>
                    <RecordCell
                      numeric
                      className="align-middle whitespace-nowrap"
                    >
                      {facts.score}
                    </RecordCell>
                    <RecordCell className="align-middle">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenSession(session.id)}
                          aria-label={copy.review.ariaLabel(
                            ordinal,
                            facts.startedAt
                          )}
                          ref={(button) => {
                            if (button) {
                              reportButtonRefs.current.set(session.id, button)
                            } else {
                              reportButtonRefs.current.delete(session.id)
                            }
                          }}
                        >
                          {copy.review.cta}
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={(event) =>
                            onDelete(session, event.currentTarget)
                          }
                          aria-label={copy.delete.ariaLabel(
                            ordinal,
                            facts.startedAt
                          )}
                        >
                          {copy.delete.cta}
                        </Button>
                      </div>
                    </RecordCell>
                  </RecordRow>
                )
              })}
            </RecordGroup>
          </RecordTable>
        ) : null}
      </SettingsSection>
    </div>
  )
}

const COLUMNS = [
  { label: strings.settings.sessions.columns.when },
  { label: strings.settings.sessions.columns.topic },
  { label: strings.settings.sessions.columns.length, numeric: true },
  { label: strings.settings.sessions.columns.score, numeric: true },
  { label: strings.settings.sessions.columns.actions, numeric: true },
]

// Shaped like the table: a bar for the headings, then rows as tall as the real
// ones, so resolving from loading to ready swaps content without a jump.
function SessionListSkeleton() {
  return (
    <div role="status" aria-label={strings.settings.sessions.loadingAriaLabel}>
      <div className="h-8 bg-bg-head" />
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className="flex h-15 items-center justify-between gap-6 px-3"
        >
          <Skeleton className="h-4 w-1/3 bg-bg-head" />
          <Skeleton className="h-8 w-46 shrink-0 bg-bg-head" />
        </div>
      ))}
    </div>
  )
}
