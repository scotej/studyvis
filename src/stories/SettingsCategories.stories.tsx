import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within, waitFor } from 'storybook/test'

import { AboutCategory } from '@/features/settings/categories/AboutCategory'
import { AdvancedCategory } from '@/features/settings/categories/AdvancedCategory'
import { AppearanceCategory } from '@/features/settings/categories/AppearanceCategory'
import { FriendsCategory } from '@/features/settings/categories/FriendsCategory'
import { IdentityCategory } from '@/features/settings/categories/IdentityCategory'
import { NetworkCategory } from '@/features/settings/categories/NetworkCategory'
import { NotificationsCategory } from '@/features/settings/categories/NotificationsCategory'
import { SessionsCategory } from '@/features/settings/categories/SessionsCategory'
import { ShortcutsCategory } from '@/features/settings/categories/ShortcutsCategory'
import { useUpdaterStore } from '@/features/updater'
import { useFriendsStore } from '@/stores/friendsStore'
import { useIdentityStore } from '@/stores/identityStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

import { SettingsPage } from './settingsPage'

// Each category renders its own data dependency (settings store, friends
// store, identity hook, etc.). Outside Tauri the Tauri-backed hooks fall
// through to safe empty states — which is exactly what makes these stories
// useful as a visual smoke check before each release.

const meta = {
  title: 'Features/Settings/Category',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

// The store looks for a saved identity once, as it loads. Outside Tauri it finds
// none, so wait for that before putting one in.
async function withIdentity() {
  await waitFor(() =>
    expect(useIdentityStore.getState().status).not.toBe('loading')
  )
  const { identity, status } = useIdentityStore.getState()
  useIdentityStore.setState({
    status: 'ready',
    identity: {
      version: 1,
      ed_pubkey_hex: '3f9a61c07be2d4585a10'.padEnd(64, '7c2e'),
      x_pubkey_hex: 'b'.repeat(64),
      display_name: 'Sam',
      created_at: 1,
      mnemonic_fingerprint: 'fixture',
    },
  })
  return () => useIdentityStore.setState({ status, identity })
}

const identityPage = () => (
  <SettingsPage page="identity">
    <IdentityCategory onRestoreIdentity={() => undefined} />
  </SettingsPage>
)

export const Identity: Story = {
  beforeEach: withIdentity,
  render: identityPage,
}

export const Friends: Story = {
  render: () => (
    <SettingsPage page="friends">
      <FriendsCategory />
    </SettingsPage>
  ),
}

export const Sessions: Story = {
  render: () => (
    <SettingsPage page="sessions">
      <SessionsCategory onOpenSession={() => {}} />
    </SettingsPage>
  ),
}

export const Appearance: Story = {
  render: () => (
    <SettingsPage page="appearance">
      <AppearanceCategory />
    </SettingsPage>
  ),
}

export const Notifications: Story = {
  render: () => (
    <SettingsPage page="notifications">
      <NotificationsCategory />
    </SettingsPage>
  ),
}

export const Shortcuts: Story = {
  render: () => (
    <SettingsPage page="shortcuts">
      <ShortcutsCategory />
    </SettingsPage>
  ),
}

export const Network: Story = {
  render: () => (
    <SettingsPage page="network">
      <NetworkCategory />
    </SettingsPage>
  ),
}

export const Advanced: Story = {
  render: () => (
    <SettingsPage page="advanced">
      <AdvancedCategory />
    </SettingsPage>
  ),
}

export const About: Story = {
  render: () => (
    <SettingsPage page="about">
      <AboutCategory />
    </SettingsPage>
  ),
}

export const IdentityDuringSession: Story = {
  beforeEach: async () => {
    const restore = await withIdentity()
    useSessionStore.setState({
      status: 'active',
      leave: async () => {
        useSessionStore.getState().markEnded()
      },
    })
    return () => {
      useSessionStore.getState().reset()
      restore()
    }
  },
  render: identityPage,
}

export const LeaveSessionBeforeIdentityChange: Story = {
  ...IdentityDuringSession,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', {
        name: strings.settings.identity.recoveryPhrase.leaveCta,
      })
    )
    await waitFor(() => expect(useSessionStore.getState().status).toBe('ended'))
  },
}

export const RetrySessionSaveBeforeIdentityChange: Story = {
  ...Identity,
  beforeEach: async () => {
    const restore = await withIdentity()
    useSessionStore.getState().reset()
    useSessionStore.getState().setPendingSave(async () => {
      useSessionStore.getState().setPendingSave(null)
    })
    return () => {
      useSessionStore.getState().setPendingSave(null)
      useSessionStore.getState().reset()
      restore()
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const copy = strings.settings.identity.recoveryPhrase
    await expect(canvas.getByText(copy.savePendingHelp)).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: copy.retrySaveCta })
    )
    await waitFor(() =>
      expect(useSessionStore.getState().pendingSave).toBeNull()
    )
    await waitFor(() =>
      expect(
        canvas.queryByRole('button', { name: copy.retrySaveCta })
      ).toBeNull()
    )
  },
}

