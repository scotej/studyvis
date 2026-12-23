// V3-P1 — Local stats dashboard (PLAN.md §5 V3, Settings → Stats).
//
// Splits like features/session/Report.tsx:
//   - `Dashboard`     — data-fetching shell. Reads the local sessions +
//                       friends tables, runs the pure transforms, owns
//                       loading / error / empty.
//   - `DashboardView` — pure presentational. Takes a StatsSummary so
//                       Storybook renders every shape (0 / 1 / 30+
//                       sessions) without a Tauri runtime.
//
// Everything is computed on-device from rows already persisted locally;
// nothing is transmitted (PLAN.md §4 principle 1, §6 non-goal "telemetry").

import { useCallback, useContext, useEffect, useState } from 'react'
import { DownloadIcon } from 'lucide-react'
import { toast } from 'sonner'

import { CursorScopeContext } from '@/components/cursor'
import { CursorIdle } from '@/components/CursorScope'
import { Figure } from '@/components/Figure'
import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
} from '@/components/RecordTable'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { tokens } from '@/design/tokens'
import { listFriends, type Friend } from '@/lib/db/friends'
import { auditEventsListAll, type AuditEventRecord } from '@/lib/db/audit'
import { listSessions, type SessionRecord } from '@/lib/db/sessions'
import {
  buildCsv,
  fileDateStamp,
  saveTextFile,
  type SaveTextFileResult,
} from '@/lib/fileExport'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { strings } from '@/strings'

import {
  buildStatsCsvModel,
  CHART_Y_AXIS_WIDTH,
  computeStats,
  STREAK_MIN_MINUTES,
  TOP_PARTNERS_LIMIT,
  type DailyFocus,
  type StatsSummary,
} from './statsData'
import { FocusInsights } from './FocusInsights'
import { formatDay } from './formatDay'
import { ChartTooltip, StatSection } from './StatSection'
import { StatsSkeleton } from './StatsSkeleton'
import { StudyHeatmap } from './StudyHeatmap'
import {
  computeInsights,
  type FocusInsights as FocusInsightsData,
} from './statsInsights'

export type DashboardData = {
  sessions: SessionRecord[]
  friends: Friend[]
  // R7 — all audit events across sessions, for the focus-insights section.
  auditEvents: AuditEventRecord[]
}

export type DashboardLoader = () => Promise<DashboardData>

export type DashboardProps = {
  // Storybook / test hook so a story can drive the data path without
  // Tauri. Production omits it; the shell falls through to the live
  // sessions_list + friends_list + audit_events_list_all invocations.
  __loader?: DashboardLoader
  // Injectable clock so the trailing-30-day window + streak grace are
  // deterministic in stories. Production uses Date.now().
  now?: number
}

type Status =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; summary: StatsSummary; insights: FocusInsightsData }

async function defaultLoader(): Promise<DashboardData> {
  const [sessions, friends, auditEvents] = await Promise.all([
    listSessions(),
    listFriends(),
    auditEventsListAll(),
  ])
  return { sessions, friends, auditEvents }
}

export function Dashboard({ __loader, now }: DashboardProps) {
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    const loader = __loader ?? defaultLoader
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot load (re-armed by reloadKey on Retry); the loader awaits the Tauri commands before the productive setState (same suppression as SessionsCategory / Report).
    setStatus({ kind: 'loading' })
    loader()
      .then(({ sessions, friends, auditEvents }) => {
        if (cancelled) return
        setStatus({
          kind: 'ready',
          summary: computeStats(sessions, friends, now ?? Date.now()),
          insights: computeInsights(sessions, auditEvents),
        })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setStatus({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : strings.stats.loadErrorFallback,
        })
      })
    return () => {
      cancelled = true
    }
  }, [__loader, now, reloadKey])

  if (status.kind === 'loading') {
    return (
      <SettingsSection heading={strings.stats.heading} hideHeading>
        <StatsSkeleton label={strings.stats.loadingAriaLabel} />
      </SettingsSection>
    )
  }
  if (status.kind === 'error') {
    return (
      <SettingsSection heading={strings.stats.heading} hideHeading>
        <div
          role="alert"
          className="flex min-h-12.5 items-center justify-between gap-5"
        >
          <span className="text-base text-status-alerted">
            {status.message}
          </span>
          <Button variant="outline" size="sm" onClick={retry}>
            {strings.common.actions.retry}
          </Button>
        </div>
      </SettingsSection>
    )
  }
  return <DashboardView summary={status.summary} insights={status.insights} />
}

