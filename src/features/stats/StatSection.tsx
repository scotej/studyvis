import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'

export type StatSectionProps = {
  title: string
  // What the picture under the title shows. The dialogue box says it while the
  // cursor is here; without a dialogue box it goes under the title.
  help: string
  // What the pointer is on, such as one day. It leads in the dialogue box.
  pointed?: string | null
  // At the right end of the title: the picture in words.
  aside?: ReactNode
  // h3 for a section of the page, h4 for a part of one.
  level?: 3 | 4
  // A table's rows take the cursor themselves, so only its title does here.
  ownsRows?: boolean
  children: ReactNode
}

// A titled chart or table on the Stats page. The title is the row the cursor
// lands on, and pointing at the chart moves it there too.
export function StatSection({
  title,
  help,
  pointed,
  aside,
  level = 3,
  ownsRows = false,
  children,
}: StatSectionProps) {
  const { inScope, slot, rowProps } = useCursorRow()
  const { onPointerMove, onPointerDown, onFocusCapture } = rowProps
  const Heading = level === 3 ? 'h3' : 'h4'
  return (
    <div data-slot="stat-section" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div
          {...rowProps}
          className="group/row flex items-baseline justify-between gap-5"
        >
          <Heading
            className={
              level === 3
                ? 'text-lg font-bold text-text-primary'
                : 'text-base font-semibold text-text-primary'
            }
          >
            <button
              type="button"
              data-cursor-name
              className="text-left outline-none group-data-[current]/row:pixel-cursor"
            >
              {title}
            </button>
          </Heading>
          {aside ? (
            <span className="shrink-0 text-xs text-text-muted">{aside}</span>
          ) : null}
        </div>
        {inScope ? null : <p className="text-xs text-text-muted">{help}</p>}
      </div>
      {/* Not a cursor row: arrow keys inside a chart belong to the chart. */}
      <div
        {...(ownsRows
          ? undefined
          : { onPointerMove, onPointerDown, onFocusCapture })}
      >
        {children}
      </div>
      {slot
        ? createPortal(
            pointed ? (
              <DialogueText text={pointed} detail={help} />
            ) : (
              <DialogueText text={help} />
            ),
            slot
          )
        : null}
    </div>
  )
}

// The words beside the bar or point under the mouse.
export function ChartTooltip({
  title,
  value,
}: {
  title: string
  value: string
}) {
  return (
    <div className="pixel-notch bg-bg-raised px-3 py-2 text-xs edge-border-strong">
      <div className="font-medium text-text-primary">{title}</div>
      <div className="text-text-secondary tabular-nums">{value}</div>
    </div>
  )
}
