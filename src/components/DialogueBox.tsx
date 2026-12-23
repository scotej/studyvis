import { type ReactNode } from 'react'

import { Sprite } from '@/components/Sprite'
import type { SpriteName } from '@/design/sprites'
import { cn } from '@/lib/utils'

export type DialogueBoxProps = {
  sprite?: SpriteName
  children: ReactNode
  // A control that answers the box, at its right edge.
  action?: ReactNode
  // Announce the text as it changes. Off for a box whose words never change.
  live?: boolean
  className?: string
}

// The large stepped frame with a sprite and a sentence in it (DESIGN-SYSTEM.md
// §4). One on a screen at most: it is where that screen explains itself.
export function DialogueBox({
  sprite,
  children,
  action,
  live = false,
  className,
}: DialogueBoxProps) {
  return (
    <div
      data-slot="dialogue-box"
      className={cn(
        'pixel-box flex min-h-25 items-center gap-5 px-3.5 py-1',
        className
      )}
    >
      {sprite ? <Sprite name={sprite} size="md" /> : null}
      <div
        role={live ? 'status' : undefined}
        aria-atomic={live ? true : undefined}
        className="min-w-0 flex-1 break-words"
      >
        {children}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

// One sentence, then an optional detail under it. A string is split after its
// first sentence, so copy written as one paragraph still reads as a headline.
export function DialogueText({
  text,
  detail,
}: {
  text: ReactNode
  detail?: ReactNode
}) {
  const [main, rest] =
    typeof text === 'string' && detail === undefined
      ? splitFirstSentence(text)
      : [text, detail]
  return (
    <>
      <p className="text-base text-text-primary">{main}</p>
      {rest ? <p className="mt-0.5 text-sm text-text-muted">{rest}</p> : null}
    </>
  )
}

function splitFirstSentence(text: string): [string, string | undefined] {
  const match = /^(.+?[.!?])\s+(?=[A-Z0-9"'“‘⌘])(.+)$/s.exec(text)
  return match ? [match[1], match[2]] : [text, undefined]
}
