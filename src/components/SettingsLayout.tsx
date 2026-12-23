import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { SearchIcon } from 'lucide-react'

import { OPEN_POPUP } from '@/components/cursor'
import { PageShell, SidebarItem } from '@/components/PageShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { SpriteName } from '@/design/sprites'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type SettingsCategoryDescriptor<TId extends string = string> = {
  id: TId
  label: string
  // The section's sprite, before its label and in the page's dialogue box.
  // Supplied by the container so this layout stays free of feature knowledge.
  sprite?: SpriteName
  // What the dialogue box says before the cursor is on a row.
  idle?: string
  // Optional group. The list stays flat; a gap opens above an item whenever its
  // group differs from the previous item's, so one array remains the single
  // source of order and grouping. The search also matches it.
  group?: string
  // Extra terms the nav search matches beyond the label + group — the
  // concepts a pane owns (e.g. 'theme', 'dark' for Appearance), so a setting
  // is findable by what it does, not just the pane's name. Supplied by the
  // container to keep this layout free of feature copy.
  keywords?: readonly string[]
}

export type SettingsLayoutProps<TId extends string = string> = {
  categories: ReadonlyArray<SettingsCategoryDescriptor<TId>>
  activeCategoryId: TId
  onCategorySelect: (id: TId) => void
  onClose?: () => void
  // Optional global content that belongs to the Settings main landmark but
  // sits above the bounded nav/content split. Home uses this for the pending
  // invite inbox so it cannot make the h-full Settings shell overflow as a
  // preceding sibling, and so its h2 follows Settings' h1 in document order.
  topContent?: ReactNode
  // Initial nav-search query. Initial only, like Settings' initialCategory —
  // lets a story exhibit the filtered / no-results states and leaves room to
  // deep-link a search later. Defaults to empty (the full list).
  initialQuery?: string
  children: ReactNode
}

// Matches when every whitespace-separated token of the query appears in the
// pane's label, group, or one of its keywords. Tokenised rather than one
// contiguous substring so natural multi-word queries like "window size"
// resolve — the tokens are free to land in different keywords.
function categoryMatches(
  category: SettingsCategoryDescriptor,
  query: string
): boolean {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystacks = [
    category.label.toLowerCase(),
    category.group?.toLowerCase() ?? '',
    ...(category.keywords ?? []).map((k) => k.toLowerCase()),
  ]
  return tokens.every((token) => haystacks.some((h) => h.includes(token)))
}

