// Settings → Identity: display-name edit, public-key copy, the
// restore-from-24-words entry point (the Recover flow itself is lifted into
// Settings.tsx so it can replace the whole shell), and the encrypted
// friends-list backup — `friends_export` / `friends_import` Tauri commands
// writing/reading a sealed `.svfriends` file only this identity can mint or
// open (see src-tauri/src/commands/friends.rs for the format's security
// envelope).

import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'
import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'

import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useIdentity } from '@/features/identity'
import { useFriendsStore } from '@/stores/friendsStore'
import { useSessionStore } from '@/stores/sessionStore'
import { leaveForIdentityRecovery } from '../leaveForIdentityRecovery'
import { strings } from '@/strings'

export type IdentityCategoryProps = {
  // D4 — opens the full-screen Recover flow (lifted to Settings for the <main>
  // landmark reason). Optional so Storybook can render the category standalone.
  onRestoreIdentity?: () => void
}

// The backup file extension friends recognize; the Rust command writes a
// signed sealed-box (SVFB v2) and ignores the extension, so this is purely a
// default.
const FRIENDS_BACKUP_EXTENSION = 'svfriends'
// Both the Ed25519 authenticity failure ("this backup belongs to a different
// identity") and the unseal failure ("decrypt failed: this backup belongs to a
// different identity") share this substring, so a forged/wrong-identity file
// maps to the friendly copy either way.
const DIFFERENT_IDENTITY_MARKER = 'belongs to a different identity'

type FriendsImportResult = { imported: number; updated: number }

