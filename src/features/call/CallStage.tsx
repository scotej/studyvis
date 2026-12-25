import { useEffect, useRef } from 'react'
import {
  MaximizeIcon,
  MinimizeIcon,
  MonitorIcon,
  ScreenShareOffIcon,
} from 'lucide-react'

import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { tokens } from '@/design/tokens'
import { logger } from '@/lib/log'
import {
  createNativeScreenShareFullscreenRuntime,
  createScreenShareFullscreenController,
} from '@/lib/screenShareFullscreen'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import { useMediaStream } from './useMediaStream'

const log = logger.child('call.stage')

export type CallStageProps = {
  // Whose screen it is.
  name: string
  stream: MediaStream
  full: boolean
  onFullChange: (full: boolean) => void
  // A second line in the caption.
  note?: string
}

// The screen someone is presenting. It gets all the room there is, and nothing
// is drawn over it. Full screen moves the same element, so the picture is only
// ever decoded and drawn once.
export function CallStage({
  name,
  stream,
  full,
  onFullChange,
  note,
}: CallStageProps) {
  const bindVideo = useMediaStream(stream)
  useFullscreen(full, () => onFullChange(false))
  const title = strings.call.isPresenting(name)
  const toggle = full
    ? strings.call.exitFullscreen
    : strings.call.enterFullscreen
  return (
    <section
      aria-label={title}
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col',
        full ? 'fixed inset-0 bg-bg-side' : 'gap-2'
      )}
      style={full ? { zIndex: tokens.zIndex.overlay } : undefined}
    >
      <video
        ref={bindVideo}
        autoPlay
        playsInline
        muted
        data-testid="call-stage-video"
        className="min-h-0 w-full flex-1 bg-bg-sunk object-contain"
      />
      <div
        className={cn(
          'flex h-10 shrink-0 items-center justify-between gap-3 text-sm',
          full && 'px-4'
        )}
      >
        <span className="flex min-w-0 items-center gap-2 font-medium text-text-primary">
          <MonitorIcon aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">{title}</span>
          {note ? (
            <span className="shrink-0 font-normal text-text-secondary">
              {note}
            </span>
          ) : null}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={toggle}
          title={toggle}
          onClick={() => onFullChange(!full)}
        >
          {full ? <MinimizeIcon /> : <MaximizeIcon />}
        </Button>
      </div>
    </section>
  )
}

// What you see while you are the one presenting. Showing your own screen back
// to you would cost another decode and repeat itself without end.
export function OwnScreenStage({ onStop }: { onStop: () => void }) {
  return (
    <section
      aria-label={strings.call.presenting}
      className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <Sprite name="screen" size="lg" />
      <p className="text-lg font-semibold text-text-primary">
        {strings.call.presenting}
      </p>
      <p className="text-sm text-text-secondary">
        {strings.call.presentingDetail}
      </p>
      <Button variant="outline" onClick={onStop} className="mt-2">
        <ScreenShareOffIcon /> {strings.call.stopPresentingCta}
      </Button>
    </section>
  )
}

function useFullscreen(active: boolean, onExit: () => void): void {
  const onExitRef = useRef(onExit)
  useEffect(() => {
    onExitRef.current = onExit
  })
  useEffect(() => {
    if (!active) return
    const exit = () => onExitRef.current()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exit()
    }
    window.addEventListener('keydown', onKeyDown)
    let cancelled = false
    let close: (() => Promise<void>) | null = null
    void createNativeScreenShareFullscreenRuntime()
      .then((runtime) => {
        if (cancelled) return
        const controller = createScreenShareFullscreenController(runtime, exit)
        close = controller.close
        return controller.open()
      })
      .catch((err: unknown) => log.warn('fullscreen.unavailable', { err }))
    return () => {
      cancelled = true
      window.removeEventListener('keydown', onKeyDown)
      void close?.()
    }
  }, [active])
}