// Composed surface for the settings panel (DESIGN-SYSTEM.md §8.5): sections on
// the left, the open section's rows on the right, and one dialogue box under
// them that explains the row with the cursor. Pure props — no store or feature imports. Container lives in
// `src/features/settings/Settings.tsx`.
export function SettingsLayout<TId extends string = string>({
  categories,
  activeCategoryId,
  onCategorySelect,
  onClose,
  topContent,
  initialQuery = '',
  children,
}: SettingsLayoutProps<TId>) {
  const [query, setQuery] = useState(initialQuery)
  const trimmedQuery = query.trim()
  const filtered = useMemo(
    () => categories.filter((c) => categoryMatches(c, trimmedQuery)),
    [categories, trimmedQuery]
  )

  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const active = categories.find((c) => c.id === activeCategoryId)
  // Unique so aria-controls stays valid even if two rails ever coexist.
  const listId = useId()

  // Keyboard flow across the rail: type, ArrowDown into the list, arrow
  // through items, ArrowUp off the top back to the field. Focus moves over
  // the rendered buttons directly (they are the only nav items in the list),
  // so it always tracks the current filtered set with no index state to sync.
  function focusItem(index: number) {
    const items = listRef.current?.querySelectorAll<HTMLButtonElement>(
      'button[data-sidebar-item]'
    )
    if (!items || items.length === 0) return
    const clamped = Math.max(0, Math.min(index, items.length - 1))
    items[clamped]?.focus()
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusItem(0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (filtered.length > 0) onCategorySelect(filtered[0].id)
    } else if (event.key === 'Escape' && query !== '') {
      // Clear the query rather than letting Escape bubble up to close the
      // whole Settings overlay — a search in progress is the nearer thing to
      // dismiss. An empty field lets Escape through to close as before.
      event.preventDefault()
      event.stopPropagation()
      setQuery('')
    }
  }

  // `/` goes to the search from anywhere on the page, unless someone is typing
  // or a pop-up is open.
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== '/' || event.defaultPrevented) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = document.activeElement
      if (target?.matches('input, textarea, select, [contenteditable="true"]'))
        return
      if (document.querySelector(OPEN_POPUP)) return
      event.preventDefault()
      searchRef.current?.focus()
      searchRef.current?.select()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function handleItemKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusItem(index + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (index === 0) searchRef.current?.focus()
      else focusItem(index - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusItem(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusItem(filtered.length - 1)
    }
  }

  const activeLabel = activeCategoryLabel(categories, activeCategoryId)

  return (
    <PageShell
      ariaLabel={strings.settings.layoutAriaLabel}
      name={strings.settings.heading}
      back={
        onClose ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label={strings.settings.closeAriaLabel}
          >
            <span aria-hidden="true" className="pixel-chevron rotate-180" />
          </Button>
        ) : null
      }
      banner={topContent}
      title={activeLabel}
      sectionLabel={strings.settings.sectionAriaLabel(activeLabel)}
      help={{
        idle: active?.idle ?? strings.settings.dialogueIdle,
        sprite: active?.sprite ?? 'settings',
      }}
      pageKey={activeCategoryId}
      titleAction={
        <div className="relative w-64 shrink-0">
          <Input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder={strings.settings.search.placeholder}
            aria-label={strings.settings.search.ariaLabel}
            aria-keyshortcuts="/"
            // Only reference the list when it exists — the no-results branch
            // drops the <ul>, and a dangling aria-controls id is invalid.
            aria-controls={filtered.length > 0 ? listId : undefined}
            autoComplete="off"
            spellCheck={false}
            className="pr-9 pl-9.5"
          />
          {/* After the field: its stepped corners make it a layer of its own,
              which would cover an icon that came first. */}
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          {query !== '' ? (
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => {
                setQuery('')
                searchRef.current?.focus()
              }}
              aria-label={strings.settings.search.clearAriaLabel}
              className="absolute top-1/2 right-1 -translate-y-1/2"
            >
              <span aria-hidden="true" className="pixel-cross" />
            </Button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pixel-notch pointer-events-none absolute top-1/2 right-2.5 flex size-5 -translate-y-1/2 items-center justify-center font-sans text-2xs text-text-muted edge-border-default"
            >
              /
            </kbd>
          )}
        </div>
      }
      sidebar={
        <nav aria-label={strings.settings.navAriaLabel}>
          {/* Announce the result count as the query narrows. The no-results
              line below is its own polite status, so this count region stays
              out of the empty case to avoid announcing the same fact twice. */}
          {trimmedQuery !== '' && filtered.length > 0 ? (
            <p className="sr-only" role="status" aria-live="polite">
              {strings.settings.search.resultCount(filtered.length)}
            </p>
          ) : null}
          {filtered.length === 0 ? (
            <p
              role="status"
              aria-live="polite"
              className="px-3 py-2 text-sm text-text-muted"
            >
              {strings.settings.search.noResults}
            </p>
          ) : (
            <ul id={listId} ref={listRef} className="flex flex-col gap-0.5">
              {filtered.map((category, index) => {
                const newGroup =
                  index > 0 && filtered[index - 1].group !== category.group
                return (
                  <li key={category.id} className={cn(newGroup && 'pt-2.5')}>
                    <SidebarItem
                      sprite={category.sprite}
                      onClick={() => onCategorySelect(category.id)}
                      onKeyDown={(event) => handleItemKeyDown(event, index)}
                      aria-current={
                        category.id === activeCategoryId ? 'page' : undefined
                      }
                    >
                      {category.label}
                    </SidebarItem>
                  </li>
                )
              })}
            </ul>
          )}
        </nav>
      }
    >
      {children}
    </PageShell>
  )
}

function activeCategoryLabel<TId extends string>(
  categories: ReadonlyArray<SettingsCategoryDescriptor<TId>>,
  id: TId
): string {
  return (
    categories.find((c) => c.id === id)?.label ?? strings.settings.fallbackLabel
  )
}
