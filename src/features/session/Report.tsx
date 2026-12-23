// V2-P8 — Post-session report.
//
// Splits into two layers:
//   - `Report`     — data-fetching shell. Queries SQLite for the sessions
//                    row + the audit_events table, resolves participant
//                    display names via friendsStore, hands the result to
//                    `ReportView`.
//   - `ReportView` — pure presentational component. Takes already-resolved
//                    data so Storybook can render it without a Tauri
//                    runtime (advisor-flagged separation).
//
// Trigger: Home.tsx routes here when `useSessionStore.status === 'ended'`.
// Settings → Sessions also opens it for a previously-completed session.
//
// All data is read from SQLite — never from in-memory stores — so the
// fresh-session-end render and the re-opened-from-Settings render are
// byte-identical.

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import {
  BracesIcon,
  CheckCircle2Icon,
  CopyIcon,
  DownloadIcon,
  GripHorizontalIcon,
  RotateCcwIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { CursorScope } from '@/components/CursorScope'
import { moveCursor } from '@/components/cursor'
import { DialogueBox } from '@/components/DialogueBox'
import { Figure } from '@/components/Figure'
import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
  type RecordColumn,
} from '@/components/RecordTable'
import { HealthBar, ScoreGauge } from '@/components/ScoreGauge'
import { SettingsRow } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { tokens } from '@/design/tokens'
import { isAuditEventKind } from '@/lib/audit-types'
import type { AuditEventRecord } from '@/lib/db/audit'
import type { SessionTimelineRecord } from '@/lib/db/sessionTimeline'
import {
  fileDateStamp,
  saveTextFile,
  slugify,
  type SaveTextFileResult,
} from '@/lib/fileExport'
import { saveDiagnosticsArchive } from '@/lib/diagnostics'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'
import {
  AUDIT_ICONS,
  AUDIT_ICON_TONE,
  type AuditIconTone,
} from '@/lib/audit-icons'
import { SEVERITY_DEDUCTIONS } from '@/features/ai/scoreMachine'
import type { Severity } from '@/features/ai/parseJudgment'
import { formatBreakDuration } from './break'
import { loadReportData } from './reportLoader'
import {
  aiCoverage,
  deriveBreaksSummary,
  deriveTopDistractions,
  deriveTopicTimeline,
  reportTimelineOrigin,
  formatOffset,
  groupTimelineByWho,
  sampleQualitySummary,
  parseAuditDetail,
} from './reportData'
import {
  describeRow,
  distractionsEmptyMessage,
  formatTopicHeading,
  formatWrittenRange,
  labelFor,
  noScoreBody,
  serializeReportToText,
  writtenSourceNote,
  writtenTimelineEntries,
  writtenCoverageNote,
  writtenAccountEmptyMessage,
  type ResolvedReportData,
} from './reportSerialize'
import {
  useWrittenTimeline,
  type WrittenTimelineStatus,
} from './useWrittenTimeline'

export type { ResolvedReportData } from './reportSerialize'

export type ReportProps = {
  sessionId: string
  // Optional route-global content rendered inside the report's main landmark,
  // after its h1. Home uses this for pending invites so a preceding sibling
  // cannot make this h-full surface exceed its bounded app slot.
  topContent?: ReactNode
  // Optional handler invoked when the user closes the report. The fresh-
  // session-end mount passes `useSessionStore.getState().reset` here so
  // closing the report drops the UI back to the friends list; the Settings
  // → Sessions re-open passes a back-to-list handler instead.
  onClose: () => void
  // The caller owns the destination after closing. A historical report uses
  // "Back to sessions" rather than the fresh-session route's generic Close.
  closeLabel?: string
  // Historical reports replace Settings' focused opener. Focus the return
  // action on entry so keyboard and screen-reader users land in the new view.
  autoFocusClose?: boolean
  // #47 B3 / #190 — present briefly after the local user deliberately leaves.
  // Rejoining re-enters the same room; the second leave cycle merges into the
  // topic-keyed row
  // (mergeSessionStints in lifecycle.ts), so the report after a rejoin shows
  // accumulated whole-session totals.
  onRejoin?: () => void
  // Absolute deadline captured before teardown begins. The report may spend
  // part of the window loading, so it must not start a fresh 20-second timer.
  rejoinDeadline?: number
  // Issue #161 — only the just-ended Home route opts into this action. A
  // report reopened from Settings must not label today's logs as belonging to
  // an older session.
  showDiagnosticsExport?: boolean
  // Storybook hook so a story can drive the entire data path with mock
  // data and skip the Tauri calls. Production omits it; the shell falls
  // through to the live invocations.
  __loader?: ReportDataLoader
}

export type ReportDataLoader = (
  sessionId: string
) => Promise<ResolvedReportData>

type Status =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: ResolvedReportData }

function isRejoinAvailable(
  onRejoin: (() => void) | undefined,
  deadline: number | undefined,
  now = Date.now()
): boolean {
  return onRejoin !== undefined && (deadline === undefined || now < deadline)
}

