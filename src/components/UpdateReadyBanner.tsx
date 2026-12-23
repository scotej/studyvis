import { type ReactNode } from 'react'
import { DownloadIcon, FolderInputIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { tokens } from '@/design/tokens'
import { useUpdaterStore } from '@/features/updater'
import { cn } from '@/lib/utils'
import { useSessionStore } from '@/stores/sessionStore'
import { strings } from '@/strings'

export type UpdateReadyBannerViewProps = {
  version: string
  installing: boolean
  onRestart: () => void
  onDismiss: () => void
  className?: string
}

// X6 — the one place an update is allowed to interrupt. It appears only once
// the new version is downloaded and its signature verified, so "Restart now"
// is a couple of seconds and never a surprise download.
//
// Deliberately quiet: `aria-live="polite"`, no modal, no toast.
export function UpdateReadyBannerView({
  version,
  installing,
  onRestart,
  onDismiss,
  className,
}: UpdateReadyBannerViewProps) {
  const copy = strings.updater.banner

  return (
    <QuietBanner
      ariaLabel={copy.ariaLabel}
      icon={<DownloadIcon />}
      title={copy.title(version)}
      body={copy.body}
      className={className}
    >
      <Button
        variant="ghost"
        size="sm"
        onClick={onDismiss}
        disabled={installing}
        aria-label={copy.dismissAriaLabel}
      >
        {copy.laterCta}
      </Button>
      {/* Framed, not filled: an update is never the main thing on the page. */}
      <Button
        variant="outline"
        size="sm"
        onClick={onRestart}
        disabled={installing}
      >
        {installing ? copy.installing : copy.restartCta}
      </Button>
    </QuietBanner>
  )
}

export type UpdateBlockedBannerViewProps = {
  version: string
  onDismiss: () => void
  className?: string
}

// Issue #77 — the update exists but this bundle can't swap itself in place
// (a mounted macOS installer or a non-writable/non-AppImage Linux launch).
// Same quiet shell as the ready banner, but no Restart.
export function UpdateBlockedBannerView({
  version,
  onDismiss,
  className,
}: UpdateBlockedBannerViewProps) {
  const copy = strings.updater.banner

  return (
    <QuietBanner
      ariaLabel={copy.blockedAriaLabel}
      icon={<FolderInputIcon />}
      title={copy.blockedTitle(version)}
      body={copy.blockedBody}
      className={className}
    >
      <Button
        variant="outline"
        size="sm"
        onClick={onDismiss}
        aria-label={copy.blockedDismissAriaLabel}
      >
        {copy.blockedDismissCta}
      </Button>
    </QuietBanner>
  )
}

// The gutter is PageShell's, so the words share the left and right edge of the
// title under them.
function QuietBanner({
  ariaLabel,
  icon,
  title,
  body,
  className,
  children,
}: {
  ariaLabel: string
  icon: ReactNode
  title: string
  body: string
  className?: string
  children: ReactNode
}) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className={cn(
        'shrink-0 overflow-hidden px-8 pt-4 [scrollbar-gutter:stable_both-edges]',
        className
      )}
    >
      <div
        className="pixel-notch mx-auto flex items-center gap-4 bg-bg-surface py-2 pr-4 pl-5 [--step:3px]"
        style={{ maxWidth: tokens.sizes.pageMaxWidth }}
      >
        <span
          aria-hidden="true"
          className="flex w-10.5 shrink-0 justify-center text-text-muted"
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-text-primary">{title}</p>
          <p className="text-xs text-text-muted">{body}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">{children}</div>
      </div>
    </section>
  )
}

// Container. Dismissing hides the banner for this process only — the staged
// update stays reachable from Settings → About, so dismissing can't strand
// someone on an old build.
export function UpdateReadyBanner({ className }: { className?: string }) {
  const status = useUpdaterStore((s) => s.status)
  const version = useUpdaterStore((s) => s.version)
  const dismissed = useUpdaterStore((s) => s.dismissed)
  const installing = useUpdaterStore((s) => s.installing)
  const installAndRestart = useUpdaterStore((s) => s.installAndRestart)
  const dismiss = useUpdaterStore((s) => s.dismiss)
  const sessionActive = useSessionStore((s) => s.status === 'active')

  const handleRestart = async () => {
    const ok = await installAndRestart()
    // Only reachable when the swap failed and we're still running — the
    // success path has already relaunched or been taken over by the installer.
    if (!ok) toast.error(strings.updater.errors.installFailed)
  }

  // Never mid-session: the download is already suppressed there (UpdaterBoot),
  // but an update staged before the session started could otherwise surface
  // over a live video grid and offer to restart out of it.
  if (
    (status !== 'ready' && status !== 'blocked') ||
    !version ||
    dismissed ||
    sessionActive
  )
    return null

  if (status === 'blocked') {
    return (
      <UpdateBlockedBannerView
        version={version}
        onDismiss={dismiss}
        className={className}
      />
    )
  }

  return (
    <UpdateReadyBannerView
      version={version}
      installing={installing}
      onRestart={() => void handleRestart()}
      onDismiss={dismiss}
      className={className}
    />
  )
}
