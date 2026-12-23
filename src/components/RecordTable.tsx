import { type ComponentProps, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { cn } from '@/lib/utils'

export type RecordColumn = {
  label: string
  // Numbers line up on the right.
  numeric?: boolean
}

// Records to compare (DESIGN-SYSTEM.md §7 rule 9): headings, shaded rows and
// numbers aligned right. The rows go in one or more RecordGroups.
export function RecordTable({
  columns,
  stickyHead = false,
  children,
  ...props
}: ComponentProps<'table'> & {
  columns: readonly RecordColumn[]
  // Keeps the headings in view inside a scrolling area.
  stickyHead?: boolean
}) {
  return (
    <table
      data-slot="record-table"
      className="w-full border-separate border-spacing-0 text-sm"
      {...props}
    >
      <thead>
        <tr>
          {columns.map(({ label, numeric }) => (
            <th
              key={label}
              scope="col"
              className={cn(
                'h-8 bg-bg-head px-3 text-xs font-semibold whitespace-nowrap text-text-secondary',
                numeric ? 'text-right' : 'text-left',
                stickyHead && 'sticky top-0 z-10'
              )}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      {children}
    </table>
  )
}

export function RecordGroup({
  title,
  columnCount,
  children,
}: {
  // Whose rows these are. It stays under the headings while they scroll.
  title?: string
  columnCount?: number
  children: ReactNode
}) {
  return (
    <tbody>
      {title ? (
        <tr>
          <th
            scope="rowgroup"
            colSpan={columnCount}
            className="sticky top-8 z-10 bg-bg-base px-3 pt-3 pb-1.5 text-left text-sm font-bold text-text-primary"
          >
            {title}
          </th>
        </tr>
      ) : null}
      {children}
    </tbody>
  )
}

export function RecordRow({
  name,
  help,
  children,
  className,
  ...props
}: Omit<ComponentProps<'tr'>, 'name'> & {
  // The first cell. The cursor hangs in the margin beside it.
  name: ReactNode
  // Shown in the dialogue box while the cursor is on the row.
  help?: string
}) {
  const { slot, rowProps } = useCursorRow()
  return (
    <tr
      data-slot="record-row"
      {...rowProps}
      className={cn('group/row scroll-mt-18 even:bg-bg-band', className)}
      {...props}
    >
      <th
        scope="row"
        data-cursor-name
        tabIndex={-1}
        className="px-3 py-2.5 text-left align-top font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor"
      >
        {name}
        {help && slot ? createPortal(<DialogueText text={help} />, slot) : null}
      </th>
      {children}
    </tr>
  )
}

export function RecordCell({
  numeric = false,
  share,
  className,
  children,
  ...props
}: ComponentProps<'td'> & {
  numeric?: boolean
  // 0 to 1. Draws the number as a bar too, so that the space between a name
  // and its number says something.
  share?: number
}) {
  const bar = share !== undefined
  return (
    <td
      className={cn(
        'px-3 py-2.5 align-top text-text-primary',
        numeric && 'text-right whitespace-nowrap tabular-nums',
        bar && 'w-1/2',
        className
      )}
      {...props}
    >
      {bar ? (
        <span className="flex items-center gap-4">
          <span aria-hidden="true" className="h-1.5 flex-1 bg-border-subtle">
            <span
              className="block h-full bg-accent-default"
              style={{ width: `${share * 100}%` }}
            />
          </span>
          <span className="min-w-8">{children}</span>
        </span>
      ) : (
        children
      )}
    </td>
  )
}
