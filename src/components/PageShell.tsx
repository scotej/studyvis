import { type ComponentProps, type ReactNode, useEffect, useRef } from 'react'

import { focusFirstRow, OPEN_POPUP } from '@/components/cursor'
import { CursorHelp, CursorRows, CursorScope } from '@/components/CursorScope'
import { Sprite } from '@/components/Sprite'
import type { SpriteName } from '@/design/sprites'
import { tokens } from '@/design/tokens'
import { cn } from '@/lib/utils'

export type PageShellProps = {
  // Names the main landmark, when the sidebar title alone doesn't.
  ariaLabel?: string
  // Before the sidebar title: the way back.
  back?: ReactNode
  // The h1, in capitals at the top of the sidebar.
  name: string
  // Sections or places: SidebarItems in a <nav>.
  sidebar: ReactNode
  // The one main action, at the foot of the sidebar.
  sidebarAction?: ReactNode
  // Above the title, across the page: an invite, an update.
  banner?: ReactNode
  // The h2. Its id labels the section below.
  title: ReactNode
  titleAction?: ReactNode
  sectionLabel?: string
  // The dialogue box. `idle` shows until the cursor is on a row.
  help?: { idle: ReactNode; sprite: SpriteName }
  // Changing it starts the page over: unscrolled, with no cursor.
  pageKey?: string
  children: ReactNode
}

// The title, the rows and the dialogue box share one left and right edge. px-8
// is also the margin the cursor hangs in. The scrollbar's space is kept on all
// three, so nothing shifts when a tall page gets a classic scrollbar on Windows.
const GUTTER = 'px-8 [scrollbar-gutter:stable_both-edges]'

// The frame of a full page (DESIGN-SYSTEM.md §12): sidebar on the left, a title
// row, rows that scroll, and one dialogue box that stays put and explains the
// row with the cursor.
export function PageShell({
  ariaLabel,
  back,
  name,
  sidebar,
  sidebarAction,
  banner,
  title,
  titleAction,
  sectionLabel,
  help,
  pageKey,
  children,
}: PageShellProps) {
  const sidebarRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLElement>(null)

  // The first arrow key brings up the cursor, when the focus is on nothing (or on
  // whatever the page sits in, as Settings does over a session).
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      if (event.defaultPrevented || !pageRef.current) return
      const active = document.activeElement
      if (active && !active.contains(pageRef.current)) return
      if (active?.matches('[data-cursor-row], [data-cursor-row] *')) return
      if (document.querySelector(OPEN_POPUP)) return
      if (focusFirstRow(pageRef.current)) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Sections are on the left and rows on the right, so the arrow keys move
  // between them like a D-pad.
  function onSidebarKeyDown(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowRight' || event.defaultPrevented) return
    if (!(event.target as Element).matches('[data-sidebar-item]')) return
    if (focusFirstRow(pageRef.current)) event.preventDefault()
  }
  function focusOpenItem() {
    sidebarRef.current
      ?.querySelector<HTMLElement>('[data-sidebar-item][aria-current="page"]')
      ?.focus()
  }

  return (
    <main
      data-slot="page-shell"
      // h-full (not min-h-screen) so the page below actually bounds and
      // scrolls internally — min-h-screen let tall pages grow, scrolling the
      // title + sidebar away. The html/body/#root chain is height:100%, and
      // the custom-chrome shell sizes its scroll wrapper, so 100% resolves
      // correctly under both window styles.
      className="flex h-full bg-bg-base text-text-secondary"
      aria-label={ariaLabel}
    >
      <div
        ref={sidebarRef}
        onKeyDown={onSidebarKeyDown}
        className="flex w-(--sidebar-width) shrink-0 flex-col bg-bg-side px-4"
      >
        <header
          className={cn(
            'flex min-h-18 shrink-0 items-center gap-1',
            !back && 'pl-3.5'
          )}
        >
          {back}
          <h1 className="text-xl font-bold tracking-wide text-text-primary uppercase">
            {name}
          </h1>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto pb-4">{sidebar}</div>
        {sidebarAction ? (
          <div className="flex shrink-0 flex-col gap-2 pt-2 pb-6">
            {sidebarAction}
          </div>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {banner}
        <CursorScope key={pageKey}>
          <div className={cn('shrink-0 overflow-hidden', GUTTER)}>
            <header
              className="mx-auto flex min-h-18 w-full items-center justify-between gap-4"
              style={{ maxWidth: tokens.sizes.pageMaxWidth }}
            >
              <h2 className="truncate text-2xl font-bold tracking-tight text-text-primary">
                {title}
              </h2>
              {titleAction}
            </header>
          </div>
          <CursorRows
            ref={pageRef}
            aria-label={sectionLabel}
            onLeave={focusOpenItem}
            className={cn('min-h-0 flex-1 overflow-y-auto', GUTTER)}
          >
            <div
              className="mx-auto flex min-h-full w-full flex-col gap-5 pt-1 pb-4"
              style={{ maxWidth: tokens.sizes.pageMaxWidth }}
            >
              {children}
            </div>
          </CursorRows>
          {help ? (
            <div className={cn('shrink-0 overflow-hidden pt-3 pb-6', GUTTER)}>
              <div
                className="mx-auto w-full"
                style={{ maxWidth: tokens.sizes.pageMaxWidth }}
              >
                <CursorHelp idle={help.idle} sprite={help.sprite} />
              </div>
            </div>
          ) : null}
        </CursorScope>
      </div>
    </main>
  )
}

// A section or a place in the sidebar. Mark the open one with
// aria-current="page"; it is the only one with a fill.
export function SidebarItem({
  sprite,
  children,
  className,
  ...props
}: ComponentProps<'button'> & { sprite?: SpriteName }) {
  return (
    <button
      type="button"
      data-sidebar-item
      className={cn(
        'pixel-notch flex min-h-10 w-full items-center gap-3 pr-2 pl-3.5 text-left text-sm text-text-secondary outline-none [--cursor-x:3px] hover:bg-bg-surface hover:text-text-primary focus-visible:pixel-cursor focus-visible:text-text-primary aria-[current=page]:bg-bg-selection aria-[current=page]:font-semibold aria-[current=page]:text-accent-value aria-[current=page]:edge-border-selection',
        className
      )}
      {...props}
    >
      {sprite ? <Sprite name={sprite} /> : null}
      {children}
    </button>
  )
}