export type DashboardViewProps = {
  summary: StatsSummary
  // R7 — optional so stories that only exercise the core tiles can omit it;
  // when present the focus-insights section renders below the partners list.
  insights?: FocusInsightsData
  // Injectable file date stamp + export seam keep the CSV export
  // deterministic and Tauri-free under test/Storybook.
  now?: number
}

export function DashboardView({ summary, insights, now }: DashboardViewProps) {
  const { totalSessions, daily, streak, partners, score } = summary

  const [exporting, setExporting] = useState(false)
  const handleExportCsv = async () => {
    setExporting(true)
    try {
      const model = buildStatsCsvModel(summary)
      const csv = buildCsv(model.header, model.rows)
      const stamp = fileDateStamp(now ?? Date.now())
      const result: SaveTextFileResult = await saveTextFile(csv, {
        defaultPath: `studyvis-stats-${stamp}.csv`,
        filters: [
          { name: strings.stats.export.filterName, extensions: ['csv'] },
        ],
      })
      if (result.kind === 'saved')
        toast.success(strings.stats.export.savedToast)
    } catch {
      toast.error(strings.stats.export.errorToast)
    } finally {
      setExporting(false)
    }
  }
  const topPartners = partners.slice(0, TOP_PARTNERS_LIMIT)
  const mostSessions = topPartners[0]?.sessions ?? 1
  const copy = strings.stats

  if (totalSessions === 0) {
    return (
      <SettingsSection heading={copy.heading} hideHeading>
        <NoStats />
      </SettingsSection>
    )
  }

  return (
    <SettingsSection heading={copy.heading} hideHeading>
      <div className="flex flex-col gap-10">
        <div className="grid grid-cols-4 gap-8">
          <Figure
            size="lg"
            value={String(streak)}
            unit={copy.streak.unit(streak)}
            label={copy.streak.label}
            help={copy.streak.help(STREAK_MIN_MINUTES)}
          />
          <ScoreFigure
            average={score.average}
            scoredSessions={score.scoredSessions}
            totalSessions={totalSessions}
          />
          <Figure
            size="lg"
            {...timeStudied(summary.heatmap.totalMinutes)}
            label={copy.timeStudied.label}
            help={copy.timeStudied.help}
          />
          <Figure
            size="lg"
            value={String(summary.heatmap.longestStreak)}
            unit={copy.streak.unit(summary.heatmap.longestStreak)}
            label={copy.longestStreak.label}
            help={copy.longestStreak.help}
          />
        </div>

        {/* The year first, then the 30-day detail under it: the heatmap is
            the "how am I doing" glance, the bar chart is the zoom-in. */}
        <StudyHeatmap heatmap={summary.heatmap} />

        <StatSection
          title={copy.studyMinutes.heading}
          help={copy.studyMinutes.help}
        >
          <div className="h-56 w-full">
            <FocusChart daily={daily} />
          </div>
        </StatSection>

        <StatSection
          title={copy.partners.heading}
          help={copy.partners.help}
          ownsRows
        >
          {topPartners.length === 0 ? (
            <p className="text-sm text-text-muted">{copy.partners.empty}</p>
          ) : (
            <RecordTable
              aria-label={copy.partners.heading}
              columns={[
                { label: copy.partners.columns.name },
                { label: copy.partners.columns.sessions, numeric: true },
              ]}
            >
              <RecordGroup>
                {topPartners.map((p) => (
                  <RecordRow
                    key={p.edPubkeyHex}
                    name={p.name}
                    help={copy.partners.help}
                  >
                    <RecordCell numeric share={p.sessions / mostSessions}>
                      {p.sessions}
                    </RecordCell>
                  </RecordRow>
                ))}
              </RecordGroup>
            </RecordTable>
          )}
        </StatSection>

        {insights ? <FocusInsights insights={insights} /> : null}

        <SettingsRow
          label={copy.export.label}
          help={copy.export.help}
          note={copy.disclaimer}
          control={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
              aria-label={copy.export.ariaLabel}
            >
              <DownloadIcon /> {copy.export.cta}
            </Button>
          }
        />
      </div>
    </SettingsSection>
  )
}

