import { type KeyboardEvent, type ReactNode } from 'react'
import { PlusIcon } from 'lucide-react'

import { PageShell, SidebarItem } from '@/components/PageShell'
import { Button } from '@/components/ui/button'
import type { SettingsCategoryId } from '@/features/settings'
import { strings } from '@/strings'

export type HomeShellProps = {
  // No friends yet. The page then asks for the first one itself, so the sidebar
  // drops its button: one main action, in one place, at a time.
  empty: boolean
  // Above the title: a staged update, invites that are waiting.
  banner?: ReactNode
  // At the foot of the sidebar, under the main action.
  footer?: ReactNode
  onAddFriend: () => void
  // Settings at a section, or at its default one.
  onOpenSettings: (category?: SettingsCategoryId) => void
  children: ReactNode
}

// The frame of Home (DESIGN-SYSTEM.md §8.2). Friends is the only page of its
// own; Sessions and Stats are sections of Settings, so they open there.
export function HomeShell({
  empty,
  banner,
  footer,
  onAddFriend,
  onOpenSettings,
  children,
}: HomeShellProps) {
  const copy = strings.friends.list
  return (
    <PageShell
      name={strings.app.homeSrHeading}
      banner={banner}
      title={copy.heading}
      sectionLabel={copy.heading}
      help={{
        idle: empty ? copy.empty : copy.dialogueIdle,
        sprite: 'friends',
      }}
      sidebar={
        <nav aria-label={copy.navAriaLabel} onKeyDown={moveBetweenItems}>
          <ul className="flex flex-col gap-0.5">
            <li>
              <SidebarItem sprite="friends" aria-current="page">
                {copy.heading}
              </SidebarItem>
            </li>
            <li>
              <SidebarItem
                sprite="sessions"
                onClick={() => onOpenSettings('sessions')}
              >
                {strings.settings.nav.sessions}
              </SidebarItem>
            </li>
            <li>
              <SidebarItem
                sprite="stats"
                onClick={() => onOpenSettings('stats')}
              >
                {strings.settings.nav.stats}
              </SidebarItem>
            </li>
            <li>
              <SidebarItem
                sprite="settings"
                onClick={() => onOpenSettings()}
                aria-label={strings.settings.openAriaLabel}
              >
                {strings.settings.heading}
              </SidebarItem>
            </li>
          </ul>
        </nav>
      }
      sidebarAction={
        empty && !footer ? null : (
          <>
            {empty ? null : (
              <Button onClick={onAddFriend}>
                <PlusIcon /> {copy.addCta}
              </Button>
            )}
            {footer}
          </>
        )
      }
    >
      {children}
    </PageShell>
  )
}

// Up and down between the places, as in the sidebar of Settings. PageShell adds
// left and right.
function moveBetweenItems(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  const items = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[data-sidebar-item]'),
  ]
  const from = items.indexOf(event.target as HTMLElement)
  if (from === -1) return
  event.preventDefault()
  items[from + (event.key === 'ArrowUp' ? -1 : 1)]?.focus()
}
