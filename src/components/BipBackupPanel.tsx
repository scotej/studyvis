import { useEffect, useRef, useState } from 'react'
import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type BipBackupPanelProps = {
  mnemonic: string[]
  // When provided, the "I've saved them" confirmation checkbox renders and is
  // controlled by the parent (it gates the parent's Continue). Omit for a
  // read-only display with no confirmation.
  confirm?: {
    checked: boolean
    onCheckedChange: (checked: boolean) => void
  }
  className?: string
}

// The 24-word backup surface from DESIGN-SYSTEM §4 / §8.1: the words in numbered
// columns that read down, copy-to-clipboard, and the optional "I've saved them"
// confirmation. Recovery takes a typed phrase instead, so it does not render
// this panel.
export function BipBackupPanel({
  mnemonic,
  confirm,
  className,
}: BipBackupPanelProps) {
  const [copied, setCopied] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        clearTimeout(copiedTimerRef.current)
        copiedTimerRef.current = null
      }
    }
  }, [])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(mnemonic.join(' '))
      setCopied(true)
      if (copiedTimerRef.current !== null) {
        clearTimeout(copiedTimerRef.current)
      }
      copiedTimerRef.current = setTimeout(() => {
        setCopied(false)
        copiedTimerRef.current = null
      }, 1500)
    } catch {
      toast.error(strings.common.errors.copyToClipboard)
    }
  }

  return (
    <div
      className={cn('flex w-full flex-col gap-7', className)}
      data-slot="bip-backup-panel"
    >
      <section
        className="flex w-full flex-wrap items-end justify-between gap-6"
        aria-label={strings.identity.backup.wordlistAriaLabel}
      >
        <ol
          className="grid grid-flow-col grid-rows-8 gap-x-14 gap-y-3 font-mono text-lg"
          data-slot="mnemonic-grid"
        >
          {mnemonic.map((word, index) => (
            <li key={index} className="flex items-baseline gap-3 tabular-nums">
              <span className="w-6 text-right text-text-muted">
                {index + 1}
              </span>
              <span className="text-text-primary">{word}</span>
            </li>
          ))}
        </ol>

        <Button
          variant="outline"
          onClick={handleCopy}
          aria-label={strings.identity.backup.copyAriaLabel}
        >
          {copied ? (
            <>
              <span aria-hidden className="pixel-tick" />{' '}
              {strings.identity.backup.copiedCta}
            </>
          ) : (
            <>
              <CopyIcon /> {strings.identity.backup.copyCta}
            </>
          )}
        </Button>
      </section>

      {confirm ? (
        <label className="flex w-fit cursor-pointer items-center gap-3 text-base text-text-primary">
          <Checkbox
            checked={confirm.checked}
            onCheckedChange={(state) => confirm.onCheckedChange(state === true)}
            aria-describedby="identity-ack-text"
          />
          <span id="identity-ack-text">
            {strings.identity.backup.acknowledge}
          </span>
        </label>
      ) : null}
    </div>
  )
}
