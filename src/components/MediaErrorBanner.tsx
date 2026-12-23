import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import { Button } from '@/components/ui/button'
import { mediaErrorKind } from '@/lib/mediaError'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

export type MediaErrorBannerProps = {
  // The DOMException `name` from the failed getUserMedia call. We switch on
  // the name (not the raw `message`) so the surfaced copy stays calm and
  // specific; the browser's own message never reaches the UI.
  errorName: string
  onRetry: () => void
  // Wired only for the permission-denied case, where jumping to the OS
  // privacy pane is the real fix. Omitted otherwise (matches the
  // ScreenCapturePermissionOverlay `onRetry?` pattern).
  onOpenSettings?: () => void
  className?: string
}

// The session's dialogue box, shown above the grid when camera/mic acquisition
// fails at session join: calm copy keyed on the error name, plus a "Try again"
// action that re-attempts acquisition.
export function MediaErrorBanner({
  errorName,
  onRetry,
  onOpenSettings,
  className,
}: MediaErrorBannerProps) {
  const kind = mediaErrorKind(errorName)
  const copy = strings.session.mediaErrors[kind]

  return (
    <div role="alert" aria-live="assertive" className={cn('mb-4', className)}>
      <DialogueBox
        sprite="warning"
        action={
          <div className="flex items-center gap-2">
            {onOpenSettings ? (
              <Button variant="outline" size="sm" onClick={onOpenSettings}>
                {strings.session.mediaErrors.openSettingsCta}
              </Button>
            ) : null}
            <Button size="sm" onClick={onRetry}>
              {strings.session.mediaErrors.tryAgainCta}
            </Button>
          </div>
        }
      >
        <DialogueText text={copy.title} detail={copy.body} />
      </DialogueBox>
    </div>
  )
}
