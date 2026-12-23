import { useCallback, useEffect, useState, type ReactNode } from 'react'

import {
  SettingsLayout,
  type SettingsCategoryDescriptor,
} from '@/components/SettingsLayout'
import type { PresenceMap } from '@/features/friends'
import { Recover, useIdentity } from '@/features/identity'
import { Report } from '@/features/session'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

import { AboutCategory } from './categories/AboutCategory'
import { AdvancedCategory } from './categories/AdvancedCategory'
import { AiCategory } from './categories/AiCategory'
import { AppearanceCategory } from './categories/AppearanceCategory'
import { FriendsCategory } from './categories/FriendsCategory'
import { IdentityCategory } from './categories/IdentityCategory'
import { NetworkCategory } from './categories/NetworkCategory'
import { NotificationsCategory } from './categories/NotificationsCategory'
import { SessionsCategory } from './categories/SessionsCategory'
import { ShortcutsCategory } from './categories/ShortcutsCategory'
import { StatsCategory } from './categories/StatsCategory'

export type SettingsCategoryId =
  | 'identity'
  | 'friends'
  | 'sessions'
  | 'stats'
  | 'appearance'
  | 'notifications'
  | 'shortcuts'
  | 'ai'
  | 'network'
  | 'advanced'
  | 'about'

// Compile-time guard: every SettingsCategoryId must own a keyword bucket, so a
// new pane without one fails `tsc` here rather than silently searching nothing.
const searchKeywords: Record<SettingsCategoryId, readonly string[]> =
  strings.settings.searchKeywords

const CATEGORIES: ReadonlyArray<
  SettingsCategoryDescriptor<SettingsCategoryId>
> = [
  {
    id: 'identity',
    sprite: 'identity',
    label: strings.settings.nav.identity,
    group: strings.settings.navGroups.you,
    keywords: searchKeywords.identity,
  },
  {
    id: 'friends',
    sprite: 'friends',
    label: strings.settings.nav.friends,
    group: strings.settings.navGroups.you,
    keywords: searchKeywords.friends,
  },
  {
    id: 'sessions',
    sprite: 'sessions',
    label: strings.settings.nav.sessions,
    group: strings.settings.navGroups.study,
    keywords: searchKeywords.sessions,
  },
  {
    id: 'stats',
    sprite: 'stats',
    idle: strings.settings.dialogueIdleStats,
    label: strings.settings.nav.stats,
    group: strings.settings.navGroups.study,
    keywords: searchKeywords.stats,
  },
  {
    id: 'ai',
    sprite: 'ai',
    label: strings.settings.nav.ai,
    group: strings.settings.navGroups.study,
    keywords: searchKeywords.ai,
  },
  {
    id: 'appearance',
    sprite: 'appearance',
    label: strings.settings.nav.appearance,
    group: strings.settings.navGroups.app,
    keywords: searchKeywords.appearance,
  },
  {
    id: 'notifications',
    sprite: 'notifications',
    label: strings.settings.nav.notifications,
    group: strings.settings.navGroups.app,
    keywords: searchKeywords.notifications,
  },
  {
    id: 'shortcuts',
    sprite: 'shortcuts',
    label: strings.settings.nav.shortcuts,
    group: strings.settings.navGroups.app,
    keywords: searchKeywords.shortcuts,
  },
  {
    id: 'network',
    sprite: 'network',
    label: strings.settings.nav.network,
    group: strings.settings.navGroups.system,
    keywords: searchKeywords.network,
  },
  {
    id: 'advanced',
    sprite: 'advanced',
    label: strings.settings.nav.advanced,
    group: strings.settings.navGroups.system,
    keywords: searchKeywords.advanced,
  },
  {
    id: 'about',
    sprite: 'about',
    label: strings.settings.nav.about,
    group: strings.settings.navGroups.system,
    keywords: searchKeywords.about,
  },
]

