import { useCallback, useEffect, useRef, useState } from 'react'

import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import type { SpriteName } from '@/design/sprites'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import {
  normalizeSessionOverlayWindowHeight,
  SESSION_OVERLAY_BODY_MAX_HEIGHT,
  SESSION_OVERLAY_DISMISS,
  SESSION_OVERLAY_LAYOUT_TIMEOUT_MS,
  SESSION_OVERLAY_PRESENT,
  SESSION_OVERLAY_READY,
  SESSION_OVERLAY_UPDATE,
  type SessionOverlayItem,
  type SessionOverlaySnapshot,
  type SessionOverlayUpdatePayload,
} from './sessionOverlay'

export type SessionOverlayRuntime = {
  listen: <T>(
    event: string,
    handler: (payload: T) => void
  ) => Promise<() => void>
  emit: (event: string, payload?: unknown) => Promise<void>
  close: () => Promise<void>
}

export type SessionOverlayWindowProps = {
  initialSnapshot?: SessionOverlaySnapshot | null
  runtime?: SessionOverlayRuntime
}

type SessionOverlayRenderState = {
  revision: number
  snapshot: SessionOverlaySnapshot
}

export function SessionOverlayWindow({
  initialSnapshot = null,
  runtime,
}: SessionOverlayWindowProps) {
  const [renderState, setRenderState] =
    useState<SessionOverlayRenderState | null>(() =>
      initialSnapshot
        ? {
            revision: 0,
            snapshot: initialSnapshot,
          }
        : null
    )
  const frameRef = useRef<HTMLDivElement>(null)
  const snapshot = renderState?.snapshot ?? null
  const item = snapshot?.item ?? null

  const dismiss = useCallback(() => {
    if (!runtime || !item) return
    void runtime
      .emit(SESSION_OVERLAY_DISMISS, { id: item.id })
      .catch(() => runtime.close())
  }, [item, runtime])

  useEffect(() => {
    if (!runtime) return
    let cancelled = false
    let unlisten: (() => void) | null = null
    void runtime
      .listen<SessionOverlayUpdatePayload>(
        SESSION_OVERLAY_UPDATE,
        (payload) => {
          if (!cancelled) setRenderState(payload)
        }
      )
      .then((off) => {
        if (cancelled) off()
        else unlisten = off
      })
      .then(() => {
        if (!cancelled) return runtime.emit(SESSION_OVERLAY_READY, {})
      })
      .catch(() => runtime.close())
    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [runtime])

  useEffect(() => {
    if (!runtime || snapshot === null || snapshot.item !== null) return
    void runtime.close()
  }, [runtime, snapshot])

  // Measure the actual rendered card rather than estimating from character
  // counts. This follows font metrics, wrapping, explicit newlines, theme, and
  // display scaling on both WebView2 and WKWebView. ResizeObserver catches the
  // second layout pass when bundled fonts finish loading.
  useEffect(() => {
    if (!runtime || !item || !renderState || renderState.revision <= 0) return
    const frame = frameRef.current
    if (!frame) return

    let cancelled = false
    let lastHeight: number | null = null

    const measure = (force = false) => {
      if (cancelled) return
      const measured = Math.max(
        frame.scrollHeight,
        frame.getBoundingClientRect().height
      )
      const height = normalizeSessionOverlayWindowHeight(measured)
      if (height === null || (!force && height === lastHeight)) return
      lastHeight = height
      void runtime
        .emit(SESSION_OVERLAY_PRESENT, {
          revision: renderState.revision,
          height,
        })
        .catch(() => runtime.close())
    }

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => measure())
    observer?.observe(frame)
    // Do not defer the first measurement to requestAnimationFrame: native
    // hidden windows can pause animation frames, and this window intentionally
    // stays hidden until a valid measurement has been applied.
    measure()
    if ('fonts' in document) {
      void document.fonts.ready.then(() => measure()).catch(() => {})
    }
    // Force one post-fallback report. It is harmless when the runtime already
    // has the same height and repairs the narrow timeout-edge race where a
    // fallback was queued behind the real measurement.
    const settleTimer = setTimeout(
      () => measure(true),
      SESSION_OVERLAY_LAYOUT_TIMEOUT_MS + 250
    )

    return () => {
      cancelled = true
      clearTimeout(settleTimer)
      observer?.disconnect()
    }
  }, [item, renderState, runtime])

  useEffect(() => {
    if (!item) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      dismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dismiss, item])

  if (!item) {
    return <div className="h-full w-full bg-transparent" aria-hidden="true" />
  }

  return (
    <div
      ref={frameRef}
      className="flex w-full items-start justify-end bg-transparent p-4"
    >
      {/* The window is transparent and floats over other apps, so nothing is
          drawn outside the frame. The frame paints its own fill, as a border
          image; the background under it lets a contrast audit see the color. */}
      <section
        data-testid="session-overlay-window"
        role={item.tone === 'neutral' ? 'status' : 'alert'}
        aria-atomic="true"
        className="group pixel-box relative flex min-h-24 w-full items-center gap-4 pr-7 pl-2"
      >
        <Sprite name={itemSprite(item)} size="md" />
        <div className="min-w-0 flex-1">
          <strong
            className={cn(
              'block text-base leading-tight font-bold',
              titleColor(item)
            )}
          >
            {item.title}
          </strong>
          <div
            data-testid="session-overlay-body"
            role="region"
            aria-label={item.title}
            tabIndex={0}
            className="mt-1 overflow-y-auto text-sm leading-snug break-words whitespace-pre-wrap text-text-secondary"
            style={{ maxHeight: SESSION_OVERLAY_BODY_MAX_HEIGHT }}
          >
            {item.body}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={dismiss}
          aria-label={strings.common.actions.close}
          className="pointer-events-none absolute top-0 right-0 opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
        >
          <span aria-hidden="true" className="pixel-cross" />
        </Button>
      </section>
    </div>
  )
}

function itemSprite(item: SessionOverlayItem): SpriteName {
  if (item.tone !== 'neutral') return 'warning'
  return item.category === 'chat' ? 'chat' : 'notifications'
}

// The words say what happened; the color only ranks them.
function titleColor(item: SessionOverlayItem): string {
  if (item.tone === 'alerted') return 'text-status-alerted'
  if (item.tone === 'warning') return 'text-status-warning'
  return 'text-text-primary'
}
