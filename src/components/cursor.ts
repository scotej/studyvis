import { createContext, useContext, useEffect, useId, useMemo } from 'react'

// The gold cursor (DESIGN-SYSTEM.md §4). One scope has one cursor, and the
// mouse and the keyboard move the same one. CursorScope owns the state;
// SettingsRow and any other row read it through useCursorRow.
export type CursorScopeValue = {
  currentId: string | null
  moveTo: (id: string) => void
  release: (id: string) => void
  // The dialogue box. The row with the cursor portals its explanation here, so
  // the words stay live without the scope having to hold them.
  slot: HTMLElement | null
  setSlot: (node: HTMLElement | null) => void
  // The same for a page that has its own words for the box before there is a
  // cursor (CursorIdle), such as an empty list.
  idleSlot: HTMLElement | null
  setIdleSlot: (node: HTMLElement | null) => void
  hasIdle: boolean
  setHasIdle: (has: boolean) => void
}

export const CursorScopeContext = createContext<CursorScopeValue | null>(null)

export function useCursorRow() {
  const scope = useContext(CursorScopeContext)
  const id = useId()
  const release = scope?.release
  const moveTo = scope?.moveTo

  useEffect(() => {
    if (!release) return
    return () => release(id)
  }, [release, id])

  const rowProps = useMemo(() => {
    const point = moveTo ? () => moveTo(id) : undefined
    return {
      'data-cursor-row': '',
      onPointerMove: moveTo
        ? (event: React.PointerEvent<HTMLElement>) => {
            if (!mouseMoved(event)) return
            moveTo(id)
            bringFocus(event.currentTarget)
          }
        : undefined,
      onPointerDown: point,
      onFocusCapture: point,
    }
  }, [moveTo, id])

  const current = scope !== null && scope.currentId === id
  return {
    inScope: scope !== null,
    current,
    slot: current ? scope.slot : null,
    rowProps: { ...rowProps, 'data-current': current ? '' : undefined },
  }
}

const NAME = '[data-cursor-name]'
const SIDEBAR_ITEM = '[data-sidebar-item]'
const ROW = '[data-cursor-row]'
// Something open over the page, which has the keys until it closes.
export const OPEN_POPUP =
  ':is([role="dialog"], [role="menu"])[data-state="open"]'
const SWITCH = '[role="switch"]:not(:disabled)'
// An unchecked radio is left out of the buttons: in a Stepper it is invisible,
// and the focus must land on the choice you can see.
const CONTROL =
  'input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [role="slider"], [role="radio"][aria-checked="true"], button:not(:disabled):not([role="radio"]):not([aria-hidden="true"]):not([data-cursor-name]), a[href]'
const INTERACTIVE =
  'a, button, input, textarea, select, label, summary, [role="switch"], [role="slider"], [role="radio"], [role="dialog"]'

// Scrolling by keyboard slides rows under a mouse that is lying still, and
// browsers report that as a move. Only a real one may take the cursor.
let lastX = NaN
let lastY = NaN
function mouseMoved(event: React.PointerEvent): boolean {
  // A test's own event has no real position to compare.
  if (!event.isTrusted) return true
  const moved = event.clientX !== lastX || event.clientY !== lastY
  lastX = event.clientX
  lastY = event.clientY
  return moved && event.buttons === 0
}

// The mouse and the keyboard share one cursor. If the keyboard's focus is in
// another row or in the sidebar, it follows the mouse; otherwise Enter would work
// a row other than the marked one. Never out of a field someone is typing in, or
// a shortcut that is being recorded.
function bringFocus(row: HTMLElement): void {
  const active = document.activeElement
  if (!active?.matches(`${ROW} *, ${SIDEBAR_ITEM}`) || row.contains(active))
    return
  if (active.matches('input, textarea, select, [data-state="armed"]')) return
  row.querySelector<HTMLElement>(NAME)?.focus({ preventScroll: true })
}

