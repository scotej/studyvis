import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { cn } from '@/lib/utils'

export type FigureProps = {
  value: string
  unit?: string
  label: string
  // What the number counts. It shows in the dialogue box while the cursor is
  // on the figure, and under the label when there is no dialogue box.
  help?: string
  // Something to know before believing the number, so it stays in view.
  note?: ReactNode
  size?: 'default' | 'lg'
}

// A number to take in at a glance, over its plain name. Nobody can change it,
// so it is never blue (DESIGN-SYSTEM.md §7 rule 8).
export function Figure({
  value,
  unit,
  label,
  help,
  note,
  size = 'default',
}: FigureProps) {
  const { inScope, slot, rowProps } = useCursorRow()
  return (
    <div
      {...(help ? rowProps : undefined)}
      data-slot="figure"
      className="group/row flex min-w-0 flex-col items-start gap-1"
    >
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span
          className={cn(
            'leading-none font-bold tracking-tight text-text-primary tabular-nums',
            size === 'lg' ? 'text-3xl' : 'text-2xl'
          )}
        >
          {value}
        </span>
        {unit ? <span className="text-sm text-text-muted">{unit}</span> : null}
      </span>
      {help ? (
        <button
          type="button"
          data-cursor-name
          className="text-left text-sm font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:font-semibold"
        >
          {label}
        </button>
      ) : (
        <span className="text-sm font-medium text-text-primary">{label}</span>
      )}
      {note ? <span className="text-xs text-text-muted">{note}</span> : null}
      {help && !inScope ? (
        <span className="text-xs text-text-muted">{help}</span>
      ) : null}
      {help && slot ? createPortal(<DialogueText text={help} />, slot) : null}
    </div>
  )
}
