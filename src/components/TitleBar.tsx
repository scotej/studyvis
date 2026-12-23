import { useEffect, useState } from 'react'

import {
  detectChromePlatform,
  titleBarHeightPx,
  titleBarLeftInsetPx,
  windowControlOrder,
  type ChromePlatform,
  type WindowControl,
} from '@/lib/windowChrome'
import { cn } from '@/lib/utils'
import { logger } from '@/lib/log'

const log = logger.child('ui.titlebar')

import { strings } from '@/strings'

// V3-P6 — Custom window chrome titlebar. Renders only when the user has
// opted in (Settings → Appearance → Window style → Custom). DESIGN-SYSTEM
// §15 wordmark on the left, OS-correct controls on the right.
//
// macOS: the OS still owns the traffic-light cluster (we apply
// `TitleBarStyle::Overlay` from Rust, which preserves double-click-zoom,
// fullscreen toggle, snap, and the system-rendered close/min/max). The
// component reserves a left inset for those lights and shows no controls
// of its own.
//
// Windows/Linux: the OS chrome is fully off (`set_decorations(false)`); the
// component renders min / restore / close on the right.
//
// Drag: a `data-tauri-drag-region` strip sits between the wordmark and the
// control cluster so the user can grab the bar anywhere in the middle.
// The edge gutters (left of wordmark, right of controls) intentionally
// leave a few pixels for the OS resize hit-test on Windows/Linux.

export type TitleBarProps = {
  // Test seam: callers can pass a platform explicitly (Storybook, unit
  // smoke tests). Undefined → detect from `navigator.userAgent`.
  platform?: ChromePlatform
  // Optional callback per control. Undefined → invoke the Tauri window
  // API (`getCurrentWindow().minimize()` etc.). Storybook overrides this
  // so the buttons render and animate state without needing a real
  // Tauri runtime.
  onControl?: (control: WindowControl) => void
  // Forces the maximized visual state. Storybook only; the live runtime
  // tracks the real window state via the `tauri://resize` event.
  forceMaximized?: boolean
  className?: string
}

export function TitleBar({
  platform,
  onControl,
  forceMaximized,
  className,
}: TitleBarProps) {
  const detected = platform ?? detectChromePlatform()
  const controls = windowControlOrder(detected)
  const leftInset = titleBarLeftInsetPx(detected)
  const [isMaximized, setIsMaximized] = useState<boolean>(
    forceMaximized ?? false
  )

  // Mirror the live Tauri window's maximized state into local state so
  // the middle (maximize) glyph swaps to "restore" appropriately. The
  // subscription is silently no-op'd in Storybook / non-Tauri (the import
  // succeeds — `@tauri-apps/api/window` is a JS module — but `listen()`
  // throws on the IPC channel; the catch keeps the story usable).
  useEffect(() => {
    if (forceMaximized !== undefined) return
    let cleanup: (() => void) | undefined
    let cancelled = false
    void (async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window')
        const win = getCurrentWindow()
        const initial = await win.isMaximized()
        if (cancelled) return
        setIsMaximized(initial)
        const unlisten = await win.onResized(async () => {
          try {
            const next = await win.isMaximized()
            setIsMaximized(next)
          } catch {
            // ignore — see the outer catch
          }
        })
        // If we unmounted while onResized was in flight, the cleanup below
        // already ran (cleanup was still undefined, a no-op), so tear the
        // listener down here instead of leaking it for the process lifetime.
        if (cancelled) {
          unlisten()
          return
        }
        cleanup = unlisten
      } catch {
        // Not a Tauri runtime (Storybook / vitest): leave the local state
        // at its initial value. The story sets `forceMaximized` directly.
      }
    })()
    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [forceMaximized])

  const handleControl = async (control: WindowControl) => {
    if (onControl) {
      onControl(control)
      return
    }
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      if (control === 'minimize') await win.minimize()
      else if (control === 'maximize') await win.toggleMaximize()
      else await win.close()
    } catch (err) {
      log.error('control.failed', { control, err })
    }
  }

  return (
    <header
      data-slot="titlebar"
      role="banner"
      aria-label={strings.chrome.titleBar.ariaLabel}
      className={cn(
        'relative flex w-full shrink-0 items-center bg-bg-side select-none',
        className
      )}
      style={{ height: titleBarHeightPx() }}
    >
      <div
        // Wordmark wrapper is also a drag region so users can grab the
        // titlebar from the left edge (matches macOS native expectation).
        // Tauri's `data-tauri-drag-region` only forwards drag from the
        // exact element — children (the span) don't inherit it, but
        // clicks on whitespace around the text still start the drag.
        data-tauri-drag-region
        className="flex h-full items-center"
        style={{ paddingLeft: leftInset }}
      >
        <span
          className="pointer-events-none text-sm font-bold tracking-wide text-text-primary"
          // §15 wordmark: lowercase and bold. No logo here — the menubar /
          // tray surfaces carry the icon, the chrome band carries the word.
          // `pointer-events: none` lets mousedown on the text pass through to
          // the drag-region parent.
        >
          {strings.chrome.titleBar.wordmark}
        </span>
      </div>
      <div
        // Middle filler — the bulk of the draggable surface.
        data-tauri-drag-region
        className="h-full flex-1"
        aria-hidden="true"
      />
      {detected !== 'mac' ? (
        <div
          className="flex h-full items-center"
          aria-label={strings.chrome.titleBar.controlsAriaLabel}
        >
          {controls.map((control) => (
            <ControlButton
              key={control}
              control={control}
              isMaximized={isMaximized}
              onActivate={() => void handleControl(control)}
            />
          ))}
        </div>
      ) : null}
    </header>
  )
}

