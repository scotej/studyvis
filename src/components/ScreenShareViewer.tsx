// #96 / #184 — fullscreen view of a shared screen or a remote camera.
// The viewer fills the webview and asks
// Tauri to put the native window into fullscreen; the full-webview layout is
// also the browser/Storybook fallback when native fullscreen is unavailable.

import { useCallback, useEffect, useRef } from 'react'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { logger } from '@/lib/log'
import {
  createNativeScreenShareFullscreenRuntime,
  createScreenShareFullscreenController,
} from '@/lib/screenShareFullscreen'

const log = logger.child('session.screenShareViewer')

export type ScreenShareViewerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  stream: MediaStream | null
}

export function ScreenShareViewer({
  open,
  onOpenChange,
  name,
  stream,
}: ScreenShareViewerProps) {
  const onOpenChangeRef = useRef(onOpenChange)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])

  // #234 — bind when the element attaches, not from an effect. Radix's portal
  // renders null until its own layout effect flips a `mounted` flag, so this
  // <video> arrives a commit after the one that opened the dialog: an effect
  // keyed on `[stream, open]` ran against a ref that was still null and never
  // ran again, because a screen that is already being shared when the viewer
  // opens never changes identity afterwards. The element stayed unbound and
  // the viewer was a blank box. A ref callback fires exactly when the element
  // attaches and again whenever `stream` changes, which is the binding rule.
  const bindVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return
      if (el.srcObject !== stream) el.srcObject = stream
      log.info('video.bound', { hasStream: stream !== null })
    },
    [stream]
  )

  useEffect(() => {
    if (!open) return

    let cancelled = false
    let closeFullscreen: (() => Promise<void>) | null = null

    void createNativeScreenShareFullscreenRuntime()
      .catch((err) => {
        log.warn('nativeFullscreen.unavailable', { err })
        return null
      })
      .then(async (runtime) => {
        if (!runtime || cancelled) return
        const controller = createScreenShareFullscreenController(
          runtime,
          () => {
            onOpenChangeRef.current(false)
          }
        )
        closeFullscreen = controller.close
        try {
          await controller.open()
        } catch (err) {
          log.warn('nativeFullscreen.enterFailed', { err })
        }
      })

    return () => {
      cancelled = true
      if (closeFullscreen) void closeFullscreen()
    }
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Fullscreen, so the picture gets the room and the pop-up frame goes.
        className="inset-0 top-0 left-0 flex h-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 border-none! bg-bg-side p-0"
        aria-describedby={undefined}
        onOpenAutoFocus={() => {
          const active = document.activeElement
          returnFocusRef.current = active instanceof HTMLElement ? active : null
        }}
        onCloseAutoFocus={(event) => {
          if (!returnFocusRef.current?.isConnected) return
          event.preventDefault()
          returnFocusRef.current.focus()
        }}
      >
        <DialogHeader className="h-10.5 shrink-0 justify-center pl-5">
          <DialogTitle className="truncate pr-12">{name}</DialogTitle>
        </DialogHeader>
        <video
          ref={bindVideo}
          autoPlay
          playsInline
          muted
          data-testid="screen-share-viewer-video"
          className="min-h-0 w-full flex-1 bg-bg-sunk object-contain"
        />
      </DialogContent>
    </Dialog>
  )
}
