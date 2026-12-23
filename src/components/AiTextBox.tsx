import { useEffect, useRef, type KeyboardEvent } from 'react'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type AiTextBoxProps = {
  value: string
  onChange: (next: string) => void
  // Fired when the user submits via Enter. The parent owns the actual
  // network call so the response bubble can render the AI's reply.
  onSubmit: () => void
  // Disable the line while a request is in flight.
  pending?: boolean
  placeholder?: string
  className?: string
}

// V2-P7 — the prompt line inside the floating Ctrl+] dialog: a `>` and a bar
// instead of a framed field, because it already sits in the large frame.
// Lives in `components/` (not `ui/`) because these styling decisions are
// app-specific to the AI dialog. The Esc-closes-window and Enter-submits semantics are owned
// by the dialog host, not this primitive: the dialog window listens for
// the OS-level keydown so the binding works even while focus is in this
// input. The component intentionally does NOT swallow Enter unless
// pending — that keeps the focus-trap simple.
export function AiTextBox({
  value,
  onChange,
  onSubmit,
  pending = false,
  placeholder = strings.ai.dialog.defaultPlaceholder,
  className,
}: AiTextBoxProps) {
  const ref = useRef<HTMLInputElement>(null)

  // Auto-focus on mount so the dialog is immediately typable. The window
  // creator sets focused=true at the OS level; this nudge ensures the
  // caret lands in the input even if the WebView decided to focus the
  // body element.
  useEffect(() => {
    ref.current?.focus()
  }, [])

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !pending && value.trim().length > 0) {
      e.preventDefault()
      onSubmit()
    }
  }

  return (
    <div className={cn('group/prompt relative', className)}>
      <Input
        ref={ref}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={pending}
        placeholder={
          pending ? strings.ai.dialog.disabledPlaceholder : placeholder
        }
        aria-label={strings.ai.dialog.ariaLabel}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="bg-transparent pr-0 pl-5 text-base underbar-border-default hover:underbar-border-strong focus-visible:underbar-accent-cursor disabled:bg-transparent disabled:text-text-secondary disabled:underbar-border-subtle"
      />
      {/* After the field, whose stepped corners make it a layer of its own. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-0.5 pixel-chevron -translate-y-1/2 text-text-muted group-focus-within/prompt:text-accent-cursor"
      />
    </div>
  )
}
