import { Sprite } from '@/components/Sprite'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type AiResponseTone = 'neutral' | 'approved' | 'denied' | 'error'

export type AiResponseBubbleProps = {
  // The text shown to the user. For break-request flows this is the rule
  // layer's verdict reason; for question / topic_change it's the AI's
  // reply text.
  text: string
  // `approved` and `denied` are verdicts on a break, `neutral` is an answer to
  // a question or a topic change, and `error` means nothing was decided.
  tone?: AiResponseTone
  className?: string
}

// V2-P7 — the AI's answer, as dialogue text under the prompt line. The dialog
// host owns the request lifecycle; this component is purely presentational. A
// verdict opens with its own words, and its mark differs in shape and fill as
// well as color: a solid tile with a tick, or a hollow one with a cross.
export function AiResponseBubble({
  text,
  tone = 'neutral',
  className,
}: AiResponseBubbleProps) {
  if (!text) return null
  const verdict =
    tone === 'approved'
      ? strings.ai.dialog.approvedLabel
      : tone === 'denied'
        ? strings.ai.dialog.deniedLabel
        : null
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex items-start gap-3.5', className)}
    >
      <ToneMark tone={tone} />
      <div className="flex min-h-10.5 min-w-0 flex-col justify-center">
        {verdict ? (
          <p className="text-base font-semibold text-text-primary">{verdict}</p>
        ) : null}
        <p
          className={cn(
            'text-pretty break-words',
            verdict
              ? 'text-sm text-text-secondary'
              : 'text-base text-text-primary'
          )}
        >
          {text}
        </p>
      </div>
    </div>
  )
}

function ToneMark({ tone }: { tone: AiResponseTone }) {
  if (tone === 'neutral') return <Sprite name="ai" size="md" />
  if (tone === 'error') return <Sprite name="warning" size="md" />
  const approved = tone === 'approved'
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pixel-notch flex size-10.5 shrink-0 items-center justify-center',
        approved
          ? 'bg-status-focused text-text-inverse'
          : 'bg-bg-sunk text-status-alerted edge-status-alerted'
      )}
    >
      <span
        className={cn('scale-200', approved ? 'pixel-tick' : 'pixel-cross')}
      />
    </span>
  )
}