export type SettingsProps = {
  onClose?: () => void
  // Global content rendered inside SettingsLayout, after its h1 and before the
  // bounded rail/content row. Used by Home's pending-invite inbox.
  topContent?: ReactNode
  // #47 B2 — deep-link the initial pane (e.g. the in-session AI error toasts
  // open straight to 'ai'). Initial only: later prop changes don't re-route
  // an open Settings the user is navigating.
  initialCategory?: SettingsCategoryId
  // #101 — the live presence map, owned by Home. Settings → Friends is the
  // only consumer; it stays optional so a host without a subscription (or
  // Storybook) renders the pane without a Status it cannot back up.
  presence?: PresenceMap
}

// Container: owns the active-category state and subscribes the settings
// store. Each category sub-component reads what it needs.
export function Settings({
  onClose,
  topContent,
  initialCategory,
  presence,
}: SettingsProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<SettingsCategoryId>(
    initialCategory ?? 'identity'
  )
  // A re-opened report must replace the settings shell entirely — rendering it
  // inside SettingsLayout would nest a second <main> landmark and squeeze the
  // report into the content column. Lift the selection here and branch above
  // the layout, mirroring Home.tsx's fresh-session-end mount.
  const [openSessionId, setOpenSessionId] = useState<string | null>(null)
  const [returnFocusSessionId, setReturnFocusSessionId] = useState<
    string | null
  >(null)
  // D4 — "Restore a different identity" mounts the full-screen Recover flow.
  // Lifted here (not inside IdentityCategory) for the same landmark reason as
  // the report: OnboardingStep renders its own <main>, so it must replace the
  // settings shell rather than nest inside it.
  const [restoringIdentity, setRestoringIdentity] = useState(false)
  const { identity, actions } = useIdentity()
  const hydrate = useSettingsStore((s) => s.hydrate)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  const openHistoricalReport = useCallback((sessionId: string) => {
    setReturnFocusSessionId(sessionId)
    setOpenSessionId(sessionId)
  }, [])

  const closeHistoricalReport = useCallback(() => {
    setOpenSessionId(null)
  }, [])

  const restoreHistoricalReportFocus = useCallback(() => {
    setReturnFocusSessionId(null)
  }, [])

  const selectCategory = useCallback((categoryId: SettingsCategoryId) => {
    // A user navigation is more recent intent than a pending report-return
    // focus handoff (which can otherwise complete after SQLite responds).
    setReturnFocusSessionId(null)
    setActiveCategoryId(categoryId)
  }, [])

  if (restoringIdentity) {
    return (
      <Recover
        identityExists
        currentFingerprint={identity?.mnemonic_fingerprint}
        recover={actions.recover}
        onBack={() => setRestoringIdentity(false)}
        onRecovered={() => setRestoringIdentity(false)}
      />
    )
  }

  if (openSessionId) {
    return (
      <Report
        sessionId={openSessionId}
        onClose={closeHistoricalReport}
        closeLabel={strings.settings.sessions.review.backCta}
        autoFocusClose
        topContent={topContent}
      />
    )
  }

  return (
    <SettingsLayout
      categories={CATEGORIES}
      activeCategoryId={activeCategoryId}
      onCategorySelect={selectCategory}
      onClose={onClose}
      topContent={topContent}
    >
      {activeCategoryId === 'identity' ? (
        <IdentityCategory
          onRestoreIdentity={() => setRestoringIdentity(true)}
        />
      ) : null}
      {activeCategoryId === 'friends' ? (
        <FriendsCategory presence={presence} />
      ) : null}
      {activeCategoryId === 'sessions' ? (
        <SessionsCategory
          onOpenSession={openHistoricalReport}
          focusSessionId={returnFocusSessionId}
          onFocusRestored={restoreHistoricalReportFocus}
        />
      ) : null}
      {activeCategoryId === 'stats' ? <StatsCategory /> : null}
      {activeCategoryId === 'appearance' ? <AppearanceCategory /> : null}
      {activeCategoryId === 'notifications' ? <NotificationsCategory /> : null}
      {activeCategoryId === 'shortcuts' ? <ShortcutsCategory /> : null}
      {activeCategoryId === 'ai' ? <AiCategory /> : null}
      {activeCategoryId === 'network' ? <NetworkCategory /> : null}
      {activeCategoryId === 'advanced' ? <AdvancedCategory /> : null}
      {activeCategoryId === 'about' ? <AboutCategory /> : null}
    </SettingsLayout>
  )
}