function ControlButton({
  control,
  isMaximized,
  onActivate,
}: {
  control: WindowControl
  isMaximized: boolean
  onActivate: () => void
}) {
  const buttons = strings.chrome.titleBar.buttons
  const label =
    control === 'minimize'
      ? buttons.minimize
      : control === 'maximize'
        ? isMaximized
          ? buttons.restore
          : buttons.maximize
        : buttons.close

  // Close turns red under the mouse; the other two get the fill of any quiet
  // control.
  const hoverCls =
    control === 'close'
      ? 'hover:bg-status-alerted hover:text-text-inverse'
      : 'hover:bg-bg-selection hover:text-text-primary focus-visible:text-text-primary'

  return (
    <button
      type="button"
      aria-label={label}
      onClick={onActivate}
      className={cn(
        // Focus is a frame inside the button. These sit flush with the window
        // edge, where the base outline would be cut off.
        'flex h-full w-12 items-center justify-center text-text-secondary outline-none focus-visible:edge-accent-cursor',
        hoverCls
      )}
    >
      <svg
        aria-hidden="true"
        width={GLYPH_GRID * 2}
        height={GLYPH_GRID * 2}
        viewBox={`0 0 ${GLYPH_GRID} ${GLYPH_GRID}`}
        shapeRendering="crispEdges"
      >
        <path fill="currentColor" d={GLYPHS[glyphOf(control, isMaximized)]} />
      </svg>
    </button>
  )
}

// Two screen pixels to a cell, like every other line in the app.
const GLYPH_GRID = 6

const GLYPHS = {
  minimize: 'M0 3h6v1H0z',
  maximize: 'M0 0h6v6H0zM1 1v4h4V1z',
  restore: 'M2 0h4v4H5V1H2zM0 2h4v4H0zM1 3v2h2V3z',
  close:
    'M0 0h1v1H0zM5 0h1v1H5zM1 1h1v1H1zM4 1h1v1H4zM2 2h2v2H2zM1 4h1v1H1zM4 4h1v1H4zM0 5h1v1H0zM5 5h1v1H5z',
} as const

function glyphOf(
  control: WindowControl,
  isMaximized: boolean
): keyof typeof GLYPHS {
  return control === 'maximize' && isMaximized ? 'restore' : control
}
