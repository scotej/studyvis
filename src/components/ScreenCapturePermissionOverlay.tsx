// V2-P3 — Tutorial overlay shown when getDisplayMedia returns
// NotAllowedError on macOS Sequoia. Surfaces the System Settings → Privacy
// & Security → Screen Recording route the user has to take to grant
// per-app access (the WebKit prompt fires but cannot grant on its own).
//
// On other platforms the overlay falls back to a textual instruction; the
// open-settings button is hidden because non-macOS targets don't have an
// equivalent stable URL scheme.

import { Fragment, useCallback, useState, type ReactNode } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { toast } from 'sonner'

import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { isMacLikePlatform } from '@/lib/utils'
import { strings } from '@/strings'

export type ScreenCapturePermissionOverlayProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  // Optional retry callback wired by V2-P9 / V2-P5: after the user grants
  // access in System Settings and clicks Retry, this triggers another
  // getDisplayMedia attempt.
  onRetry?: () => void
}

// Renders **bold** spans in the strings.ts step text. We keep markdown-flavoured
// bold markers in the strings module (so the source of truth stays in one
// place) and resolve them here at render time.
function renderStep(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="text-text-primary">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return <Fragment key={i}>{part}</Fragment>
  })
}

export function ScreenCapturePermissionOverlay({
  open,
  onOpenChange,
  onRetry,
}: ScreenCapturePermissionOverlayProps) {
  const [opening, setOpening] = useState(false)
  const isMac = isMacLikePlatform()
  const copy = strings.permissions.screenCapture

  const handleOpenSettings = useCallback(async () => {
    setOpening(true)
    try {
      await invoke('system_open_screen_capture_settings')
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : copy.openSettingsErrorFallback
      toast.error(message)
    } finally {
      setOpening(false)
    }
  }, [copy.openSettingsErrorFallback])

  const steps = isMac ? copy.stepsMac : copy.stepsOther

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Two ids so the "Heads-up" indicator paragraph also lands in the
        // accessible description Radix announces on open (Copilot review,
        // PR #38). DialogPrimitive.Content forwards space-separated
        // aria-describedby per ARIA semantics.
        aria-describedby="screen-capture-permission-description screen-capture-permission-indicator-note"
        showCloseButton={false}
      >
        <div className="flex items-center gap-5 pl-1">
          <Sprite name="screen" size="lg" />
          <DialogHeader className="gap-1">
            <DialogTitle className="pr-0">{copy.title}</DialogTitle>
            <DialogDescription
              id="screen-capture-permission-description"
              className="text-text-secondary"
            >
              {copy.body(isMac)}
            </DialogDescription>
          </DialogHeader>
        </div>
        <ol className="flex list-none flex-col gap-3 text-sm text-text-secondary">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span
                aria-hidden="true"
                className="pixel-notch flex size-7 shrink-0 items-center justify-center bg-bg-selection font-semibold text-text-primary tabular-nums"
              >
                {i + 1}
              </span>
              <span className="min-w-0 pt-1">{renderStep(step)}</span>
            </li>
          ))}
        </ol>
        {/* D5 — the OS recording indicator (including the KDE portal indicator)
            stays on for the whole AI session. The id is referenced from
            DialogContent's aria-describedby so SRs read it on open. */}
        <p
          id="screen-capture-permission-indicator-note"
          className="text-sm text-text-muted"
        >
          {copy.indicatorNote}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {copy.cancelCta}
          </Button>
          {isMac ? (
            <Button
              // The main step here when there is nothing to try again yet.
              variant={onRetry ? 'outline' : 'default'}
              onClick={() => void handleOpenSettings()}
              disabled={opening}
            >
              {copy.openSettingsCta}
            </Button>
          ) : null}
          {onRetry ? (
            <Button
              onClick={() => {
                onOpenChange(false)
                onRetry()
              }}
            >
              {copy.tryAgainCta}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
