// "What model should I pick?" — the in-app guide referenced from the
// picker and from Settings → AI. Renders the ARCHITECTURE.md §8 table plus
// the user's measured speeds when available.

import { useId, useState } from 'react'
import { createPortal } from 'react-dom'

import { useCursorRow } from '@/components/cursor'
import { DialogueText } from '@/components/DialogueBox'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import {
  SUPPORTED_MODELS,
  getModelUnavailableReason,
  totalDownloadBytes,
  tierLabel,
} from './models'
import type { ModelRecord } from './modelStore'
import { isBenchmarkStale } from './benchmark'

export type ModelGuideProps = {
  records: Record<string, ModelRecord>
  className?: string
  // Storybook opens one instance so the table markup stays inside the
  // axe-core gate (a closed table isn't in the document).
  defaultOpen?: boolean
}

function formatGB(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}

function formatMeasured(record: ModelRecord | undefined): string {
  if (!record?.benchmark || isBenchmarkStale(record.benchmark)) return '—'
  return strings.ai.guide.measured(record.benchmark.p95Sec)
}

// The rows above it already carry each model's size, memory and speed, so the
// full table (every quantization, license and the advice) stays behind a row
// instead of repeating them on every visit. It opens in place and not in a
// pop-up, because the models it compares are the ones right above.
export function ModelGuide({
  records,
  className,
  defaultOpen = false,
}: ModelGuideProps) {
  const copy = strings.ai.guide
  const [open, setOpen] = useState(defaultOpen)
  const { inScope, slot, rowProps } = useCursorRow()
  const tableId = useId()
  const headers = copy.tableHeaders
  return (
    <section aria-label={copy.heading} className={className}>
      <div
        {...rowProps}
        onClick={(event) => {
          // A click in the dialogue box bubbles here through the portal.
          if (!event.currentTarget.contains(event.target as Node)) return
          setOpen((was) => !was)
        }}
        className="group/row flex min-h-12.5 cursor-pointer items-center justify-between gap-5 py-1.5"
      >
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            data-cursor-name
            tabIndex={-1}
            className="min-h-8 text-left text-base leading-snug font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:font-semibold"
          >
            {copy.heading}
          </button>
          {inScope ? null : (
            <p className="pb-1 text-xs text-text-muted">{copy.rowHelp}</p>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={open ? tableId : undefined}
        >
          {open ? copy.closeCta : copy.openCta}
        </Button>
        {slot ? createPortal(<DialogueText text={copy.rowHelp} />, slot) : null}
      </div>
      {open ? (
        <div id={tableId} className="flex flex-col gap-3 pt-1 pb-3">
          <p className="text-sm text-text-muted">{copy.body}</p>
          <table className="w-full text-left text-sm">
            <thead className="bg-bg-head text-xs text-text-secondary">
              <tr>
                <Th>{headers.tier}</Th>
                <Th>{headers.model}</Th>
                <Th>{headers.license}</Th>
                <Th number>{headers.download}</Th>
                <Th number>{headers.ram}</Th>
                <Th number>{headers.yourSpeed}</Th>
              </tr>
            </thead>
            <tbody>
              {SUPPORTED_MODELS.filter(
                (spec) => !getModelUnavailableReason(spec.id)
              ).map((spec) => (
                <tr key={spec.id} className="even:bg-bg-band">
                  <td className="px-3 py-2">{tierLabel(spec.defaultTier)}</td>
                  <td className="px-3 py-2">
                    <span className="font-medium text-text-primary">
                      {spec.displayName}
                    </span>{' '}
                    <span className="block text-xs text-text-muted">
                      {spec.quantLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2">{spec.license}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatGB(totalDownloadBytes(spec))}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {spec.ramRequiredGB} GB
                  </td>
                  <td className="px-3 py-2 text-right text-text-primary tabular-nums">
                    {formatMeasured(records[spec.id])}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-text-muted">{copy.footer}</p>
        </div>
      ) : null}
    </section>
  )
}

function Th({ number, children }: { number?: boolean; children: string }) {
  return (
    <th
      scope="col"
      className={cn('px-3 py-2 font-semibold', number && 'text-right')}
    >
      {children}
    </th>
  )
}
