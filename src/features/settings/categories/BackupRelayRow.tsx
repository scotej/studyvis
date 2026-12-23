import { useState, useSyncExternalStore } from 'react'
import { invoke } from '@tauri-apps/api/core'

import { SettingsRow } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  managedTurn,
  managedTurnLoginTicket,
  type ManagedTurnSnapshot,
} from '@/lib/managedTurn'
import { useIdentity } from '@/features/identity'
import { useSettingsStore, type TurnPreference } from '@/stores/settingsStore'
import { strings } from '@/strings'
import type { BrokerProvider } from '../../../../services/turn-broker/protocol'

type BackupRelayViewProps = {
  snapshot: ManagedTurnSnapshot
  enabled: boolean
  hasIdentity: boolean
  preference: TurnPreference
  busy?: boolean
  failed?: boolean
  onEnable: (enabled: boolean) => void
  onLogin: (provider: BrokerProvider) => void
  onConfirm: () => void
  onCancel: () => void
  onRefresh: () => void
  onUnlink: (provider: BrokerProvider, subject: string) => void
}

export function BackupRelayView({
  snapshot,
  enabled,
  hasIdentity,
  preference,
  busy = false,
  failed = false,
  onEnable,
  onLogin,
  onConfirm,
  onCancel,
  onRefresh,
  onUnlink,
}: BackupRelayViewProps) {
  const copy = strings.settings.network.backup
  const waiting = snapshot.login !== null && snapshot.pendingAccount === null
  const errorMessage =
    snapshot.error === 'conflict'
      ? copy.conflict
      : snapshot.error === 'rate_limited'
        ? copy.rateLimited
        : copy.error
  const status = !hasIdentity
    ? copy.identityRequired
    : !enabled
      ? copy.disabled
      : failed || snapshot.error
        ? errorMessage
        : snapshot.status === 'checking'
          ? copy.checking
          : waiting
            ? copy.waiting
            : preference === 'never'
              ? copy.never
              : snapshot.approved
                ? snapshot.relayEnabled && snapshot.freeOnlyConfirmed
                  ? copy.ready
                  : copy.approved
                : snapshot.accounts.length
                  ? copy.pending
                  : !snapshot.providers.github && !snapshot.providers.google
                    ? copy.unavailable
                    : copy.signInHelp
  const active = enabled && hasIdentity
  return (
    <>
      <SettingsRow
        label={copy.label}
        help={copy.help}
        note={
          <>
            <span role="status" className="block">
              {status}
            </span>
            {active &&
            (!snapshot.relayEnabled || !snapshot.freeOnlyConfirmed) ? (
              <span className="block">{copy.freeOnly}</span>
            ) : null}
          </>
        }
        control={
          <div className="flex items-center gap-4">
            {active ? (
              <Button
                size="sm"
                variant="outline"
                onClick={onRefresh}
                disabled={busy || waiting}
              >
                {copy.retry}
              </Button>
            ) : null}
            <Switch
              checked={enabled}
              disabled={!hasIdentity || busy}
              onCheckedChange={onEnable}
              aria-label={copy.enabled}
            />
          </div>
        }
      />
      {active && snapshot.pendingAccount ? (
        <SettingsRow
          label={snapshot.pendingAccount.label}
          note={copy.confirmHelp}
          help={copy.linkNote}
          control={
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={onCancel}
                disabled={busy}
              >
                {copy.cancel}
              </Button>
              <Button size="sm" onClick={onConfirm} disabled={busy}>
                {copy.confirm}
              </Button>
            </div>
          }
        />
      ) : null}
      {active
        ? snapshot.accounts.map((account) => (
            <SettingsRow
              key={`${account.provider}:${account.subject}`}
              label={account.label}
              note={
                <>
                  <span className="block break-all">
                    {copy.accountId}: {account.provider}:{account.subject}
                  </span>
                  <span className="block">{copy.unlinkHelp}</span>
                </>
              }
              help={copy.linkedHelp}
              control={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onUnlink(account.provider, account.subject)}
                  disabled={busy}
                >
                  {copy.unlink}
                </Button>
              }
            />
          ))
        : null}
      {active && !snapshot.pendingAccount ? (
        <SettingsRow
          label={copy.accountLabel}
          note={copy.linkNote}
          help={copy.signInHelp}
          control={
            <div className="flex gap-2">
              {waiting ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onCancel}
                  disabled={busy}
                >
                  {copy.cancel}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() => onLogin('google')}
                disabled={busy || waiting || !snapshot.providers.google}
                aria-label={copy.google}
              >
                {copy.googleCta}
              </Button>
              <Button
                size="sm"
                // The next step until an account is linked, then one of two
                // ways to add another.
                variant={snapshot.accounts.length > 0 ? 'outline' : 'default'}
                onClick={() => onLogin('github')}
                disabled={busy || waiting || !snapshot.providers.github}
                aria-label={copy.github}
              >
                {copy.githubCta}
              </Button>
            </div>
          }
        />
      ) : null}
    </>
  )
}

export function BackupRelayRow() {
  const { identity, status } = useIdentity()
  const key = status === 'ready' ? (identity?.ed_pubkey_hex ?? null) : null
  const enabled = useSettingsStore(
    (state) => key !== null && state.values.managedTurnIdentities.includes(key)
  )
  const preference = useSettingsStore((state) => state.values.turnPreference)
  const setEnabled = useSettingsStore((state) => state.setManagedTurnEnabled)
  const snapshot = useSyncExternalStore(
    managedTurn.subscribe,
    managedTurn.getSnapshot,
    managedTurn.getSnapshot
  )
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    setFailed(false)
    void action()
      .catch(() => setFailed(true))
      .finally(() => setBusy(false))
  }
  const startLogin = async (provider: BrokerProvider) => {
    const ticket = managedTurnLoginTicket(
      await managedTurn.startLogin(provider)
    )
    if (!ticket) throw new Error('invalid login')
    await invoke('system_open_turn_login', { ticket })
  }
  return (
    <BackupRelayView
      snapshot={snapshot}
      enabled={enabled}
      hasIdentity={key !== null}
      preference={preference}
      busy={busy}
      failed={failed}
      onEnable={(value) => {
        if (key) run(() => setEnabled(key, value))
      }}
      onLogin={(provider) => run(() => startLogin(provider))}
      onConfirm={() => run(() => managedTurn.confirmLogin())}
      onCancel={() => managedTurn.cancelLogin()}
      onRefresh={() => run(() => managedTurn.refreshStatus())}
      onUnlink={(provider, subject) =>
        run(() => managedTurn.unlink(provider, subject))
      }
    />
  )
}
