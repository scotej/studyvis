import { type KeyboardEvent, type ReactNode, useState } from 'react'
import { createPortal } from 'react-dom'

import { useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { cn } from '@/lib/utils'

export type DisclosureProps = {
  // Left side of the summary row.
  summary: ReactNode
  // What is inside in short, at the right edge, so that closed still tells you
  // something: "7 of 9 connected".
  value?: ReactNode
  // Shown in the dialogue box while the cursor is on the row, and under the
  // name when there is no dialogue box on the page.
  help?: string
  // Revealed content.
  children: ReactNode
  // Styles the <details> container.
  className?: string
  // Styles the <summary> row (padding, text) per host surface.
  summaryClassName?: string
  // Uncontrolled initial state. Storybook uses this to keep collapsed
  // content inside the axe-core gate.
  defaultOpen?: boolean
}

// Native default-collapsed disclosure shared by Settings → Network, the AI
// model guide and the browser companion. Native <details> keeps keyboard and
// screen-reader behavior for free; the chevron turns at once, per the
// DESIGN-SYSTEM §6 motion rules. On a page with a dialogue box the summary is
// one of the page's rows and takes the gold cursor.
export function Disclosure({
  summary,
  value,
  help,
  children,
  className,
  summaryClassName,
  defaultOpen = false,
}: DisclosureProps) {
  const { inScope, slot, rowProps } = useCursorRow()
  const [open, setOpen] = useState(defaultOpen)

  // The arrow keys put the focus on the name, which isn't a control. Pass its
  // Enter and Space on to the summary, and let right open and left close, like
  // a switch.
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const onName = event.target !== event.currentTarget
    const press = onName && (event.key === 'Enter' || event.key === ' ')
    const turn = event.key === (open ? 'ArrowLeft' : 'ArrowRight')
    if (!press && !(inScope && turn)) return
    event.preventDefault()
    event.currentTarget.click()
  }

  return (
    <details
      data-slot="disclosure"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className={cn('group/disclosure', className)}
    >
      <summary
        {...(inScope ? rowProps : undefined)}
        onKeyDown={onKeyDown}
        className={cn(
          'group/row flex cursor-pointer list-none items-center justify-between gap-5 text-text-primary',
          // In a list of rows the gold cursor on the name is the focus mark.
          inScope && 'outline-none',
          summaryClassName
        )}
      >
        <span className="flex min-w-0 flex-col">
          <span
            data-cursor-name={inScope ? '' : undefined}
            tabIndex={inScope ? -1 : undefined}
            className="outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:font-semibold"
          >
            {summary}
          </span>
          {help && !inScope ? (
            <span className="text-xs text-text-muted">{help}</span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-3 text-sm">
          {value}
          <span
            aria-hidden="true"
            className="pixel-chevron text-status-offline group-open/disclosure:rotate-90 group-hover/row:text-accent-value group-data-[current]/row:text-accent-value"
          />
        </span>
        {help && slot ? createPortal(<DialogueText text={help} />, slot) : null}
      </summary>
      {/* The arrow keys walk every row in the page, so in a list of rows the
          closed ones must not be there to find. */}
      {open || !inScope ? children : null}
    </details>
  )
}
