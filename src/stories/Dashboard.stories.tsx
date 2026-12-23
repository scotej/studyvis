import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { PageShell, SidebarItem } from '@/components/PageShell'
import { computeInsights, computeStats, DashboardView } from '@/features/stats'
import type { AuditEventRecord } from '@/lib/db/audit'
import type { Friend } from '@/lib/db/friends'
import type { SessionRecord } from '@/lib/db/sessions'
import { strings } from '@/strings'

// Render the pure view directly with synthetic data, the same pattern as
// Report.stories.tsx. The decorator is the page it lives on in production, so
// the figures, the year and the 30-bar chart are seen at their real width and
// the dialogue box explains them.
const meta = {
  title: 'Features/Stats/Dashboard',
  component: DashboardView,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <PageShell
        name={strings.settings.heading}
        sidebar={
          <nav aria-label={strings.settings.navAriaLabel}>
            <SidebarItem sprite="stats" aria-current="page">
              {strings.settings.nav.stats}
            </SidebarItem>
          </nav>
        }
        title={strings.settings.nav.stats}
        sectionLabel={strings.settings.sectionAriaLabel(
          strings.settings.nav.stats
        )}
        help={{ idle: strings.settings.dialogueIdle, sprite: 'stats' }}
      >
        <Story />
      </PageShell>
    ),
  ],
} satisfies Meta<typeof DashboardView>

export default meta
type Story = StoryObj<typeof meta>

const DAY = 86_400_000
const NOW = Date.UTC(2026, 4, 18, 12, 0, 0) // 2026-05-18T12:00:00Z
const ALICE = 'a'.repeat(64)
const BO = 'b'.repeat(64)
const ME = 'c'.repeat(64)

let n = 0
function session(over: Partial<SessionRecord> = {}): SessionRecord {
  n += 1
  return {
    id: `story-${n}`,
    started_at: NOW,
    ended_at: null,
    total_minutes: 30,
    peer_pubkeys: null,
    declared_topic: null,
    score: null,
    focused_pct: null,
    generated_at: null,
    confident_samples: null,
    skipped_samples: null,
    ai_enabled: null,
    // Insights count a distraction only when the session says whose it is.
    local_ed_pubkey: ME,
    ...over,
  }
}

const friends: Friend[] = [
  {
    ed_pubkey_hex: ALICE,
    x_pubkey_hex: 'x-a',
    display_name: 'Alice',
    paired_at: 1,
    last_studied_with: null,
  },
  {
    ed_pubkey_hex: BO,
    x_pubkey_hex: 'x-b',
    display_name: 'Bo',
    paired_at: 1,
    last_studied_with: null,
  },
]

function distraction(
  sessionId: string,
  sessionStart: number,
  offsetMin: number,
  reasoning: string,
  kind: 'ai_warning' | 'ai_alert' = 'ai_alert'
): AuditEventRecord {
  return {
    session_id: sessionId,
    ts: sessionStart + offsetMin * 60_000,
    who: ME,
    kind,
    detail: JSON.stringify({ severity: 'moderate', reasoning }),
    sig: `${sessionId}-${kind}-${offsetMin}`,
  }
}

// 0 sessions — the calm empty state (DESIGN-SYSTEM.md §10).
export const Empty: Story = {
  args: {
    summary: computeStats([], [], NOW, 'UTC'),
    insights: computeInsights([], []),
  },
}

// 1 session — a single bar, a one-day streak, one partner, one score. AI ran
// but logged no distractions, so focus insights shows the shared
// no-distractions line over a one-point trend.
const singleSession = [
  session({
    total_minutes: 25,
    started_at: NOW,
    score: 88,
    focused_pct: 0.88,
    peer_pubkeys: JSON.stringify([ALICE]),
  }),
]

export const SingleSession: Story = {
  args: {
    summary: computeStats(singleSession, friends, NOW, 'UTC'),
    insights: computeInsights(singleSession, []),
  },
}

// 30+ sessions — a busy month: a session most days (some days double),
// alternating partners, ~70% scored. Verifies the full chart + axis
// thinning at the production width, plus the populated focus-insights
// section (timing buckets, recurring reasons, focus trend line).
const busyMonthSessions = Array.from({ length: 38 }, (_, i) => {
  const daysBack = Math.floor(i / 1.4) // some days get two sessions
  const startedAt = NOW - daysBack * DAY
  const focused = i % 3 === 0 ? null : 0.6 + ((i * 5) % 30) / 100
  return session({
    id: `month-${i}`,
    total_minutes: 20 + ((i * 7) % 45),
    started_at: startedAt,
    score: i % 3 === 0 ? null : 70 + ((i * 5) % 30),
    focused_pct: focused,
    peer_pubkeys: JSON.stringify([i % 2 === 0 ? ALICE : BO]),
  })
})

const busyMonthAudit: AuditEventRecord[] = busyMonthSessions.flatMap((s, i) =>
  s.started_at == null
    ? []
    : [
        distraction(s.id, s.started_at, 5, 'scrolling social media'),
        ...(i % 2 === 0
          ? [distraction(s.id, s.started_at, 30, 'watching a video')]
          : []),
        ...(i % 5 === 0
          ? [distraction(s.id, s.started_at, 50, 'phone notifications')]
          : []),
      ]
)

export const PopulatedMonth: Story = {
  args: {
    summary: computeStats(busyMonthSessions, friends, NOW, 'UTC'),
    insights: computeInsights(busyMonthSessions, busyMonthAudit),
  },
}

// The dialogue box says what a figure counts while the cursor is on it.
export const ExplainsAFigure: Story = {
  args: PopulatedMonth.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.hover(canvas.getByText(strings.stats.streak.label))
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Days in a row with a session'
    )
  },
}

// A long name and a long reason wrap inside their column.
export const LongNames: Story = {
  args: {
    summary: computeStats(
      busyMonthSessions,
      [
        {
          ...friends[0],
          display_name: 'Alexandria Montgomery-Featherstonehaugh the Third',
        },
        friends[1],
      ],
      NOW,
      'UTC'
    ),
    insights: computeInsights(
      busyMonthSessions,
      busyMonthSessions.map((s, i) =>
        distraction(
          s.id,
          s.started_at ?? NOW,
          i,
          i % 2 === 0
            ? 'the window in front is a video streaming site and the lecture notes behind it have not moved for several minutes'
            : 'phone notifications'
        )
      )
    ),
  },
}

// R6 — most sessions are unscored: "Average" over 2 of 40 sessions. The
// score keeps "From 2 of 40 sessions" in view instead of letting "87"
// over-read.
export const SparselyScored: Story = {
  args: {
    summary: computeStats(
      Array.from({ length: 40 }, (_, i) =>
        session({
          id: `sparse-${i}`,
          total_minutes: 30,
          started_at: NOW - i * DAY,
          score: i < 2 ? 87 : null,
          peer_pubkeys: JSON.stringify([ALICE]),
        })
      ),
      friends,
      NOW,
      'UTC'
    ),
    insights: computeInsights([], []),
  },
}
