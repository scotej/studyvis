import { lazy, Suspense } from 'react'

import { SettingsSection } from '@/components/SettingsRow'
import { StatsSkeleton } from '@/features/stats/StatsSkeleton'
import { strings } from '@/strings'

// Dashboard statically pulls recharts (the study-minutes chart plus
// FocusInsights) — a large vendor dep that no launch path renders. Lazy-load
// it so recharts lands in its own chunk fetched only when the Stats pane
// opens, keeping it out of the cold-start bundle.
const Dashboard = lazy(() =>
  import('@/features/stats/Dashboard').then((m) => ({ default: m.Dashboard }))
)

// Thin category wrapper, same shape as SessionsCategory → Report: the
// feature owns the data shell + render; the category just mounts it. The
// fallback is the skeleton the Dashboard itself loads with, so nothing moves
// when the chunk arrives.
export function StatsCategory() {
  return (
    <Suspense
      fallback={
        <SettingsSection heading={strings.stats.heading} hideHeading>
          <StatsSkeleton />
        </SettingsSection>
      }
    >
      <Dashboard />
    </Suspense>
  )
}
