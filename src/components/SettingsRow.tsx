import { type ReactNode, type Ref, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { hasTabStop, onRowClick, useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { cn } from '@/lib/utils'

export type SettingsRowProps = {
  label: ReactNode
  // What the setting does. It shows in the dialogue box while the cursor is on
  // the row, and under the name when there is no dialogue box on the page.
  help?: ReactNode
  // Something that must stay in view whatever the cursor is on: an error, a
  // live status, a consequence for privacy. Not a description.
  note?: ReactNode
  // A small tag beside the name, such as a cost.
  badge?: ReactNode
  control?: ReactNode
  // Stack the control under the label instead of placing it to the right.
  // Used for multi-line controls where the inline layout would be cramped.
  stack?: boolean
  className?: string
  // Disables pointer events on the control slot while keeping explanatory
  // text readable. Used for informational rows such as the
  // Settings → Identity "Recovery phrase" note.
  disabled?: boolean
}

// The height and padding of a row. Rows have no box, stripe or dividing line:
// space and the cursor hold them together (DESIGN-SYSTEM.md §7). Exported so
// that children which aren't rows (disclosures, skeletons) keep the rhythm.
export const settingsRowChrome = 'min-h-12.5 py-1.5'

// Pure presentational row (DESIGN-SYSTEM.md §4): a name on the left and its
// control on the right. A click anywhere on it works the control.
export function SettingsRow({
  label,
  help,
  note,
  badge,
  control,
  stack = false,
  className,
  disabled = false,
}: SettingsRowProps) {
  const { inScope, slot, rowProps } = useCursorRow()
  const nameRef = useRef<HTMLSpanElement>(null)
  // The control is the tab stop. The name takes focus from the arrow keys, and is
  // a stop of its own only when there is nothing else here to focus: no control,
  // or one that is disabled or just a value. Only the DOM knows which.
  useEffect(() => {
    const name = nameRef.current
    if (!name) return
    const explains = inScope && Boolean(help)
    name.tabIndex = explains && !hasTabStop(name) ? 0 : -1
  })
  return (
    <div
      data-slot="settings-row"
      data-disabled={disabled || undefined}
      {...rowProps}
      onClick={onRowClick}
      className={cn(
        'group/row flex cursor-default has-[[data-stepper-next]]:cursor-pointer has-[[role=switch]]:cursor-pointer',
        settingsRowChrome,
        stack
          ? 'flex-col justify-center gap-2 py-3'
          : 'flex-row items-center justify-between gap-5',
        className
      )}
    >
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* Not a button: the control beside it has the role and the state, and
              a second one with the same name would only repeat it. */}
          <span
            ref={nameRef}
            data-cursor-name
            tabIndex={-1}
            className="flex min-h-8 cursor-[inherit] items-center text-base leading-snug font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:font-semibold"
          >
            {label}
          </span>
          {badge}
        </div>
        {note ? (
          // break-words: several panes surface raw backend errors here
          // (autostart, sidecar, session history), and those routinely embed
          // unbreakable tokens — absolute paths, registry keys, URLs. Without
          // a wrap guard one long token widens the row past the content
          // column and puts a horizontal scrollbar on the whole pane.
          <div className="pb-1 text-xs break-words text-text-muted">{note}</div>
        ) : null}
        {help && !inScope ? (
          <div className="pb-1 text-xs break-words text-text-muted">{help}</div>
        ) : null}
      </div>
      {control ? (
        <div
          data-slot="settings-row-control"
          className={cn(
            stack ? 'self-stretch' : 'shrink-0',
            disabled && 'pointer-events-none'
          )}
        >
          {control}
        </div>
      ) : null}
      {slot ? createPortal(<DialogueText text={help ?? label} />, slot) : null}
    </div>
  )
}

export function SettingsSection({
  heading,
  children,
  headingRef,
  hideHeading = false,
}: {
  heading: ReactNode
  children: ReactNode
  // A route that swaps this section out can restore focus here when its
  // original control no longer exists (for example, a deleted session).
  // Keeping the heading out of the tab order preserves normal navigation.
  headingRef?: Ref<HTMLHeadingElement>
  // For the first section of a page whose title already says the same thing.
  hideHeading?: boolean
}) {
  return (
    <section className="flex flex-col">
      <h3
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className={
          hideHeading
            ? 'sr-only'
            : 'mb-1 text-xs font-semibold text-accent-value'
        }
      >
        {heading}
      </h3>
      <div className="flex flex-col">{children}</div>
    </section>
  )
}