export function IdentityCategory({ onRestoreIdentity }: IdentityCategoryProps) {
  const { identity, status, actions } = useIdentity()
  const reloadFriends = useFriendsStore((s) => s.load)
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const sessionActive = useSessionStore((s) => s.status === 'active')
  const sessionUnsaved = useSessionStore((s) => s.pendingSave !== null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copy = strings.settings.identity

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing local form state to async-loaded identity; the rule is aggressive on this hydrate-once pattern (same suppression as useIdentity.refresh).
    setName(identity?.display_name ?? '')
  }, [identity?.display_name])

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) clearTimeout(copyTimer.current)
    }
  }, [])

  const handleSave = useCallback(async () => {
    const trimmed = name.trim()
    if (!trimmed || trimmed === identity?.display_name) return
    setSubmitting(true)
    try {
      await actions.setDisplayName(trimmed)
      toast.success(copy.displayName.savedToast)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : copy.displayName.saveError
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }, [name, identity?.display_name, actions, copy.displayName])

  const handleCopy = useCallback(async () => {
    if (!identity) return
    try {
      await navigator.clipboard.writeText(identity.ed_pubkey_hex)
      setCopied(true)
      if (copyTimer.current !== null) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(strings.common.errors.copyToClipboard)
    }
  }, [identity])

  const handleExportFriends = useCallback(async () => {
    setBackupBusy(true)
    try {
      const path = await save({
        defaultPath: `${copy.friendsBackup.exportDefaultName}.${FRIENDS_BACKUP_EXTENSION}`,
        filters: [
          {
            name: copy.friendsBackup.fileFilterName,
            extensions: [FRIENDS_BACKUP_EXTENSION],
          },
        ],
      })
      if (path == null) return
      const count = await invoke<number>('friends_export', { path })
      toast.success(
        count === 0
          ? copy.friendsBackup.exportEmptyToast
          : copy.friendsBackup.exportedToast(count)
      )
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : copy.friendsBackup.exportErrorFallback
      toast.error(message)
    } finally {
      setBackupBusy(false)
    }
  }, [copy.friendsBackup])

  const handleImportFriends = useCallback(async () => {
    setBackupBusy(true)
    try {
      const picked = await open({
        multiple: false,
        directory: false,
        filters: [
          {
            name: copy.friendsBackup.fileFilterName,
            extensions: [FRIENDS_BACKUP_EXTENSION],
          },
        ],
      })
      const path = typeof picked === 'string' ? picked : null
      if (path == null) return
      const result = await invoke<FriendsImportResult>('friends_import', {
        path,
      })
      await reloadFriends()
      toast.success(
        copy.friendsBackup.importedToast(result.imported, result.updated)
      )
    } catch (err) {
      // The Rust command returns "decrypt failed: this backup belongs to a
      // different identity" when the file was sealed to another key; map that
      // to friendly copy instead of leaking the raw string.
      const raw = err instanceof Error ? err.message : String(err)
      toast.error(
        raw.includes(DIFFERENT_IDENTITY_MARKER)
          ? copy.friendsBackup.importDifferentIdentity
          : copy.friendsBackup.importErrorFallback
      )
    } finally {
      setBackupBusy(false)
    }
  }, [copy.friendsBackup, reloadFriends])

  const dirty = name.trim() !== (identity?.display_name ?? '').trim()
  const canSave = dirty && name.trim().length > 0 && !submitting

  return (
    <>
      <SettingsSection heading={copy.heading} hideHeading>
        <SettingsRow
          label={copy.displayName.label}
          help={copy.displayName.help}
          control={
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleSave()
              }}
              className="flex items-center gap-2"
            >
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={copy.displayName.placeholder}
                disabled={status !== 'ready' || submitting}
                maxLength={64}
                className="w-72"
                aria-label={copy.displayName.ariaLabel}
              />
              <Button
                type="submit"
                variant="default"
                className="h-9"
                disabled={!canSave}
                aria-disabled={!canSave}
              >
                {copy.displayName.saveCta}
              </Button>
            </form>
          }
        />
        <SettingsRow
          label={copy.publicKey.label}
          note={copy.publicKey.note}
          help={copy.publicKey.help}
          control={
            <div className="flex items-center gap-1">
              <code className="font-mono text-2xs break-all text-text-primary select-all">
                {identity?.ed_pubkey_hex ?? '…'}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                // The glyph, not its hover area, ends at the page's edge.
                className="-mr-1.5"
                onClick={() => void handleCopy()}
                disabled={!identity}
                aria-label={copy.publicKey.copyAriaLabel}
              >
                {copied ? (
                  <span aria-hidden="true" className="pixel-tick" />
                ) : (
                  <CopyIcon />
                )}
              </Button>
            </div>
          }
        />
      </SettingsSection>
      <SettingsSection heading={copy.recoveryHeading}>
        <SettingsRow
          label={copy.recoveryPhrase.label}
          help={copy.recoveryPhrase.help}
          note={
            sessionActive
              ? copy.recoveryPhrase.sessionHelp
              : sessionUnsaved
                ? copy.recoveryPhrase.savePendingHelp
                : copy.recoveryPhrase.note
          }
          control={
            <div className="flex items-center gap-2">
              {sessionActive || sessionUnsaved ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={leaving}
                  onClick={() => {
                    setLeaving(true)
                    void leaveForIdentityRecovery()
                      .catch(() =>
                        toast.error(
                          useSessionStore.getState().pendingSave
                            ? strings.session.errors.savePending
                            : strings.session.errors.leaveFailedFallback
                        )
                      )
                      .finally(() => setLeaving(false))
                  }}
                >
                  {sessionActive
                    ? copy.recoveryPhrase.leaveCta
                    : copy.recoveryPhrase.retrySaveCta}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRestoreIdentity?.()}
                disabled={!onRestoreIdentity}
              >
                {copy.recoveryPhrase.restoreCta}
              </Button>
            </div>
          }
        />
        <SettingsRow
          label={copy.friendsBackup.label}
          help={copy.friendsBackup.help}
          note={copy.friendsBackup.note}
          control={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleImportFriends()}
                disabled={backupBusy}
                aria-label={copy.friendsBackup.importAriaLabel}
              >
                {copy.friendsBackup.importCta}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleExportFriends()}
                disabled={backupBusy}
                aria-label={copy.friendsBackup.exportAriaLabel}
              >
                {copy.friendsBackup.exportCta}
              </Button>
            </div>
          }
        />
      </SettingsSection>
    </>
  )
}
