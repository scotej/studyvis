import { useEffect, useState } from 'react'

import { Disclosure } from '@/components/Disclosure'
import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
} from '@/components/RecordTable'
import { SettingsRow, settingsRowChrome } from '@/components/SettingsRow'
import { cn } from '@/lib/utils'
import {
  snapshotAllRelayRows,
  type RelayRow,
  type RelayStatus,
} from '@/lib/relayDiagnostics'
import { strings } from '@/strings'

// F2 — live per-relay connection status for Settings → Network. trystero keeps
// one WebSocket per signaling relay; this reads their `readyState` on a modest
// tick while the panel is mounted (the panel only mounts when the Network
// settings category is open). Pure local read — no telemetry, no network call
// of our own. One row says how many are up, and opens to the full list. Color is
// never the sole signal: every dot is paired with a text status label and an
// aria-label, per DESIGN-SYSTEM §11.

const POLL_INTERVAL_MS = 2_000

export type RelayDiagnosticsProps = {
  // Test/Storybook seam: render a fixed row set instead of polling trystero.
  // When provided, the component is fully controlled and never polls.
  rows?: RelayRow[]
  // Test/Storybook seam: override the live snapshot source.
  snapshot?: () => RelayRow[]
  // Storybook uses this to keep the list inside the axe-core gate.
  defaultOpen?: boolean
}

export function RelayDiagnostics({
  rows,
  snapshot,
  defaultOpen = false,
}: RelayDiagnosticsProps) {
  if (rows) return <RelayList rows={rows} defaultOpen={defaultOpen} />
  return <LiveRelayList snapshot={snapshot} defaultOpen={defaultOpen} />
}

function LiveRelayList({
  snapshot,
  defaultOpen,
}: {
  snapshot?: () => RelayRow[]
  defaultOpen: boolean
}) {
  const take = snapshot ?? snapshotAllRelayRows
  const [live, setLive] = useState<RelayRow[]>(take)

  useEffect(() => {
    // Re-poll on a tick. The first read happens inside the interval's initial
    // tick scheduling plus the lazy useState initializer above, so we never
    // set state synchronously in the effect body.
    const id = setInterval(() => setLive(take()), POLL_INTERVAL_MS)
    return () => clearInterval(id)
    // `take` is derived from the `snapshot` prop; re-poll if it changes.
  }, [snapshot]) // eslint-disable-line react-hooks/exhaustive-deps

  return <RelayList rows={live} defaultOpen={defaultOpen} />
}

function RelayList({
  rows,
  defaultOpen,
}: {
  rows: RelayRow[]
  defaultOpen: boolean
}) {
  const copy = strings.settings.network.diagnostics
  if (rows.length === 0) {
    return <SettingsRow label={copy.label} help={copy.help} note={copy.empty} />
  }
  // #47 C3 — group by transport so the MQTT broker sockets (raced alongside
  // Nostr for pairing, PR-21) are visible: on a Nostr-blocked/MQTT-working
  // network the panel used to show everything down while pairing succeeded.
  const nostr = rows.filter((row) => row.transport === 'nostr')
  const mqtt = rows.filter((row) => row.transport === 'mqtt')
  const connected = rows.filter((row) => row.status === 'connected').length
  // The count answers "is it working?", so the full list waits behind the row
  // instead of pushing the settings under it off the page.
  return (
    <Disclosure
      summary={copy.label}
      value={
        <span className="flex items-center gap-2.5 text-text-primary tabular-nums">
          <StatusDot status={overall(rows)} />
          {copy.summary(connected, rows.length)}
        </span>
      }
      help={copy.help}
      defaultOpen={defaultOpen}
      summaryClassName={cn(settingsRowChrome, 'text-base font-medium')}
    >
      <div className="flex flex-col gap-4 pt-1 pb-3">
        {nostr.length > 0 ? (
          <TransportTable heading={copy.transport.nostr} rows={nostr} />
        ) : null}
        {mqtt.length > 0 ? (
          <TransportTable heading={copy.transport.mqtt} rows={mqtt} />
        ) : null}
        <p className="text-xs text-text-muted">{copy.privacy}</p>
      </div>
    </Disclosure>
  )
}

function overall(rows: RelayRow[]): RelayStatus {
  if (rows.some((row) => row.status === 'connected')) return 'connected'
  return rows.some((row) => row.status === 'connecting') ? 'connecting' : 'down'
}

function TransportTable({
  heading,
  rows,
}: {
  heading: string
  rows: RelayRow[]
}) {
  const copy = strings.settings.network.diagnostics
  return (
    <RecordTable
      aria-label={heading}
      columns={[{ label: heading }, { label: copy.statusHeading }]}
    >
      <RecordGroup>
        {rows.map((row) => (
          <RecordRow
            key={row.url}
            help={copy.help}
            name={
              // title: two long custom relay URLs can truncate identically;
              // hover reveals the full value without widening the row.
              <span
                className="block max-w-96 truncate font-mono text-xs"
                title={row.url}
              >
                {row.url}
              </span>
            }
          >
            <RecordCell className="w-44">
              <span className="flex items-center gap-2.5">
                <StatusDot
                  status={row.status}
                  label={copy.dotAriaLabel(row.url, copy.status[row.status])}
                />
                {copy.status[row.status]}
              </span>
            </RecordCell>
          </RecordRow>
        ))}
      </RecordGroup>
    </RecordTable>
  )
}

// Solid when something is happening and hollow when nothing is. Every dot has
// its word beside it, so the state never rests on color alone.
function StatusDot({ status, label }: { status: RelayStatus; label?: string }) {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'pixel-ring size-3.5 shrink-0',
        status === 'connected'
          ? 'edge-status-focused [--ring-fill:var(--status-focused)]'
          : status === 'connecting'
            ? 'edge-status-warning [--ring-fill:var(--status-warning)]'
            : 'edge-status-offline [--ring-fill:var(--bg-base)]'
      )}
    />
  )
}
