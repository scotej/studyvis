import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { moveCursor, CursorScopeContext } from '@/components/cursor'
import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import type { SpriteName } from '@/design/sprites'

// Holds the one gold cursor of a list of rows. There is no cursor until someone
// points, clicks or presses a key.
export function CursorScope({ children }: { children: ReactNode }) {
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [idleSlot, setIdleSlot] = useState<HTMLElement | null>(null)
  const [hasIdle, setHasIdle] = useState(false)
  const release = useCallback(
    (id: string) => setCurrentId((was) => (was === id ? null : was)),
    []
  )
  const value = useMemo(
    () => ({
      currentId,
      moveTo: setCurrentId,
      release,
      slot,
      setSlot,
      idleSlot,
      setIdleSlot,
      hasIdle,
      setHasIdle,
    }),
    [currentId, release, slot, idleSlot, hasIdle]
  )
  return (
    <CursorScopeContext.Provider value={value}>
      {children}
    </CursorScopeContext.Provider>
  )
}

// The rows of a scope. The arrow keys move the cursor through them like a D-pad,
// and `onLeave` takes over when Left goes past the first column. The cursor
// belongs to the rows, so it goes when the keyboard moves on to something else.
export function CursorRows({
  onLeave,
  ...props
}: ComponentProps<'section'> & { onLeave?: () => void }) {
  const scope = useContext(CursorScopeContext)
  return (
    <section
      onKeyDown={(event) => {
        if (moveCursor(event, onLeave)) event.preventDefault()
      }}
      onBlur={(event) => {
        const next = event.relatedTarget
        if (!next || event.currentTarget.contains(next)) return
        if (scope?.currentId) scope.release(scope.currentId)
      }}
      {...props}
    />
  )
}

// What the dialogue box says on this page until there is a cursor, instead of the
// shell's own line. For an empty list, or rows that need a different verb.
export function CursorIdle({ text }: { text: string }) {
  const scope = useContext(CursorScopeContext)
  const setHasIdle = scope?.setHasIdle
  useLayoutEffect(() => {
    if (!setHasIdle) return
    setHasIdle(true)
    return () => setHasIdle(false)
  }, [setHasIdle])
  if (!scope?.idleSlot || scope.currentId) return null
  return createPortal(<DialogueText text={text} />, scope.idleSlot)
}

// The dialogue box of a scope. It explains the row with the cursor, or says
// `idle` until there is one.
export function CursorHelp({
  idle,
  sprite,
  className,
}: {
  idle: ReactNode
  sprite: SpriteName
  className?: string
}) {
  const scope = useContext(CursorScopeContext)
  return (
    <DialogueBox sprite={sprite} live className={className}>
      <div ref={scope?.setSlot} />
      <div ref={scope?.setIdleSlot} />
      {scope?.currentId || scope?.hasIdle ? null : typeof idle === 'string' ? (
        <DialogueText text={idle} />
      ) : (
        idle
      )}
    </DialogueBox>
  )
}
