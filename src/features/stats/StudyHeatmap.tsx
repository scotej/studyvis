// #99 — Year-at-a-glance study calendar (the Anki / GitHub contribution
// grid), hosted as a section inside the Stats dashboard. Pure presentational:
// it takes a computed StudyHeatmap (see statsData.buildStudyHeatmap) so
// Storybook renders every shape without a Tauri runtime, matching the
// FocusInsights split.
//
// Accessibility: the squares are one image, not 371 focus stops — the grid
// carries role="img" with a summary label, the same summary is in view beside
// the title, and the legend names every shade in minutes, so nothing here is
// conveyed by colour alone (DESIGN-SYSTEM §7). The dialogue box names the day
// under the pointer; without one, each square keeps a native `title`.
//
// All colour comes from the accent token at four opacities, so the scale
// re-themes with the active light/dark map and no raw hex enters this file
// (scripts/check-tokens.ts).

import { memo, useContext, useState } from 'react'

import { CursorScopeContext } from '@/components/cursor'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import { formatDay } from './formatDay'
import { StatSection } from './StatSection'
import {
  HEATMAP_LEVEL_MINUTES,
  type HeatmapDay,
  type HeatmapLevel,
  type StudyHeatmap as StudyHeatmapData,
} from './statsData'

export type StudyHeatmapProps = {
  heatmap: StudyHeatmapData
}

// Index = level. Level 0 is a neutral fill, not a faint accent: a day with no
// study should read as absence, not as a small amount.
const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: 'bg-bg-head',
  1: 'bg-accent-default/40',
  2: 'bg-accent-default/60',
  3: 'bg-accent-default/80',
  4: 'bg-accent-default',
}

// Every square, label slot and row is this size, so that they stay in step. A
// year of the small ones fits the page at the smallest window, and the large
// ones fill it from about 900px.
const SQUARE =
  'size-2.5 pixel-notch [--step:1px] @4xl:size-3.5 @4xl:[--step:2px]'
const EMPTY_SQUARE = 'size-2.5 @4xl:size-3.5'
const SQUARE_WIDTH = 'w-2.5 @4xl:w-3.5'
const SQUARE_HEIGHT = 'h-2.5 @4xl:h-3.5'

// Row indices (0 = Sunday) that carry a printed weekday label. Three of seven
// is the density GitHub settled on — enough to orient, few enough to stay
// legible against 10px rows.
const WEEKDAY_LABELS: Record<number, string> = {
  1: strings.stats.heatmap.weekdays.monday,
  3: strings.stats.heatmap.weekdays.wednesday,
  5: strings.stats.heatmap.weekdays.friday,
}

function describe(cell: HeatmapDay): string {
  return strings.stats.heatmap.cell(formatDay(cell.day), cell.minutes)
}

export function StudyHeatmap({ heatmap }: StudyHeatmapProps) {
  const copy = strings.stats.heatmap
  const { weeks, months, daysStudied, daysInWindow } = heatmap
  const hasDialogue = useContext(CursorScopeContext) !== null
  const [pointed, setPointed] = useState<HeatmapDay | null>(null)

  return (
    <section aria-label={copy.heading}>
      <StatSection
        title={copy.heading}
        help={copy.help}
        pointed={pointed ? describe(pointed) : null}
        aside={
          daysStudied === 0 ? null : copy.studied(daysStudied, daysInWindow)
        }
      >
        {daysStudied === 0 ? (
          <p className="text-sm text-text-muted">{copy.empty}</p>
        ) : (
          <div className="@container flex flex-col gap-4">
            <div
              role="img"
              aria-label={copy.ariaLabel(daysStudied, daysInWindow)}
              onPointerLeave={() => setPointed(null)}
              className="flex w-fit gap-1"
            >
              <WeekdayGutter />
              <div className="flex flex-col gap-1">
                <MonthRow months={months} weekCount={weeks.length} />
                <Days
                  weeks={weeks}
                  onPoint={setPointed}
                  nativeTitles={!hasDialogue}
                />
              </div>
            </div>
            <Legend />
          </div>
        )}
      </StatSection>
    </section>
  )
}

// Memoised, so that moving the pointer over the year re-renders the words and
// not the 371 squares.
const Days = memo(function Days({
  weeks,
  onPoint,
  nativeTitles,
}: {
  weeks: StudyHeatmapData['weeks']
  onPoint: (cell: HeatmapDay) => void
  nativeTitles: boolean
}) {
  return (
    <div className="flex gap-0.5">
      {weeks.map((week, w) => (
        <div key={w} className="flex flex-col gap-0.5">
          {week.map((cell, d) =>
            cell === null ? (
              <div key={d} className={EMPTY_SQUARE} />
            ) : (
              <div
                key={d}
                title={nativeTitles ? describe(cell) : undefined}
                onPointerEnter={() => onPoint(cell)}
                className={cn(
                  'hover:edge-text-primary',
                  SQUARE,
                  LEVEL_CLASS[cell.level]
                )}
              />
            )
          )}
        </div>
      ))}
    </div>
  )
})

// Weekday names sit in their own column so they can't push the grid's rows out
// of alignment: each label row is one square TALL (so the rows stay in step
// with the grid's) but wide enough to hold three characters. pt-5 clears the
// month row above the grid.
function WeekdayGutter() {
  return (
    <div className="flex flex-col gap-0.5 pt-5 pr-1" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((row) => (
        <div key={row} className={cn('flex w-7 items-center', SQUARE_HEIGHT)}>
          <span className="text-2xs leading-none text-text-muted">
            {WEEKDAY_LABELS[row]}
          </span>
        </div>
      ))}
    </div>
  )
}

// One slot per week column, so a label lands exactly above the week its month
// opens in. The last label may reach past its slot; there are no later labels
// for it to push out of alignment.
function MonthRow({
  months,
  weekCount,
}: {
  months: StudyHeatmapData['months']
  weekCount: number
}) {
  const labelByWeek = new Map(months.map((m) => [m.weekIndex, m.label]))
  return (
    <div
      className="flex h-4 gap-0.5 text-2xs leading-none whitespace-nowrap text-text-muted"
      aria-hidden="true"
    >
      {Array.from({ length: weekCount }, (_, w) => (
        <span key={w} className={cn('shrink-0', SQUARE_WIDTH)}>
          {labelByWeek.get(w)}
        </span>
      ))}
    </div>
  )
}

function Legend() {
  const levels: HeatmapLevel[] = [0, 1, 2, 3, 4]
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-xs text-text-muted">
      {levels.map((level) => (
        <li key={level} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn(SQUARE, LEVEL_CLASS[level])} />
          {legendWords(level)}
        </li>
      ))}
    </ul>
  )
}

function legendWords(level: HeatmapLevel): string {
  const copy = strings.stats.heatmap.legend
  if (level === 0) return copy.none
  const from = HEATMAP_LEVEL_MINUTES[level - 1]
  const next = HEATMAP_LEVEL_MINUTES[level]
  return copy.level(from, next === undefined ? null : next - 1)
}