function RejoinAction({
  onRejoin,
  deadline,
  buttonRef,
}: {
  onRejoin?: () => void
  deadline?: number
  buttonRef?: Ref<HTMLButtonElement>
}) {
  const [expiredDeadline, setExpiredDeadline] = useState<number | null>(null)
  const available =
    isRejoinAvailable(onRejoin, deadline) && expiredDeadline !== deadline
  useEffect(() => {
    if (!isRejoinAvailable(onRejoin, deadline) || deadline === undefined) return
    const handle = setTimeout(
      () => setExpiredDeadline(deadline),
      Math.max(0, deadline - Date.now())
    )
    return () => clearTimeout(handle)
  }, [onRejoin, deadline])

  if (!onRejoin) return null
  return (
    <Button
      ref={buttonRef}
      variant="default"
      disabled={!available}
      onClick={() => {
        if (available && isRejoinAvailable(onRejoin, deadline)) onRejoin()
      }}
    >
      <RotateCcwIcon /> {strings.report.rejoinCta}
    </Button>
  )
}

export function Report({
  sessionId,
  topContent,
  onClose,
  closeLabel = strings.common.actions.close,
  autoFocusClose = false,
  onRejoin,
  rejoinDeadline,
  showDiagnosticsExport = false,
  __loader,
}: ReportProps) {
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [focusCloseOnMount, setFocusCloseOnMount] = useState(autoFocusClose)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const autoFocusCloseEnabledRef = useRef(autoFocusClose)
  const rejoinButtonRef = useRef<HTMLButtonElement>(null)
  const restoreRejoinFocusRef = useRef(false)
  const setRejoinButtonRef = useCallback((button: HTMLButtonElement | null) => {
    if (button === null) {
      // #400 — the ready report replaces the loading tree. Observe focus at
      // removal, so an async read cannot override newer keyboard intent.
      restoreRejoinFocusRef.current =
        rejoinButtonRef.current !== null &&
        document.activeElement === rejoinButtonRef.current
    } else {
      if (
        restoreRejoinFocusRef.current &&
        document.activeElement === document.body
      ) {
        button.focus()
      }
      restoreRejoinFocusRef.current = false
    }
    rejoinButtonRef.current = button
  }, [])

  useEffect(() => {
    autoFocusCloseEnabledRef.current = autoFocusClose
  }, [autoFocusClose])

  useEffect(() => {
    let cancelled = false
    const loader = __loader ?? loadReportData
    const preserveCloseFocus = () => {
      // Loading, error, and ready use separate report trees. Carry focus to
      // the replacement Back/Close button only while that button still owns
      // focus; an async load must not override newer keyboard intent.
      setFocusCloseOnMount(
        autoFocusCloseEnabledRef.current &&
          document.activeElement === closeButtonRef.current
      )
    }
    preserveCloseFocus()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- flips back to loading when sessionId changes (Settings → Sessions opens a different report without unmounting); the .then callback is the productive setState.
    setStatus({ kind: 'loading' })
    loader(sessionId)
      .then((data) => {
        if (cancelled) return
        preserveCloseFocus()
        setStatus({ kind: 'ready', data })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const message =
          err instanceof Error ? err.message : strings.report.loadErrorFallback
        setStatus({ kind: 'error', message })
      })
    return () => {
      cancelled = true
    }
  }, [sessionId, __loader, reloadKey])

  // #236 — a fresh write-up replaces the loaded row in place, so the rendered
  // section and the "Copy report" export always describe the same timeline.
  const handleWritten = useCallback((record: SessionTimelineRecord) => {
    setStatus((current) =>
      current.kind === 'ready'
        ? { kind: 'ready', data: { ...current.data, timeline: record } }
        : current
    )
  }, [])
  const { status: writtenStatus, rewrite } = useWrittenTimeline({
    sessionId,
    ready: status.kind === 'ready',
    timeline: status.kind === 'ready' ? (status.data.timeline ?? null) : null,
    declaredTopic:
      status.kind === 'ready' ? status.data.session.declared_topic : null,
    startedAt: status.kind === 'ready' ? status.data.session.started_at : null,
    endedAt: status.kind === 'ready' ? status.data.session.ended_at : null,
    onWritten: handleWritten,
  })

  if (status.kind === 'loading' || status.kind === 'error') {
    // §10 — loading + error sit inside the same frame as the loaded view so
    // the user never sees a full-screen sink. Loading shows a Skeleton; the
    // error says so where the content would be, with a Retry button.
    return (
      <ReportFrame
        title={strings.report.eyebrow}
        topContent={topContent}
        onClose={onClose}
        closeLabel={closeLabel}
        autoFocusClose={focusCloseOnMount}
        closeButtonRef={closeButtonRef}
        onRejoin={onRejoin}
        rejoinDeadline={rejoinDeadline}
        rejoinButtonRef={setRejoinButtonRef}
      >
        {status.kind === 'loading' ? (
          <div
            aria-busy="true"
            role="status"
            aria-label={strings.report.loading}
            className="flex flex-col gap-8"
          >
            <span className="sr-only">{strings.report.loading}</span>
            <div className="flex flex-wrap items-end gap-x-8 gap-y-6">
              <Skeleton className="h-19 w-72" />
              <Skeleton className="h-12 w-20" />
              <Skeleton className="h-12 w-20" />
            </div>
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <div
            role="alert"
            className="flex min-h-12.5 items-center justify-between gap-5"
          >
            <span className="text-base text-status-alerted">
              {status.message}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              {strings.common.actions.retry}
            </Button>
          </div>
        )}
      </ReportFrame>
    )
  }

  return (
    <ReportView
      data={status.data}
      writtenStatus={writtenStatus}
      onRewriteTimeline={rewrite}
      onClose={onClose}
      closeLabel={closeLabel}
      autoFocusClose={focusCloseOnMount}
      closeButtonRef={closeButtonRef}
      rejoinButtonRef={setRejoinButtonRef}
      onRejoin={onRejoin}
      rejoinDeadline={rejoinDeadline}
      showDiagnosticsExport={showDiagnosticsExport}
      topContent={topContent}
    />
  )
}

