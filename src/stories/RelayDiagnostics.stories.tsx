import type { Meta, StoryObj } from '@storybook/react-vite'

import { RelayDiagnostics } from '@/components/RelayDiagnostics'
import type { RelayRow } from '@/lib/relayDiagnostics'

import { SettingsPage } from './settingsPage'

// F2 — the connection-diagnostics panel. Stories pass a fixed `rows` set so
// the panel is fully controlled (no trystero polling) — each story is a frozen
// snapshot of one relay-health state.

const meta = {
  title: 'Features/Settings/RelayDiagnostics',
  component: RelayDiagnostics,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <SettingsPage page="network">
        <Story />
      </SettingsPage>
    ),
  ],
} satisfies Meta<typeof RelayDiagnostics>

export default meta
type Story = StoryObj<typeof meta>

const ALL_CONNECTED: RelayRow[] = [
  { url: 'wss://nos.lol', status: 'connected', transport: 'nostr' },
  { url: 'wss://relay.primal.net', status: 'connected', transport: 'nostr' },
  { url: 'wss://relay.snort.social', status: 'connected', transport: 'nostr' },
]

const MIXED: RelayRow[] = [
  { url: 'wss://nos.lol', status: 'connected', transport: 'nostr' },
  { url: 'wss://offchain.pub', status: 'connecting', transport: 'nostr' },
  { url: 'wss://purplerelay.com', status: 'down', transport: 'nostr' },
]

const ALL_DOWN: RelayRow[] = [
  { url: 'wss://nos.lol', status: 'down', transport: 'nostr' },
  { url: 'wss://relay.primal.net', status: 'down', transport: 'nostr' },
]

// #47 C3 — the case the MQTT section exists for: every curated Nostr relay
// blocked while the pairing-time MQTT brokers connect fine.
const NOSTR_BLOCKED_MQTT_UP: RelayRow[] = [
  { url: 'wss://nos.lol', status: 'down', transport: 'nostr' },
  { url: 'wss://relay.primal.net', status: 'down', transport: 'nostr' },
  {
    url: 'wss://broker.emqx.io:8084/mqtt',
    status: 'connected',
    transport: 'mqtt',
  },
  {
    url: 'wss://broker.hivemq.com:8884/mqtt',
    status: 'connected',
    transport: 'mqtt',
  },
]

// Closed, the row answers "is it working?" on its own.
export const Closed: Story = {
  args: { rows: MIXED },
}

export const AllConnected: Story = {
  args: { rows: ALL_CONNECTED, defaultOpen: true },
}

export const Mixed: Story = {
  args: { rows: MIXED, defaultOpen: true },
}

export const AllDown: Story = {
  args: { rows: ALL_DOWN, defaultOpen: true },
}

export const NostrBlockedMqttConnected: Story = {
  args: { rows: NOSTR_BLOCKED_MQTT_UP, defaultOpen: true },
}

export const Empty: Story = {
  args: { rows: [] },
}
