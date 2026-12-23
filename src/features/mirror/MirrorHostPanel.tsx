import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { moveCursor } from '@/components/cursor'
import { CursorScope } from '@/components/CursorScope'
import { DialogueText } from '@/components/DialogueBox'
import { Disclosure } from '@/components/Disclosure'
import { PairQrCode } from '@/components/PairQrCode'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'
import type { MirrorDiagnostic } from './runtime'
import { hasLanAddress, reachableAddresses } from './addresses'
import type { MirrorConfig } from './wire'

// A phone scans this from a hand's width away, so it is smaller than the
// pairing code that a webcam has to read across a desk.
const QR_SIZE = 192

// A value to read or copy, not to edit: a dark plate with no frame until it has
// the focus.
const FACT = 'edge-none hover:edge-none focus-visible:edge-accent-cursor'

const DISCLOSURE_SUMMARY = 'min-h-9 text-sm font-medium'

export type MirrorHostPanelProps = {
  config: MirrorConfig | null
  starting: boolean
  connected: boolean
  takeover: boolean
  diagnostic?: MirrorDiagnostic | null
  onStart: () => Promise<void>
  onStop: () => Promise<void>
}

export function MirrorHostPanel({
  config,
  starting,
  connected,
  takeover,
  diagnostic = null,
  onStart,
  onStop,
}: MirrorHostPanelProps) {
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const [stopping, setStopping] = useState(false)
  const [selected, setSelected] = useState<{
    generation: string
    url: string
  } | null>(null)
  const copy = strings.mirror
  const addresses = config ? reachableAddresses(config) : []
  const chosen =
    (selected && selected.generation === config?.generation
      ? addresses.find((address) => address.url === selected.url)
      : undefined) ?? addresses[0]
  const url = chosen?.url
  const certificateUrl =
    chosen?.certificateUrl ??
    config?.certificateUrls?.[0] ??
    config?.certificateUrl
  const expired = config !== null && now >= config.expiresAt
  useEffect(() => {
    if (!config) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [config])
  const start = async () => {
    setError(null)
    try {
      await onStart()
    } catch {
      setError(copy.failed)
    }
  }
  const copyLink = async (url: string, certificate = false) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(certificate ? copy.certificateCopied : copy.copied)
    } catch {
      toast.error(copy.copyFailed)
    }
  }
  const stop = async (restart = false) => {
    setStopping(true)
    setError(null)
    try {
      await onStop()
      if (restart) await onStart()
    } catch {
      setError(restart ? copy.failed : copy.stopFailed)
    } finally {
      setStopping(false)
    }
  }
  const alert = error ? (
    <p role="alert" className="text-sm text-status-alerted">
      {error}
    </p>
  ) : null

  if (!config || expired)
    return (
      <div className="flex flex-col gap-4 text-text-secondary">
        <div className="flex items-center gap-5">
          <span className="pixel-notch flex size-28 shrink-0 items-center justify-center bg-bg-sunk [--step:3px]">
            <Sprite name="companion" size="xl" />
          </span>
          {expired ? (
            <div role="status">
              <DialogueText text={copy.expired} />
            </div>
          ) : (
            <div>
              <DialogueText text={copy.intro} />
            </div>
          )}
        </div>
        {alert}
        <div className="flex justify-end">
          {expired ? (
            <Button
              disabled={starting || stopping}
              onClick={() => void stop(true)}
            >
              {copy.restart}
            </Button>
          ) : (
            <Button onClick={() => void start()} disabled={starting}>
              {starting ? copy.starting : copy.start}
            </Button>
          )}
        </div>
      </div>
    )

  return (
    <div className="flex flex-col gap-4 text-text-secondary">
      {alert}
      <div className="flex flex-col gap-1">
        <p
          role="status"
          className="flex items-center gap-2.5 text-base font-medium text-text-primary"
        >
          <span
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0',
              connected
                ? 'pixel-notch bg-status-online'
                : 'pixel-ring edge-status-offline [--ring-fill:var(--bg-raised)]'
            )}
          />
          {connected ? copy.connected : copy.waiting}
        </p>
        {takeover ? <p className="text-sm">{copy.takeover}</p> : null}
        {!hasLanAddress(config) ? (
          <p role="alert" className="text-sm text-status-alerted">
            {copy.loopbackOnly}
          </p>
        ) : null}
        {diagnostic && !connected ? (
          <p role="status" className="text-sm text-status-alerted">
            {diagnostic.problem === 'blocked_network'
              ? copy.blockedNetwork(diagnostic.address)
              : copy.certificateRejected(diagnostic.address)}
          </p>
        ) : null}
      </div>
      <div className="flex gap-5">
        {url ? (
          <PairQrCode value={url} label={copy.link} size={QR_SIZE} />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
          {url ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="mirror-url">{copy.link}</Label>
              <Input
                id="mirror-url"
                readOnly
                value={url}
                aria-describedby="mirror-url-help"
                onFocus={(event) => event.currentTarget.select()}
                className={FACT}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void copyLink(url)}
                className="self-start"
              >
                {copy.copy}
              </Button>
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mirror-password">{copy.password}</Label>
            <Input
              id="mirror-password"
              readOnly
              value={config.password}
              className={cn(FACT, 'h-11 font-mono text-xl font-semibold')}
            />
          </div>
        </div>
      </div>
      {url ? (
        <p id="mirror-url-help" className="text-sm text-text-muted">
          {copy.linkHelp}
        </p>
      ) : null}
      {/* The pop-up's margin is narrower than a page's, so the cursor hangs
          closer to the names. */}
      <CursorScope>
        <div
          className="flex flex-col gap-1"
          onKeyDown={(event) => {
            if (moveCursor(event)) event.preventDefault()
          }}
        >
          {addresses.length > 1 ? (
            <Disclosure
              summary={copy.otherAddresses}
              summaryClassName={DISCLOSURE_SUMMARY}
            >
              <div className="flex flex-col gap-2 pt-2 pb-3">
                <p className="text-sm text-text-muted">
                  {copy.otherAddressesHelp}
                </p>
                <ul className="flex flex-col gap-2">
                  {addresses.map((address) => (
                    <li
                      key={address.url}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-mono text-sm text-text-primary">
                        {address.host}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={address.url === url}
                        aria-label={`${copy.useAddress}: ${address.host}`}
                        onClick={() =>
                          config &&
                          setSelected({
                            generation: config.generation,
                            url: address.url,
                          })
                        }
                      >
                        {address.url === url
                          ? copy.usingAddress
                          : copy.useAddress}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            </Disclosure>
          ) : null}
          <Disclosure
            summary={copy.certificateSetup}
            summaryClassName={DISCLOSURE_SUMMARY}
          >
            <div className="flex flex-col items-start gap-3 pt-2 pb-3">
              <p className="text-sm text-text-muted">{copy.certificate}</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void copyLink(certificateUrl ?? config.certificateUrl, true)
                }
              >
                {copy.certificateDownload}
              </Button>
              <div className="flex w-full flex-col gap-1.5">
                <Label htmlFor="mirror-fingerprint">{copy.fingerprint}</Label>
                <Input
                  id="mirror-fingerprint"
                  readOnly
                  value={config.fingerprint}
                  className={cn(FACT, 'font-mono text-xs')}
                />
              </div>
            </div>
          </Disclosure>
          {!connected ? (
            <Disclosure
              summary={copy.troubleshooting}
              summaryClassName={DISCLOSURE_SUMMARY}
            >
              <ul className="flex [list-style-type:square] flex-col gap-2 pt-2 pb-3 pl-5 text-sm text-text-muted">
                {copy.troubleshootingSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </Disclosure>
          ) : null}
        </div>
      </CursorScope>
      <div className="flex justify-end">
        <Button
          variant="secondary"
          disabled={stopping}
          onClick={() => void stop()}
        >
          {copy.stop}
        </Button>
      </div>
    </div>
  )
}