// The page margin, which the cursor hangs in, and the scrollbar's space, kept on
// the title row too so that both share their edges.
const GUTTER = 'px-4 sm:px-8'
const SCROLLBAR = '[scrollbar-gutter:stable_both-edges]'

// The page every state of the report shares (DESIGN-SYSTEM.md §12): a title row
// that stays put and content that scrolls under it, on one left and right edge.
// No sidebar, because there is one thing to read and one way on. Report renders
// it directly while loading and through ReportView once ready, so the two stay
// separate trees and the focus hand-over above keeps working.
function ReportFrame({
  title,
  caption,
  topContent,
  onClose,
  closeLabel,
  autoFocusClose,
  closeButtonRef,
  onRejoin,
  rejoinDeadline,
  rejoinButtonRef,
  children,
}: {
  title: string
  caption?: string
  topContent?: ReactNode
  onClose: () => void
  closeLabel: string
  autoFocusClose: boolean
  closeButtonRef?: Ref<HTMLButtonElement>
  onRejoin?: () => void
  rejoinDeadline?: number
  rejoinButtonRef?: Ref<HTMLButtonElement>
  children: ReactNode
}) {
  return (
    <main
      className="flex h-full flex-col bg-bg-base text-text-secondary"
      aria-label={strings.report.ariaLabel}
    >
      <div className={cn('shrink-0 overflow-hidden', GUTTER, SCROLLBAR)}>
        <header
          className="mx-auto flex min-h-22 w-full flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4"
          style={{ maxWidth: tokens.sizes.pageMaxWidth }}
        >
          <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
            <h1
              title={title}
              className="line-clamp-2 text-2xl font-bold tracking-tight break-words text-text-primary"
            >
              {title}
            </h1>
            {caption ? (
              <p className="text-xs text-text-muted">{caption}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <RejoinAction
              onRejoin={onRejoin}
              deadline={rejoinDeadline}
              buttonRef={rejoinButtonRef}
            />
            <Button
              ref={closeButtonRef}
              // A lone button beside the title, or the quieter of two.
              variant={onRejoin ? 'outline' : 'jagged'}
              onClick={onClose}
              autoFocus={autoFocusClose}
            >
              {closeLabel}
            </Button>
          </div>
        </header>
      </div>
      <CursorScope>
        <div
          onKeyDown={(event) => {
            if (moveCursor(event)) event.preventDefault()
          }}
          className={cn('min-h-0 flex-1 overflow-y-auto', SCROLLBAR)}
        >
          {/* Full width, like PageShell's banner: it brings its own margins. */}
          {topContent}
          <div className={cn('not-first:pt-4', GUTTER)}>
            <div
              className="mx-auto flex w-full flex-col gap-8 pt-2 pb-8"
              style={{ maxWidth: tokens.sizes.pageMaxWidth }}
            >
              {children}
            </div>
          </div>
        </div>
      </CursorScope>
    </main>
  )
}

// Pure presentational layer — no side effects, no data fetching. Receives
// the resolved session + audit events + name map and renders the full
// report. Storybook renders this directly with hand-built fixtures.
export type ReportViewProps = {
  data: ResolvedReportData
  onClose: () => void
  closeLabel?: string
  autoFocusClose?: boolean
  // Report's async shell uses this to preserve focus across its loading and
  // ready trees without overriding a user's newer focus target.
  closeButtonRef?: Ref<HTMLButtonElement>
  rejoinButtonRef?: Ref<HTMLButtonElement>
  topContent?: ReactNode
  // #47 B3 — see ReportProps.onRejoin.
  onRejoin?: () => void
  rejoinDeadline?: number
  // See ReportProps.showDiagnosticsExport.
  showDiagnosticsExport?: boolean
  // Disables the on-mount ScoreGauge reveal so Storybook snapshots stay
  // deterministic. Production callers pass true (or omit).
  animateScore?: boolean
  // #236 — transient state of the written-timeline pass. Defaults to idle so a
  // fixture that only supplies `data` renders the stored write-up (or the
  // nothing-recorded copy) without knowing this exists.
  writtenStatus?: WrittenTimelineStatus
  // Omitted where a rewrite cannot be offered (Storybook fixtures).
  onRewriteTimeline?: () => void
}

export function ReportView({
  data,
  onClose,
  closeLabel = strings.common.actions.close,
  autoFocusClose = false,
  closeButtonRef,
  rejoinButtonRef,
  topContent,
  onRejoin,
  rejoinDeadline,
  showDiagnosticsExport = false,
  animateScore = true,
  writtenStatus = { kind: 'idle' },
  onRewriteTimeline,
}: ReportViewProps) {
  const { session, auditEvents, nameByEdPubkey, myEdPubkeyHex } = data
  const timelineHeadingId = useId()
  const groupedTimeline = useMemo(
    () => groupTimelineByWho(auditEvents),
    [auditEvents]
  )
  const topDistractions = useMemo(
    () => deriveTopDistractions(auditEvents, myEdPubkeyHex),
    [auditEvents, myEdPubkeyHex]
  )
  const topicTimeline = useMemo(
    () =>
      deriveTopicTimeline(
        session.declared_topic,
        auditEvents,
        myEdPubkeyHex,
        session.started_at
      ),
    [session.declared_topic, session.started_at, auditEvents, myEdPubkeyHex]
  )
  const breaksSummary = useMemo(
    () => deriveBreaksSummary(auditEvents),
    [auditEvents]
  )
  // #47 D5 — non-null only when a material share of AI checks were skipped.
  const sampleQuality = sampleQualitySummary(session)
  // I83 — whether the AI measured anything, and if not, whether we know why.
  // Drives the score card's body copy and the distractions empty state, which
  // must agree: one claiming "no score recorded" beside the other saying "Nice
  // work" is the contradiction issue #92 screenshotted.
  const coverage = aiCoverage(session)

  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    }
  }, [])
  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(
        serializeReportToText(data, writtenStatus)
      )
      setCopied(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(strings.common.errors.copyToClipboard)
    }
  }

  const [exporting, setExporting] = useState(false)
  const exportCopy = strings.report.export

  // The default filename stem ties the file to its session: the topic (or a
  // generic fallback) plus the start date, so a folder of exports stays
  // self-describing.
  const fileStem = `studyvis-${slugify(session.declared_topic ?? 'session')}-${
    session.started_at != null ? fileDateStamp(session.started_at) : 'session'
  }`

  const [exportingDiagnostics, setExportingDiagnostics] = useState(false)
  const diagnosticsExportingRef = useRef(false)
  const handleDownloadDiagnostics = async () => {
    if (diagnosticsExportingRef.current) return
    diagnosticsExportingRef.current = true
    setExportingDiagnostics(true)
    try {
      const result = await saveDiagnosticsArchive({
        trigger: 'report-archive',
        defaultPath: `${fileStem}-diagnostics.zip`,
        sessionPrefix: session.id.slice(0, 8),
      })
      if (result.kind === 'saved') {
        toast.success(strings.diagnostics.savedToast)
      }
    } catch {
      toast.error(strings.diagnostics.errorToast)
    } finally {
      diagnosticsExportingRef.current = false
      setExportingDiagnostics(false)
    }
  }

  const runExport = async (
    build: () => string,
    options: {
      defaultPath: string
      filterName: string
      extension: string
    },
    savedToast: string
  ) => {
    setExporting(true)
    try {
      const result: SaveTextFileResult = await saveTextFile(build(), {
        defaultPath: options.defaultPath,
        filters: [
          { name: options.filterName, extensions: [options.extension] },
        ],
      })
      if (result.kind === 'saved') toast.success(savedToast)
    } catch {
      toast.error(exportCopy.errorToast)
    } finally {
      setExporting(false)
    }
  }

  const handleSaveReport = () =>
    runExport(
      () => serializeReportToText(data, writtenStatus),
      {
        defaultPath: `${fileStem}.md`,
        filterName: exportCopy.reportFilterName,
        extension: 'md',
      },
      exportCopy.savedToast
    )

  const handleSaveAuditLog = () =>
    runExport(
      () => JSON.stringify(auditEvents, null, 2),
      {
        defaultPath: `${fileStem}-audit.json`,
        filterName: exportCopy.auditFilterName,
        extension: 'json',
      },
      exportCopy.auditSavedToast
    )

  const startedAt = session.started_at
  const endedAt = session.ended_at
  // R1 — a null score means AI focus detection was off (or no confident
  // sample ran). Render the no-score state, never a fabricated 100/100 gauge.
  const score = session.score
  const focusedPctRaw = session.focused_pct
  const focusedPctLabel =
    focusedPctRaw == null ? '—' : `${Math.round(focusedPctRaw * 100)}%`
  // Compute the timeline anchor once so every row formats its offset
  // against the same reference. Falling back to row.ts per-row (the
  // V2-P8 first-cut behavior) made every row read 00:00 when
  // session.started_at was null — Copilot review on PR #27 caught this.
  // Use sessions.started_at when present; otherwise pick the earliest
  // audit-event ts; default to 0 so formatOffset clamps cleanly.
  const timelineAnchor = reportTimelineOrigin(startedAt, auditEvents)

  const pointsLost = topDistractions.some((entry) => entry.totalDeduction > 0)

  return (
    <ReportFrame
      title={formatTopicHeading(session.declared_topic)}
      caption={[
        formatHeaderRange(startedAt, endedAt),
        formatPeople(session.peer_pubkeys, nameByEdPubkey, myEdPubkeyHex),
      ]
        .filter(Boolean)
        .join(' · ')}
      topContent={topContent}
      onClose={onClose}
      closeLabel={closeLabel}
      autoFocusClose={autoFocusClose}
      closeButtonRef={closeButtonRef}
      onRejoin={onRejoin}
      rejoinDeadline={rejoinDeadline}
      rejoinButtonRef={rejoinButtonRef}
    >
      <div className="flex flex-col gap-4">
        <div className={TWO_COLUMNS}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-6">
              {score == null ? (
                <NoScore />
              ) : (
                <ScoreGauge
                  score={score}
                  size={HERO_SIZE}
                  animate={animateScore}
                />
              )}
              <Figure
                value={
                  session.total_minutes == null
                    ? figures.unknown
                    : String(session.total_minutes)
                }
                unit={session.total_minutes == null ? undefined : figures.min}
                label={figures.studied}
              />
              <Figure value={focusedPctLabel} label={figures.focused} />
            </div>
            <div className="flex flex-col gap-1 text-xs text-text-muted">
              {/* I83 — the body names the cause when the row recorded one;
                  `noScoreBody` lives in reportSerialize.ts so the text export
                  can never disagree with it. */}
              {score == null ? (
                <p className="text-sm text-text-secondary">
                  {noScoreBody(coverage)}
                </p>
              ) : null}
              {sampleQuality ? (
                <p>
                  {strings.report.dataQuality(
                    sampleQuality.skipped,
                    sampleQuality.totalChecks
                  )}
                </p>
              ) : null}
              {myEdPubkeyHex === null ? (
                <p>{strings.report.identityUnavailable}</p>
              ) : null}
              <p>{strings.report.privacy}</p>
            </div>
          </div>
          <section>
            <h2 className="sr-only">{sections.topic.heading}</h2>
            {topicTimeline.length === 0 ? (
              <Empty message={sections.topic.empty} />
            ) : (
              <RecordTable
                aria-label={sections.topic.heading}
                columns={[
                  { label: sections.topic.columns.topic },
                  { label: sections.topic.columns.when, numeric: true },
                ]}
              >
                <RecordGroup>
                  {topicTimeline.map((entry, i) => (
                    <RecordRow
                      key={`${entry.ts}-${entry.topic}-${i}`}
                      name={entry.topic}
                    >
                      <RecordCell numeric>{entry.label}</RecordCell>
                    </RecordRow>
                  ))}
                </RecordGroup>
              </RecordTable>
            )}
          </section>
        </div>
        <SettingsRow
          label={strings.report.keepCopy}
          // On a narrow companion window the buttons wrap under the name.
          className="flex-wrap [&>[data-slot=settings-row-control]]:shrink"
          control={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleCopyReport()}
                aria-label={strings.report.copyAriaLabel}
              >
                {copied ? <CheckCircle2Icon /> : <CopyIcon />}{' '}
                {copied
                  ? strings.common.actions.copied
                  : strings.report.copyCta}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSaveReport()}
                disabled={exporting}
                aria-label={exportCopy.saveAriaLabel}
              >
                <DownloadIcon /> {exportCopy.saveCta}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSaveAuditLog()}
                disabled={exporting}
                aria-label={exportCopy.auditAriaLabel}
              >
                <BracesIcon /> {exportCopy.auditCta}
              </Button>
              {showDiagnosticsExport ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleDownloadDiagnostics()}
                  disabled={exportingDiagnostics}
                  aria-busy={exportingDiagnostics}
                  aria-label={strings.diagnostics.downloadAriaLabel}
                >
                  <DownloadIcon />
                  {exportingDiagnostics
                    ? strings.diagnostics.preparingCta
                    : strings.diagnostics.downloadCta}
                </Button>
              ) : null}
            </div>
          }
        />
      </div>

      <Section heading={sections.written.heading}>
        <WrittenTimeline
          emptyMessage={writtenAccountEmptyMessage(session, writtenStatus)}
          timeline={data.timeline ?? null}
          status={writtenStatus}
          onRewrite={onRewriteTimeline}
        />
      </Section>

      <Section
        heading={sections.timeline.heading}
        headingId={timelineHeadingId}
      >
        {groupedTimeline.length === 0 ? (
          <Empty message={sections.timeline.empty} />
        ) : (
          <ResizableTimeline
            groups={groupedTimeline}
            headingId={timelineHeadingId}
            nameByEdPubkey={nameByEdPubkey}
            myEdPubkeyHex={myEdPubkeyHex}
            anchorTs={timelineAnchor}
          />
        )}
      </Section>

      <div className={TWO_COLUMNS}>
        <Section heading={sections.distractions.heading}>
          {topDistractions.length === 0 ? (
            <Empty
              message={
                myEdPubkeyHex === null
                  ? strings.report.identityUnavailable
                  : distractionsEmptyMessage(coverage)
              }
            />
          ) : (
            <RecordTable
              aria-label={sections.distractions.heading}
              columns={[
                { label: sections.distractions.columns.what },
                { label: sections.distractions.columns.times, numeric: true },
                ...(pointsLost
                  ? [
                      {
                        label: sections.distractions.columns.points,
                        numeric: true,
                      },
                    ]
                  : []),
              ]}
            >
              <RecordGroup>
                {topDistractions.map((entry, i) => (
                  <RecordRow
                    key={`${entry.reasoning}-${i}`}
                    name={entry.reasoning}
                  >
                    <RecordCell numeric>{entry.count}</RecordCell>
                    {pointsLost ? (
                      <RecordCell numeric>{entry.totalDeduction}</RecordCell>
                    ) : null}
                  </RecordRow>
                ))}
              </RecordGroup>
            </RecordTable>
          )}
        </Section>

        <Section heading={sections.breaks.heading}>
          {breaksSummary.length === 0 ? (
            <Empty message={sections.breaks.empty} />
          ) : (
            <RecordTable
              aria-label={sections.breaks.heading}
              columns={[
                { label: sections.breaks.columns.who },
                { label: sections.breaks.columns.count, numeric: true },
                { label: sections.breaks.columns.total, numeric: true },
              ]}
            >
              <RecordGroup>
                {breaksSummary.map((entry, i) => (
                  <RecordRow
                    key={`${entry.who}-${i}`}
                    name={labelFor(entry.who, nameByEdPubkey, myEdPubkeyHex)}
                  >
                    <RecordCell numeric>{entry.count}</RecordCell>
                    <RecordCell numeric>
                      {formatBreakDuration(entry.totalSec)}
                    </RecordCell>
                  </RecordRow>
                ))}
              </RecordGroup>
            </RecordTable>
          )}
        </Section>
      </div>
    </ReportFrame>
  )
}

