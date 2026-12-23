// Settings → About: version (from Vite's __APP_VERSION__ define), a link to
// the GitHub releases page, and the X6 auto-update controls.
//
// The toggle is the zero-outbound guarantee: while it's off, `UpdaterBoot`
// never schedules a check and nothing here calls one either. X4's opt-in tag
// check used to live in this file; the updater subsumed it, so there is one
// update mechanism instead of two overlapping ones.

import { useCallback, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { ExternalLinkIcon } from 'lucide-react'
import { toast } from 'sonner'

import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { useUpdaterStore } from '@/features/updater'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

const COPYRIGHT_LINE = strings.settings.about.copyright.line(
  new Date().getFullYear()
)

export function AboutCategory() {
  const [opening, setOpening] = useState(false)
  const autoUpdateEnabled = useSettingsStore((s) => s.values.autoUpdateEnabled)
  const setAutoUpdateEnabled = useSettingsStore((s) => s.setAutoUpdateEnabled)

  const status = useUpdaterStore((s) => s.status)
  const pendingVersion = useUpdaterStore((s) => s.version)
  const percent = useUpdaterStore((s) => s.percent)
  const installing = useUpdaterStore((s) => s.installing)
  const errorKind = useUpdaterStore((s) => s.errorKind)
  const checkNow = useUpdaterStore((s) => s.checkNow)
  const installAndRestart = useUpdaterStore((s) => s.installAndRestart)
  const sessionActive = useSessionStore((s) => s.status === 'active')

  const copy = strings.settings.about
  const updaterCopy = strings.updater.settings

  const handleRestart = useCallback(async () => {
    const ok = await installAndRestart()
    if (!ok) toast.error(strings.updater.errors.installFailed)
  }, [installAndRestart])

  const handleOpenReleases = useCallback(async () => {
    setOpening(true)
    try {
      await invoke('system_open_releases')
    } catch (err) {
      const message =
        err instanceof Error ? err.message : copy.releases.errorFallback
      toast.error(message)
    } finally {
      setOpening(false)
    }
  }, [copy.releases.errorFallback])

  const openReleasesButton = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void handleOpenReleases()}
      disabled={opening}
    >
      {/* Trailing glyph: the external-link arrow annotates where the action
          leads, so it follows the label ("Open ↗") like every other
          leaves-the-app affordance. */}
      {copy.releases.openCta} <ExternalLinkIcon />
    </Button>
  )

  // One row that changes shape with the updater's state, rather than four
  // rows that are empty most of the time.
  const updateStatusRow = () => {
    // Issue #77: the bundle can't swap itself in place, so there is no button
    // to offer — the note carries the way out. Shown regardless of the toggle,
    // like "ready": the knowledge is already in hand and nothing outbound
    // follows.
    if (status === 'blocked' && pendingVersion) {
      return (
        <SettingsRow
          label={updaterCopy.blockedLabel}
          note={updaterCopy.blockedHelp(pendingVersion)}
          help={copy.releases.help}
        />
      )
    }
    // The "ready" row is shown regardless of the toggle: once bytes are
    // downloaded and signature-verified they're local and installable, and
    // hiding the restart here while the Home banner still offers it would let
    // the two surfaces disagree. The toggle governs *future* checks, not an
    // update already staged. (Turning it off mid-download is covered too:
    // that download finishes and lands here as "ready".)
    if (status === 'ready' && pendingVersion) {
      return (
        <SettingsRow
          label={updaterCopy.readyLabel}
          help={updaterCopy.readyRowHelp}
          note={
            sessionActive
              ? updaterCopy.lockedDuringSession(pendingVersion)
              : updaterCopy.readyHelp(pendingVersion)
          }
          control={
            <Button
              size="sm"
              onClick={() => void handleRestart()}
              disabled={installing || sessionActive}
            >
              {updaterCopy.restartCta}
            </Button>
          }
        />
      )
    }

    // Below here is live-check status. With auto-update off there's nothing to
    // report and offering "Check now" would contradict the toggle above it.
    if (!autoUpdateEnabled) return null

    if (status === 'downloading' && pendingVersion) {
      return (
        <SettingsRow
          label={updaterCopy.downloadingLabel}
          help={updaterCopy.downloadingHelp}
          note={updaterCopy.downloadingNote(pendingVersion)}
          control={
            <div className="flex items-center gap-3">
              <Progress
                value={percent}
                aria-label={updaterCopy.downloadingLabel}
                className="w-46"
              />
              <span className="min-w-10 text-right text-sm text-text-primary tabular-nums">
                {Math.round(percent)}%
              </span>
            </div>
          }
        />
      )
    }

    const state = sessionActive
      ? updaterCopy.checkLockedDuringSession
      : status === 'checking'
        ? updaterCopy.checkingHelp
        : status === 'upToDate'
          ? updaterCopy.upToDateHelp(__APP_VERSION__)
          : errorKind === 'check'
            ? strings.updater.errors.checkFailed
            : errorKind === 'download'
              ? strings.updater.errors.downloadFailed
              : status === 'error'
                ? updaterCopy.lastCheckFailedHelp
                : updaterCopy.unknownHelp

    return (
      <SettingsRow
        label={updaterCopy.statusLabel}
        help={updaterCopy.statusHelp}
        note={
          <span
            className={
              status === 'error' && !sessionActive
                ? 'text-status-alerted'
                : undefined
            }
          >
            {state}
          </span>
        }
        control={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void checkNow({ userInitiated: true })}
            disabled={status === 'checking' || sessionActive}
          >
            {updaterCopy.checkCta}
          </Button>
        }
      />
    )
  }

  return (
    <>
      <SettingsSection heading={copy.heading} hideHeading>
        <SettingsRow
          label={copy.app.label}
          help={copy.app.help}
          control={
            <span className="text-sm text-text-primary tabular-nums">
              {copy.app.version(__APP_VERSION__)}
            </span>
          }
        />
        <SettingsRow
          label={copy.copyright.label}
          help={copy.app.help}
          control={
            <span className="text-sm text-text-primary">{COPYRIGHT_LINE}</span>
          }
        />
      </SettingsSection>
      <SettingsSection heading={copy.updatesHeading}>
        <SettingsRow
          label={copy.autoUpdate.label}
          help={copy.autoUpdate.help}
          note={copy.autoUpdate.note}
          control={
            <Switch
              checked={autoUpdateEnabled}
              onCheckedChange={(checked) =>
                void setAutoUpdateEnabled(Boolean(checked))
              }
              aria-label={copy.autoUpdate.ariaLabel}
            />
          }
        />
        {updateStatusRow()}
        <SettingsRow
          label={copy.releases.label}
          help={copy.releases.help}
          control={openReleasesButton}
        />
      </SettingsSection>
    </>
  )
}
