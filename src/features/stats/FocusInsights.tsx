// R7 — Cross-session focus-insights view. Pure presentational: takes a
// computed FocusInsights (see statsInsights.ts) so Storybook renders every
// shape (empty / sparse / populated) without a Tauri runtime. Hosted as a
// section inside the existing Stats Dashboard — no new route.
//
// All chart colors are CSS-variable token references so they re-theme with
// the active dark/light map (DESIGN-SYSTEM.md §2/§5) and no raw hex enters
// this file (scripts/check-tokens.ts). The trend line uses
// isAnimationActive={false}, consistent with the Dashboard's bar chart and
// the reduced-motion posture (no new motion site to gate).

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
} from '@/components/RecordTable'
import { tokens } from '@/design/tokens'
import { strings } from '@/strings'

import { formatDay } from './formatDay'
import { ChartTooltip, StatSection } from './StatSection'
import { CHART_Y_AXIS_WIDTH, dayKey } from './statsData'
import type {
  FocusInsights as FocusInsightsData,
  TimingDistribution,
  TrendPoint,
} from './statsInsights'

export type FocusInsightsViewProps = {
  insights: FocusInsightsData
}

export function FocusInsights({ insights }: FocusInsightsViewProps) {
  const copy = strings.stats.insights
  return (
    <section className="flex flex-col gap-5" aria-label={copy.heading}>
      <h3 className="text-lg font-bold text-text-primary">{copy.heading}</h3>
      {!insights.hasData ? (
        <Empty message={copy.empty} />
      ) : (
        <div className="flex flex-col gap-8">
          {insights.timing.total === 0 && insights.reasons.length === 0 ? (
            // Scored sessions but zero distractions: both sections would
            // show the same empty state, so one shared line covers them.
            <Empty message={copy.noDistractions} />
          ) : (
            <>
              <TimingSection timing={insights.timing} />
              <ReasonsSection reasons={insights.reasons} />
            </>
          )}
          <TrendSection trend={insights.trend} />
        </div>
      )}
    </section>
  )
}

function TimingSection({ timing }: { timing: TimingDistribution }) {
  const copy = strings.stats.insights.timing
  const rows: Array<{ key: keyof typeof copy.buckets; count: number }> = [
    { key: 'early', count: timing.early },
    { key: 'mid', count: timing.mid },
    { key: 'late', count: timing.late },
  ]
  const max = Math.max(1, timing.early, timing.mid, timing.late)
  return (
    <StatSection level={4} title={copy.heading} help={copy.help} ownsRows>
      {timing.total === 0 ? (
        <Empty message={copy.empty} />
      ) : (
        <RecordTable
          aria-label={copy.heading}
          columns={[
            { label: copy.columns.when },
            { label: copy.columns.count, numeric: true },
          ]}
        >
          <RecordGroup>
            {rows.map((row) => (
              <RecordRow
                key={row.key}
                name={copy.buckets[row.key]}
                help={copy.help}
              >
                <RecordCell numeric share={row.count / max}>
                  {row.count}
                </RecordCell>
              </RecordRow>
            ))}
          </RecordGroup>
        </RecordTable>
      )}
    </StatSection>
  )
}

function ReasonsSection({
  reasons,
}: {
  reasons: FocusInsightsData['reasons']
}) {
  const copy = strings.stats.insights.reasons
  const max = reasons[0]?.count ?? 1
  return (
    <StatSection level={4} title={copy.heading} help={copy.help} ownsRows>
      {reasons.length === 0 ? (
        <Empty message={copy.empty} />
      ) : (
        <RecordTable
          aria-label={copy.heading}
          columns={[
            { label: copy.columns.what },
            { label: copy.columns.times, numeric: true },
          ]}
        >
          <RecordGroup>
            {reasons.map((r) => (
              <RecordRow
                key={r.reasoning}
                name={<span className="wrap-anywhere">{r.reasoning}</span>}
                help={copy.help}
              >
                <RecordCell numeric share={r.count / max}>
                  {r.count}
                </RecordCell>
              </RecordRow>
            ))}
          </RecordGroup>
        </RecordTable>
      )}
    </StatSection>
  )
}

function TrendSection({ trend }: { trend: TrendPoint[] }) {
  const copy = strings.stats.insights.trend
  return (
    <StatSection level={4} title={copy.heading} help={copy.help}>
      {trend.length === 0 ? (
        <Empty message={copy.empty} />
      ) : (
        <div className="h-56 w-full">
          <TrendChart trend={trend} />
        </div>
      )}
    </StatSection>
  )
}

function TrendChart({ trend }: { trend: TrendPoint[] }) {
  const data = trend.map((p, i) => ({
    index: i + 1,
    startedAt: p.startedAt,
    focusedPct: p.focusedPct,
  }))
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={data}
        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
        accessibilityLayer
      >
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis
          dataKey="index"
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
          domain={[0, 100]}
          unit="%"
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          tick={{
            fill: 'var(--text-muted)',
            fontSize: tokens.font.size['2xs'],
          }}
        />
        <Tooltip
          cursor={{ stroke: 'var(--border-default)' }}
          content={<TrendTooltip />}
        />
        <Line
          // Straight from one session to the next: a curve would draw focus
          // nobody measured.
          type="linear"
          dataKey="focusedPct"
          stroke="var(--accent-default)"
          strokeWidth={2}
          dot={<SquareDot size={6} />}
          activeDot={<SquareDot size={10} />}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

// Recharts clones it with the point's position.
function SquareDot({
  cx,
  cy,
  size,
}: {
  cx?: number
  cy?: number
  size: number
}) {
  if (cx === undefined || cy === undefined) return null
  return (
    <rect
      x={Math.round(cx - size / 2)}
      y={Math.round(cy - size / 2)}
      width={size}
      height={size}
      fill="var(--text-primary)"
    />
  )
}

type TrendTooltipProps = {
  active?: boolean
  payload?: Array<{
    payload: { index: number; startedAt: number; focusedPct: number }
  }>
}

function TrendTooltip({ active, payload }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload
  return (
    <ChartTooltip
      title={formatDay(dayKey(point.startedAt))}
      value={strings.stats.insights.trend.point(point.focusedPct)}
    />
  )
}

function Empty({ message }: { message: string }) {
  return <p className="text-sm text-text-muted">{message}</p>
}