// A click anywhere on a row works its control: flip the switch, take the next
// choice, or go to the field. A plain button only gets the focus, so a stray
// click on "Delete history" never deletes anything.
export function workRow(row: HTMLElement): void {
  const direct =
    row.querySelector<HTMLElement>(SWITCH) ??
    row.querySelector<HTMLElement>('[data-stepper-next]:not(:disabled)')
  if (direct) direct.click()
  else row.querySelector<HTMLElement>(CONTROL)?.focus()
}

export function onRowClick(event: React.MouseEvent<HTMLElement>): void {
  const target = event.target as Element
  const hit = target.closest(INTERACTIVE)
  // A portal's clicks bubble through React too; they are not on this row.
  if (!event.currentTarget.contains(target)) return
  if (hit && !hit.matches(NAME) && event.currentTarget.contains(hit)) return
  // Dragging over text to copy it is not a click on the row.
  if (window.getSelection()?.toString()) return
  const row = event.currentTarget
  workRow(row)
  // The arrow keys go on from here.
  if (!row.contains(document.activeElement))
    row.querySelector<HTMLElement>(NAME)?.focus({ preventScroll: true })
}

export function hasTabStop(name: Element): boolean {
  const row = name.closest(ROW)
  return [...(row?.querySelectorAll<HTMLElement>(CONTROL) ?? [])].some(
    (control) => control.tabIndex >= 0
  )
}

function focusName(row: Element | undefined): boolean {
  const name = row?.querySelector<HTMLElement>(NAME)
  if (!name) return false
  name.focus({ preventScroll: true })
  row?.scrollIntoView({ block: 'nearest' })
  return true
}

export function focusFirstRow(list: Element | null): boolean {
  const current = list?.querySelector(`${ROW}[data-current]`)
  return focusName(current ?? list?.querySelector(ROW) ?? undefined)
}

// The closest row in a direction. Rows can sit side by side, as the figures on
// the Stats page do.
function rowTowards(
  list: Element,
  row: Element,
  key: string
): Element | undefined {
  const vertical = key === 'ArrowUp' || key === 'ArrowDown'
  const sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
  const from = row.getBoundingClientRect()
  return [...list.querySelectorAll(ROW)]
    .filter((other) => other.getClientRects().length > 0)
    .map((other) => {
      const box = other.getBoundingClientRect()
      const down = box.top - from.top
      const right = box.left - from.left
      return {
        other,
        ahead: sign * (vertical ? down : right),
        aside: Math.abs(vertical ? right : down),
      }
    })
    .filter(({ ahead, aside }) => ahead > 4 && (vertical || aside < 4))
    .sort((a, b) => a.ahead - b.ahead || a.aside - b.aside)[0]?.other
}

// The arrow keys work like a D-pad: up and down move between rows, left and
// right change the one you are on. Enter and Space work it. Text fields, sliders
// and radio groups keep their own keys. Returns true when the key was used.
export function moveCursor(
  event: React.KeyboardEvent<HTMLElement>,
  onLeave?: () => void
): boolean {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey)
    return false
  const target = event.target as HTMLElement
  if (!event.currentTarget.contains(target)) return false
  if (target.matches('input, textarea, select, [role="slider"]')) return false
  const row = target.closest<HTMLElement>(ROW)
  if (!row) return false

  const next = () => rowTowards(event.currentTarget, row, event.key)
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    return focusName(next())

  const onName = target.matches(NAME)
  if (event.key === 'Enter' || event.key === ' ') {
    // A name that is a button of its own answers these by itself.
    if (!onName || target.matches('button, a')) return false
    workRow(row)
    return true
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false
  const right = event.key === 'ArrowRight'
  const onSwitch = target.matches(SWITCH)
  if (!onName && !onSwitch) return !right && focusName(row)

  // A switch moves with the key: left is off, right is on.
  const toggle = onSwitch ? target : row.querySelector<HTMLElement>(SWITCH)
  if (toggle) {
    if (right !== (toggle.getAttribute('aria-checked') === 'true')) {
      toggle.click()
      return true
    }
    if (onSwitch) return !right && focusName(row)
  } else {
    const control = row.querySelector<HTMLElement>(CONTROL)
    if (right && control) {
      control.focus()
      return true
    }
  }
  if (focusName(next())) return true
  if (!right && onLeave) {
    onLeave()
    return true
  }
  return false
}