// Your own relays, open, with a line that isn't a relay and a saved server.
export const NetworkOwnRelays: Story = {
  ...Network,
  beforeEach: async () => {
    await useSettingsStore.getState().hydrate()
    const { values } = useSettingsStore.getState()
    useSettingsStore.setState({
      values: {
        ...values,
        customRelayUrls: ['wss://relay.example.com', 'relay.example.com'],
        turnServer: {
          url: 'turn:turn.example.com:3478',
          username: 'sam',
          credential: 'fixture',
        },
      },
    })
    return () => useSettingsStore.setState({ values })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByText(strings.settings.network.advanced.toggleLabel)
    )
    await expect(
      await canvas.findByRole('textbox', {
        name: strings.settings.network.advanced.turn.urlAriaLabel,
      })
    ).toBeVisible()
  },
}

// The system said no, so the warning stays in view whatever the cursor is on.
export const NotificationsBlocked: Story = {
  ...Notifications,
  beforeEach: () => {
    const real = window.Notification
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { permission: 'denied' },
    })
    return () =>
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: real,
      })
  },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByText(
        strings.settings.notifications.systemPermission.deniedHelp
      )
    ).toBeVisible()
  },
}

function updaterState(
  state: Partial<ReturnType<typeof useUpdaterStore.getState>>
): Story {
  return {
    ...About,
    beforeEach: () => {
      const before = useUpdaterStore.getState()
      useUpdaterStore.setState(state)
      return () => useUpdaterStore.setState(before)
    },
  }
}

export const UpdateDownloading = updaterState({
  status: 'downloading',
  version: '9.9.0',
  percent: 45,
})

export const UpdateReady = updaterState({ status: 'ready', version: '9.9.0' })

export const UpdateBlocked = updaterState({
  status: 'blocked',
  version: '9.9.0',
})

export const UpdateCheckFailed = updaterState({
  status: 'error',
  errorKind: 'check',
})

// axe reads the colors after the play function, so wait out the fade.
async function openPrompt(name: string) {
  const dialog = await within(document.body).findByRole('dialog', { name })
  await waitFor(() => expect(getComputedStyle(dialog).opacity).toBe('1'))
  return within(dialog)
}

// The two prompts, over the list they came from.
export const RemoveFriend: Story = {
  ...Friends,
  beforeEach: () => {
    const { friends } = useFriendsStore.getState()
    useFriendsStore.setState({
      friends: ['Alice', 'Bartholomew Featherstonehaugh-Cholmondeley'].map(
        (display_name, i) => ({
          ed_pubkey_hex: `${i + 1}`.repeat(64),
          x_pubkey_hex: 'a'.repeat(64),
          display_name,
          paired_at: Date.UTC(2026, 0, 9),
          last_studied_with: null,
        })
      ),
    })
    return () => useFriendsStore.setState({ friends })
  },
  play: async ({ canvasElement }) => {
    const copy = strings.settings.friends
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: copy.removeAriaLabel('Alice'),
      })
    )
    const prompt = await openPrompt(copy.confirm.title)
    await expect(prompt.getByText(copy.confirm.body('Alice'))).toBeVisible()
  },
}

export const DeleteSession: Story = {
  ...Sessions,
  beforeEach: () => {
    const host = window as { __TAURI_INTERNALS__?: unknown }
    const before = host.__TAURI_INTERNALS__
    const started_at = Date.now() - 26 * 60 * 60_000
    const session = {
      id: 'yesterday',
      started_at,
      ended_at: started_at + 95 * 60_000,
      total_minutes: 95,
      peer_pubkeys: JSON.stringify(['a'.repeat(64)]),
      declared_topic: 'Cell biology',
      score: 92,
      focused_pct: 0.92,
      generated_at: started_at,
      confident_samples: 12,
      skipped_samples: 0,
      ai_enabled: 1,
    }
    host.__TAURI_INTERNALS__ = {
      invoke: async (cmd: string) =>
        cmd === 'sessions_list' ? [session] : null,
    }
    return () => {
      if (before === undefined) delete host.__TAURI_INTERNALS__
      else host.__TAURI_INTERNALS__ = before
    }
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', {
        name: /^Delete session 1 /,
      })
    )
    const prompt = await openPrompt(
      strings.settings.sessions.delete.confirmTitle
    )
    await expect(prompt.getByText('Cell biology')).toBeVisible()
  },
}