const { sections, figures } = strings.report

// The hero and the two short tables at the end share these columns.
const TWO_COLUMNS = 'grid gap-x-12 gap-y-8 lg:grid-cols-[3fr_2fr]'

// The score is what people look for first, so it gets more room than the
// gauge's own default.
const HERO_SIZE = tokens.sizes.scoreGaugeSize * 1.5

function Section({
  heading,
  headingId,
  children,
}: {
  heading: string
  headingId?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 id={headingId} className="text-lg font-bold text-text-primary">
        {heading}
      </h2>
      {children}
    </section>
  )
}

// #236 — the written account of the session, told by the AI in the page's one
// dialogue box. Four renderings, and which one shows is the whole point of the
// section: a write-up in progress, a write-up that exists (labelled when the
// model did not produce all of it), a reason it cannot be written right now, or
// a failure the user can retry.
function WrittenTimeline({
  emptyMessage,
  timeline,
  status,
  onRewrite,
}: {
  emptyMessage: string
  timeline: SessionTimelineRecord | null
  status: WrittenTimelineStatus
  onRewrite?: () => void
}) {
  const copy = strings.report.sections.written
  const entries = useMemo(() => writtenTimelineEntries(timeline), [timeline])

  if (status.kind === 'generating') {
    // DESIGN-SYSTEM §10: Skeleton shaped like the eventual content is the only
    // sanctioned loading affordance — no spinner, no visible "loading…" text.
    // The waiting copy stays for assistive tech, which gets nothing from a
    // shape.
    return (
      <DialogueBox sprite="ai">
        <div
          role="status"
          aria-busy="true"
          aria-label={copy.loading}
          className="flex flex-col gap-2.5"
        >
          <span className="sr-only">{copy.loading}</span>
          <Skeleton className="h-4 w-3/4 bg-bg-selection" />
          <Skeleton className="h-4 w-1/2 bg-bg-selection" />
          <p className="text-xs text-text-muted">{copy.help}</p>
        </div>
      </DialogueBox>
    )
  }

  if (entries.length === 0) {
    if (status.kind === 'failed') {
      return (
        <DialogueBox
          sprite="ai"
          action={
            onRewrite ? (
              <Button variant="outline" size="sm" onClick={onRewrite}>
                {strings.common.actions.retry}
              </Button>
            ) : null
          }
        >
          <p role="alert" className="text-base text-status-alerted">
            {status.message}
          </p>
        </DialogueBox>
      )
    }
    return (
      <DialogueBox sprite="ai">
        <p className="text-base text-text-primary">{emptyMessage}</p>
      </DialogueBox>
    )
  }

  const sourceNote = writtenSourceNote(timeline)
  const coverageNote = writtenCoverageNote(timeline)
  return (
    <DialogueBox sprite="ai" className="items-start py-2.5">
      <div className="flex flex-col gap-4">
        {coverageNote || sourceNote ? (
          <div className="flex flex-col gap-1 text-sm text-text-secondary">
            {coverageNote ? <p>{coverageNote}</p> : null}
            {sourceNote ? <p>{sourceNote}</p> : null}
          </div>
        ) : null}
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {entries.map((entry, i) => (
            <li
              key={`${entry.start_min}-${entry.end_min}-${i}`}
              className="flex items-baseline gap-4"
            >
              <span className="w-20 shrink-0 text-xs text-text-muted tabular-nums">
                {/* aria-label is prohibited on a role-less span and is simply
                    dropped by assistive tech, so spell the range out instead. */}
                <span className="sr-only">
                  {copy.rangeAriaLabel(entry.start_min, entry.end_min)}
                </span>
                <span aria-hidden="true">
                  {formatWrittenRange(entry.start_min, entry.end_min)}
                </span>
              </span>
              <span className="min-w-0 text-base text-text-primary">
                {entry.summary}
              </span>
            </li>
          ))}
        </ol>
        {status.kind === 'failed' ? (
          <p role="alert" className="text-sm text-status-alerted">
            {status.message}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <p className="min-w-0 flex-1 basis-64 text-xs text-text-muted">
            {copy.help}
          </p>
          {sourceNote && onRewrite ? (
            <Button variant="outline" size="sm" onClick={onRewrite}>
              <RotateCcwIcon /> {copy.rewriteCta}
            </Button>
          ) : null}
        </div>
      </div>
    </DialogueBox>
  )
}

type TimelineGroup = ReturnType<typeof groupTimelineByWho>[number]

function clampTimelineHeight(height: number): number {
  return Math.min(
    tokens.sizes.reportTimelineMaxHeight,
    Math.max(tokens.sizes.reportTimelineMinHeight, height)
  )
}

function ResizableTimeline({
  groups,
  headingId,
  nameByEdPubkey,
  myEdPubkeyHex,
  anchorTs,
}: {
  groups: TimelineGroup[]
  headingId: string
  nameByEdPubkey: Record<string, string>
  myEdPubkeyHex: string | null
  anchorTs: number
}) {
  const timelineId = useId()
  const [height, setHeight] = useState(tokens.sizes.reportTimelineDefaultHeight)
  const stopResizeRef = useRef<(() => void) | null>(null)
  // A list that fits the smallest height has nothing to resize.
  const [resizable, setResizable] = useState(true)

  useEffect(() => () => stopResizeRef.current?.(), [])

  useEffect(() => {
    const table = document.getElementById(timelineId)?.querySelector('table')
    if (!table) return
    const observer = new ResizeObserver(() =>
      setResizable(table.offsetHeight > tokens.sizes.reportTimelineMinHeight)
    )
    observer.observe(table)
    return () => observer.disconnect()
  }, [timelineId])

  // The area stops at its last row, so it can be shorter than the height that
  // was chosen. Resizing starts from what is on the screen.
  const shownHeight = () =>
    Math.min(
      height,
      document.getElementById(timelineId)?.offsetHeight ?? height
    )

  const beginResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    stopResizeRef.current?.()
    const startY = event.clientY
    const startHeight = shownHeight()
    const onMove = (moveEvent: PointerEvent) => {
      setHeight(clampTimelineHeight(startHeight + moveEvent.clientY - startY))
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      stopResizeRef.current = null
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    stopResizeRef.current = stop
  }

  const hasDeductions = groups.some(({ events }) =>
    events.some((row) => deductionFor(row) !== null)
  )
  const columns: RecordColumn[] = [
    { label: sections.timeline.columns.when },
    { label: sections.timeline.columns.what },
    ...(hasDeductions
      ? [{ label: sections.timeline.columns.score, numeric: true }]
      : []),
  ]

  return (
    <div className="relative">
      <ScrollArea
        id={timelineId}
        type="hover"
        scrollHideDelay={tokens.motion.duration.slow}
        role="region"
        aria-labelledby={headingId}
        // The area reaches into the page margins and pads itself back, so the
        // cursor and the scrollbar have somewhere to be. It is only as tall as
        // its rows until they pass the height the person chose.
        className="-mx-4 flex flex-col overflow-hidden sm:-mx-8"
        viewportClassName="h-auto min-h-0 flex-1 px-4 sm:px-8"
        style={{ maxHeight: height }}
      >
        <RecordTable aria-labelledby={headingId} columns={columns} stickyHead>
          {groups.map(({ who, events }) => (
            <RecordGroup
              key={who}
              title={labelFor(who, nameByEdPubkey, myEdPubkeyHex)}
              columnCount={columns.length}
            >
              {events.map((row) => (
                <TimelineRow
                  key={row.sig}
                  row={row}
                  anchorTs={anchorTs}
                  showDeduction={hasDeductions}
                />
              ))}
            </RecordGroup>
          ))}
        </RecordTable>
      </ScrollArea>
      {resizable ? (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-controls={timelineId}
          aria-label={strings.report.timelineResizeAriaLabel}
          aria-valuemin={tokens.sizes.reportTimelineMinHeight}
          aria-valuemax={tokens.sizes.reportTimelineMaxHeight}
          aria-valuenow={height}
          tabIndex={0}
          onPointerDown={beginResize}
          onKeyDown={(event) => {
            if (
              event.key !== 'ArrowUp' &&
              event.key !== 'ArrowDown' &&
              event.key !== 'Home' &&
              event.key !== 'End'
            ) {
              return
            }
            event.preventDefault()
            if (event.key === 'Home') {
              setHeight(tokens.sizes.reportTimelineMinHeight)
              return
            }
            if (event.key === 'End') {
              setHeight(tokens.sizes.reportTimelineMaxHeight)
              return
            }
            const step =
              event.key === 'ArrowDown' ? tokens.space[5] : -tokens.space[5]
            setHeight(clampTimelineHeight(shownHeight() + step))
          }}
          className="group/grip relative flex h-6 w-full touch-none cursor-row-resize items-center justify-center"
        >
          <span className="absolute inset-x-0 h-0.5 bg-border-default group-hover/grip:bg-border-strong" />
          <span className="relative bg-bg-base px-2 text-text-muted group-hover/grip:text-text-primary">
            <GripHorizontalIcon className="size-4" />
          </span>
        </div>
      ) : null}
    </div>
  )
}

function Empty({ message }: { message: string }) {
  return <p className="text-sm text-text-muted">{message}</p>
}

// R1 — calm in-place substitute for the ScoreGauge when a session has no
// recorded focus score (AI off / no confident samples). It keeps the gauge's
// footprint and its empty bar, so the hero layout doesn't reflow.
//
// The reason sits under the hero with the other notes. Only the picture has
// role="img", which would hide the reason from assistive tech.
function NoScore() {
  return (
    <div
      role="img"
      aria-label={strings.report.noScore.heading}
      className="flex flex-col gap-3"
      data-testid="report-no-score"
    >
      <div aria-hidden="true" className="flex items-center gap-2.5">
        <span className="text-3xl leading-none font-bold text-text-muted">
          —
        </span>
        <span className="text-sm font-medium text-text-primary">
          {strings.report.noScore.heading}
        </span>
      </div>
      <HealthBar score={null} size={HERO_SIZE} />
    </div>
  )
}

function deductionFor(row: AuditEventRecord): number | null {
  if (row.kind !== 'ai_alert') return null
  const { severity } = parseAuditDetail(row.detail)
  return typeof severity === 'string' && severity in SEVERITY_DEDUCTIONS
    ? SEVERITY_DEDUCTIONS[severity as Severity]
    : null
}

function TimelineRow({
  row,
  anchorTs,
  showDeduction,
}: {
  row: AuditEventRecord
  anchorTs: number
  showDeduction: boolean
}) {
  const kind = isAuditEventKind(row.kind) ? row.kind : null
  const Icon = kind ? AUDIT_ICONS[kind] : CheckCircle2Icon
  const tone: AuditIconTone = kind ? AUDIT_ICON_TONE[kind] : 'default'
  const detail = parseAuditDetail(row.detail)
  const reasoning = typeof detail.reasoning === 'string' ? detail.reasoning : ''
  const deduction = deductionFor(row)
  return (
    <RecordRow
      data-testid="report-timeline-row"
      name={
        <time
          dateTime={new Date(row.ts).toISOString()}
          className="font-normal text-text-muted tabular-nums"
        >
          {formatOffset(row.ts, anchorTs)}
        </time>
      }
    >
      <RecordCell className="w-full">
        <span className="flex items-start gap-3">
          <Icon
            aria-hidden="true"
            className={cn('mt-0.5 size-4 shrink-0', toneClassName(tone))}
          />
          <span className="flex min-w-0 flex-col wrap-anywhere">
            <span>{describeRow(row, detail)}</span>
            {reasoning ? (
              <span className="text-xs text-text-muted">{reasoning}</span>
            ) : null}
          </span>
        </span>
      </RecordCell>
      {showDeduction ? (
        <RecordCell numeric>
          {deduction !== null ? (
            <span className="text-status-alerted">−{deduction}</span>
          ) : null}
        </RecordCell>
      ) : null}
    </RecordRow>
  )
}

// A status picture takes its status color; the rest take the text color.
function toneClassName(tone: AuditIconTone): string {
  switch (tone) {
    case 'warning':
      return 'text-status-warning'
    case 'alerted':
      return 'text-status-alerted'
    case 'focused':
      return 'text-status-focused'
    default:
      return 'text-text-muted'
  }
}

// Everyone else who was there. The column is a JSON array, and one that can't
// be read is not evidence that nobody was.
function formatPeople(
  peerPubkeys: string | null,
  nameByEdPubkey: Record<string, string>,
  myEdPubkeyHex: string | null
): string | null {
  let peers: unknown
  try {
    peers = JSON.parse(peerPubkeys ?? '[]')
  } catch {
    return null
  }
  if (!Array.isArray(peers)) return null
  const names = peers
    .filter((peer): peer is string => typeof peer === 'string')
    .filter((peer) => peer !== myEdPubkeyHex)
    .map((peer) => labelFor(peer, nameByEdPubkey, myEdPubkeyHex))
  return names.length > 0 ? strings.report.withPeople(names.join(', ')) : null
}

function formatHeaderRange(
  startedAt: number | null,
  endedAt: number | null
): string {
  if (startedAt == null) return strings.report.detailsFallback
  const start = new Date(startedAt)
  const datePart = start.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: '2-digit',
  })
  const timePart = start.toLocaleString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
  if (endedAt == null) return `${datePart} · ${timePart}`
  const end = new Date(endedAt)
  const endTime = end.toLocaleString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} · ${timePart} – ${endTime}`
}
