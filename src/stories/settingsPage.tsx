import { type ReactNode, useState } from 'react'

import {
  SettingsLayout,
  type SettingsCategoryDescriptor,
} from '@/components/SettingsLayout'
import { strings } from '@/strings'

// Settings as it ships, around one page of a story: the sidebar, the search
// and the dialogue box that explains the row with the cursor. The list mirrors
// src/features/settings/Settings.tsx, so the sidebar has its real height.

const { nav, navGroups, searchKeywords } = strings.settings

export type SettingsPageId = keyof typeof nav

const GROUPS = [
  [navGroups.you, ['identity', 'friends']],
  [navGroups.study, ['sessions', 'stats', 'ai']],
  [navGroups.app, ['appearance', 'notifications', 'shortcuts']],
  [navGroups.system, ['network', 'advanced', 'about']],
] as const satisfies ReadonlyArray<readonly [string, readonly SettingsPageId[]]>

const PAGES: ReadonlyArray<SettingsCategoryDescriptor<SettingsPageId>> =
  GROUPS.flatMap(([group, ids]) =>
    ids.map((id) => ({
      id,
      sprite: id,
      label: nav[id],
      group,
      keywords: searchKeywords[id],
    }))
  )

export function SettingsPage({
  page,
  initialQuery,
  closable = true,
  children,
}: {
  page: SettingsPageId
  initialQuery?: string
  closable?: boolean
  // A function gets the open section, for a story that lets you change it.
  children: ReactNode | ((active: SettingsPageId) => ReactNode)
}) {
  const [active, setActive] = useState(page)
  return (
    <SettingsLayout
      categories={PAGES}
      activeCategoryId={active}
      onCategorySelect={setActive}
      onClose={closable ? () => {} : undefined}
      initialQuery={initialQuery}
    >
      {typeof children === 'function' ? children(active) : children}
    </SettingsLayout>
  )
}