// The dialogue box says that a page is empty (DESIGN-SYSTEM.md §10).
function NoStats() {
  const inScope = useContext(CursorScopeContext) !== null
  const copy = strings.stats
  return (
    <div className="flex flex-col gap-3">
      {inScope ? (
        <CursorIdle text={copy.empty} />
      ) : (
        <p className="text-base text-text-muted">{copy.empty}</p>
      )}
      <p className="text-xs text-text-muted">{copy.disclaimer}</p>
    </div>
  )
}

const MINUTES_PER_HOUR = 60

// Under an hour it counts minutes, and under ten hours it keeps one decimal,
// so a first session never rounds to nothing.
function timeStudied(minutes: number): { value: string; unit: string } {
  const copy = strings.stats.timeStudied
  if (minutes < MINUTES_PER_HOUR)
    return { value: String(minutes), unit: copy.minutes }
  const exact = minutes / MINUTES_PER_HOUR
  const hours = exact < 10 ? Math.round(exact * 10) / 10 : Math.round(exact)
  return { value: String(hours), unit: copy.hours(hours) }
}

// R6 — average score. Once R1 lands, the average is over the AI-scored
// subset only, so the denominator matters. Three states:
//   - no scored sessions   → an em dash and why, no over-read
//   - small scored share   → "From 2 of 40 sessions" in view under the label
//   - majority scored      → the plain count, in the dialogue box
// "Small share" = fewer than half the sessions carry a score.
const SCORE_COVERAGE_THRESHOLD = 0.5

function ScoreFigure({
  average,
  scoredSessions,
  totalSessions,
}: {
  average: number | null
  scoredSessions: number
  totalSessions: number
}) {
  const copy = strings.stats.avgScore
  if (scoredSessions === 0) {
    return (
      <Figure
        size="lg"
        value="—"
        label={copy.label}
        help={copy.helpNoScores}
        note={copy.noScores}
      />
    )
  }
  const smallShare =
    totalSessions > 0 &&
    scoredSessions / totalSessions < SCORE_COVERAGE_THRESHOLD
  return (
    <Figure
      size="lg"
      value={average == null ? '—' : String(average)}
      unit={average == null ? undefined : copy.unit}
      label={copy.label}
      help={copy.help(scoredSessions)}
      note={
        smallShare ? (
          <span className="font-medium text-text-secondary">
            {copy.coverage(scoredSessions, totalSessions)}
          </span>
        ) : undefined
      }
    />
  )
}

// Colors are passed as CSS-variable references so the chart re-themes with
// the active dark/light token map (DESIGN-SYSTEM.md §2/§5) and no raw hex
// enters this file (house rule / scripts/check-tokens.ts).
function FocusChart({ daily }: { daily: DailyFocus[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={daily}
        margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
        accessibilityLayer
      >
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis
          dataKey="label"
          interval="preserveStartEnd"
          minTickGap={24}
          tickLine={false}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tick={{
            fill: 'var(--text-muted)',
            fontSize: tokens.font.size['2xs'],
          }}
          tickMargin={6}
        />
        <YAxis
          width={CHART_Y_AXIS_WIDTH}
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          tick={{
            fill: 'var(--text-muted)',
            fontSize: tokens.font.size['2xs'],
          }}
        />
        <Tooltip
          cursor={{ fill: 'var(--bg-selection)' }}
          content={<FocusTooltip />}
        />
        <Bar
          dataKey="minutes"
          fill="var(--accent-default)"
          radius={0}
          maxBarSize={16}
          isAnimationActive={false}
          shapeRendering="crispEdges"
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

type FocusTooltipProps = {
  active?: boolean
  payload?: Array<{ payload: DailyFocus }>
}

function FocusTooltip({ active, payload }: FocusTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload
  return (
    <ChartTooltip
      title={formatDay(point.day)}
      value={strings.stats.studyMinutes.minutes(point.minutes)}
    />
  )
}
