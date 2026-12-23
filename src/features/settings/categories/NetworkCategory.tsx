import { useState } from 'react'

import { Disclosure } from '@/components/Disclosure'
import { RelayDiagnostics } from '@/components/RelayDiagnostics'
import {
  SettingsRow,
  SettingsSection,
  settingsRowChrome,
} from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Stepper } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import {
  isValidRelayUrl,
  isValidTurnUrl,
  useSettingsStore,
  type TurnPreference,
} from '@/stores/settingsStore'
import { probeTurnServer } from '@/lib/turnProbe'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'
import { BackupRelayRow } from './BackupRelayRow'

const TURN_PREFERENCES: ReadonlyArray<{
  value: TurnPreference
  label: string
}> = [
  { value: 'auto', label: strings.settings.network.preference.options.auto },
  {
    value: 'always',
    label: strings.settings.network.preference.options.always,
  },
  { value: 'never', label: strings.settings.network.preference.options.never },
]

export function NetworkCategory() {
  const turn = useSettingsStore((s) => s.values.turnPreference)
  const setTurn = useSettingsStore((s) => s.setTurnPreference)
  const copy = strings.settings.network

  return (
    <SettingsSection heading={copy.heading} hideHeading>
      <SettingsRow
        label={copy.about.label}
        help={copy.about.help}
        control={
          <span className="text-sm text-text-primary">{copy.about.value}</span>
        }
      />
      <RelayDiagnostics />
      <SettingsRow
        label={copy.preference.label}
        help={copy.preference.help}
        control={
          <Stepper
            value={turn}
            onValueChange={(next) => void setTurn(next)}
            options={TURN_PREFERENCES}
            aria-label={copy.preference.ariaLabel}
          />
        }
      />
      <BackupRelayRow />
      <OwnRelays />
    </SettingsSection>
  )
}

// #47 C5 — probe outcome for the Test-connection affordance. 'idle' renders
// nothing; the other states render a status line under the row's name.
type TurnTestState =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'success'; ms: number }
  | { kind: 'failed'; message: string }

// F3 — Advanced disclosure for user-supplied relay URLs + one TURN server.
// Default-collapsed so the calm default surface is unchanged; the inputs start
// empty (STUN-only, built-in relays) on a fresh install. What has been typed
// lives here, above the disclosure, because closing it takes the rows away.
function OwnRelays() {
  const copy = strings.settings.network.advanced
  const turnCopy = copy.turn

  const storedRelays = useSettingsStore((s) => s.values.customRelayUrls)
  const setCustomRelayUrls = useSettingsStore((s) => s.setCustomRelayUrls)
  const [relays, setRelays] = useState(() => storedRelays.join('\n'))

  const storedTurn = useSettingsStore((s) => s.values.turnServer)
  const preference = useSettingsStore((s) => s.values.turnPreference)
  const setTurnServer = useSettingsStore((s) => s.setTurnServer)
  const [url, setUrl] = useState(() => storedTurn?.url ?? '')
  const [username, setUsername] = useState(() => storedTurn?.username ?? '')
  const [credential, setCredential] = useState(
    () => storedTurn?.credential ?? ''
  )
  const [test, setTest] = useState<TurnTestState>({ kind: 'idle' })

  // Any non-blank line that isn't a wss:// URL will be dropped on save —
  // flag it so the user isn't left wondering why a relay vanished.
  const relaysInvalid = relays
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .some((l) => l.length > 0 && !isValidRelayUrl(l))

  const commitTurn = () => void setTurnServer({ url, username, credential })

  const urlInvalid = url.trim().length > 0 && !isValidTurnUrl(url)
  const testable =
    isValidTurnUrl(url) &&
    username.trim().length > 0 &&
    credential.trim().length > 0

  const handleTest = () => {
    setTest({ kind: 'testing' })
    void probeTurnServer({ url, username, credential }).then((result) => {
      if (result.ok) {
        setTest({ kind: 'success', ms: result.ms })
        return
      }
      setTest({
        kind: 'failed',
        message:
          result.reason === 'timeout'
            ? turnCopy.test.timeout
            : result.reason === 'no-relay-candidate'
              ? turnCopy.test.noRelay
              : turnCopy.test.errorFallback,
      })
    })
  }

  return (
    <Disclosure
      summary={copy.toggleLabel}
      help={copy.toggleHelp}
      summaryClassName={cn(settingsRowChrome, 'text-base font-medium')}
    >
      <div className="flex flex-col gap-5 pt-1">
        <SettingsRow
          label={copy.relays.label}
          help={copy.relays.help}
          note={
            <>
              {copy.relays.note}
              {relaysInvalid ? (
                <span role="alert" className="block text-status-alerted">
                  {copy.relays.invalid}
                </span>
              ) : null}
            </>
          }
          stack
          className="pt-0"
          control={
            <Textarea
              id="custom-relays"
              value={relays}
              onChange={(e) => setRelays(e.target.value)}
              onBlur={() => void setCustomRelayUrls(relays)}
              placeholder={copy.relays.placeholder}
              aria-label={copy.relays.ariaLabel}
              aria-invalid={relaysInvalid || undefined}
              spellCheck={false}
              className="font-mono text-xs"
              rows={3}
            />
          }
        />
        <SettingsSection heading={turnCopy.label}>
          <SettingsRow
            label={turnCopy.urlLabel}
            help={turnCopy.help}
            note={
              urlInvalid ? (
                <span role="alert" className="text-status-alerted">
                  {turnCopy.invalidUrl}
                </span>
              ) : null
            }
            control={
              <Input
                id="turn-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={commitTurn}
                placeholder={turnCopy.urlPlaceholder}
                aria-label={turnCopy.urlAriaLabel}
                aria-invalid={urlInvalid || undefined}
                spellCheck={false}
                className="w-80"
              />
            }
          />
          <SettingsRow
            label={turnCopy.usernameLabel}
            help={turnCopy.help}
            control={
              <Input
                id="turn-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onBlur={commitTurn}
                aria-label={turnCopy.usernameAriaLabel}
                spellCheck={false}
                className="w-80"
              />
            }
          />
          <SettingsRow
            label={turnCopy.credentialLabel}
            help={turnCopy.help}
            control={
              <Input
                id="turn-credential"
                type="password"
                value={credential}
                onChange={(e) => setCredential(e.target.value)}
                onBlur={commitTurn}
                aria-label={turnCopy.credentialAriaLabel}
                spellCheck={false}
                className="w-80"
              />
            }
          />
          <SettingsRow
            label={turnCopy.test.label}
            help={turnCopy.test.help}
            note={
              <>
                {test.kind === 'success' ? (
                  <span role="status" className="block text-status-focused">
                    {turnCopy.test.success((test.ms / 1000).toFixed(1))}
                  </span>
                ) : null}
                {test.kind === 'failed' ? (
                  <span role="status" className="block text-status-warning">
                    {test.message}
                  </span>
                ) : null}
                {storedTurn !== null ? (
                  <span
                    className={cn(
                      'block',
                      preference !== 'never' && 'text-status-focused'
                    )}
                  >
                    {preference === 'never'
                      ? turnCopy.disabled
                      : turnCopy.active}
                  </span>
                ) : null}
                {turnCopy.note}
              </>
            }
            control={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTest}
                disabled={!testable || test.kind === 'testing'}
                aria-label={turnCopy.test.ariaLabel}
              >
                {test.kind === 'testing'
                  ? turnCopy.test.testing
                  : turnCopy.test.cta}
              </Button>
            }
          />
        </SettingsSection>
      </div>
    </Disclosure>
  )
}
