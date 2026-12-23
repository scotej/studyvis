import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within, waitFor } from 'storybook/test'

import { MirrorSession } from '@/features/mirror/MirrorSession'
import type {
  BrowserConnection,
  BrowserConnectionState,
} from '@/features/mirror/browserConnection'
import type { MirrorSessionSnapshot } from '@/features/mirror/sessionBridge'
import { strings } from '@/strings'

import { rowName } from './rowName'

const SELF = 'a'.repeat(64)
const ALICE = 'b'.repeat(64)
const BLAKE = 'c'.repeat(64)
const START = Date.now() - 25 * 60_000
const snapshot: MirrorSessionSnapshot = {
  version: 1,
  sessionId: 'mirror-story-session',
  status: 'active',
  self: { edPubkeyHex: SELF, displayName: 'You' },
  startedAt: START,
  elapsedMs: 25 * 60_000,
  declaredTopic: 'Linear algebra',
  aiEnabled: true,
  aiAvailable: true,
  aiEnableNeedsConsent: false,
  aiStatus: 'paused',
  aiAction: null,
  peers: {
    alice: {
      peerId: 'alice',
      hasStream: false,
      ptt: false,
      reconnecting: false,
      edPubkeyHex: ALICE,
      displayName: 'Alice',
      joinedAt: START,
    },
    blake: {
      peerId: 'blake',
      hasStream: false,
      ptt: false,
      reconnecting: true,
      edPubkeyHex: BLAKE,
      displayName: 'Blake',
      joinedAt: START,
    },
  },
  names: { [SELF]: 'You', [ALICE]: 'Alice', [BLAKE]: 'Blake' },
  tiles: [
    {
      key: 'self:camera',
      peerId: null,
      name: 'You',
      local: true,
      variant: 'camera',
      state: 'focused',
      ptt: false,
      cameraOff: false,
    },
    {
      key: 'alice:camera',
      peerId: 'alice',
      name: 'Alice',
      local: false,
      variant: 'camera',
      state: 'connecting',
      ptt: false,
      cameraOff: false,
    },
    {
      key: 'blake:camera',
      peerId: 'blake',
      name: 'Blake',
      local: false,
      variant: 'camera',
      state: 'reconnecting',
      ptt: false,
      cameraOff: false,
    },
  ],
  hadAnyPeer: true,
  cameraOn: true,
  pttActive: false,
  pttFriendsAccelerator: 'CmdOrCtrl+[',
  screenSharing: false,
  audit: [
    {
      seq: 1,
      name: 'Alice',
      description: 'joined',
      ts: START,
      iconKind: 'joined',
    },
  ],
  notes: [
    {
      id: 'note-1',
      fromEdPubkeyHex: ALICE,
      mine: false,
      text: 'Ready for problem four?',
      ts: START,
    },
  ],
  images: [],
  chat: {
    directMessages: {},
    aiMessages: [],
    aiSending: false,
    directSending: false,
  },
  pomodoro: {
    phase: 'work-25',
    preset: '25/5',
    endsAt: Date.now() + 18 * 60_000,
    iAmBroadcaster: true,
    broadcasterName: 'You',
  },
  warning: null,
  breakEndsAt: null,
  canInvite: true,
  sessionFull: false,
  friends: [
    {
      ed_pubkey_hex: 'd'.repeat(64),
      x_pubkey_hex: 'e'.repeat(64),
      display_name: 'Devin',
      paired_at: START,
      last_studied_with: null,
    },
  ],
  onlineFriends: ['d'.repeat(64)],
}

function connection(
  patch: Partial<BrowserConnectionState> = {}
): BrowserConnection {
  const state: BrowserConnectionState = {
    status: 'connected',
    snapshot,
    report: null,
    streams: {},
    error: null,
    ...patch,
  }
  return {
    getState: () => state,
    subscribe: () => () => {},
    pair: fn(async () => {}),
    sendControl: fn(),
    requestControl: fn(async () => true),
    setCapture: fn(),
    disconnect: fn(),
  }
}

const meta = {
  title: 'Session/BrowserCompanion',
  component: MirrorSession,
  parameters: { layout: 'fullscreen' },
  args: { connection: connection() },
} satisfies Meta<typeof MirrorSession>
export default meta
type Story = StoryObj<typeof meta>

export const Connected: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', {
        name: strings.session.camera.toggleAriaLabel,
      })
    )
    await expect(args.connection.sendControl).toHaveBeenCalledWith({
      type: 'camera',
      on: false,
    })
  },
}
// A camera and a microphone made of nothing, so the story can go past the
// permission prompt anywhere it runs.
function stubCapture() {
  const devices = navigator.mediaDevices
  const original = devices.getUserMedia
  devices.getUserMedia = async () => {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    context?.fillRect(0, 0, canvas.width, canvas.height)
    const audio = new AudioContext().createMediaStreamDestination()
    return new MediaStream([
      ...canvas.captureStream().getVideoTracks(),
      ...audio.stream.getAudioTracks(),
    ])
  }
  return () => {
    devices.getUserMedia = original
  }
}

// On camera with the mic held open: the box is gone and the video has its room.
export const OnCamera: Story = {
  beforeEach: stubCapture,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', { name: strings.mirror.enableMedia })
    )
    const keepOn = canvas.getByRole('button', {
      name: strings.mirror.keepMicrophoneOn,
    })
    await waitFor(() => expect(keepOn).toBeEnabled())
    await userEvent.click(keepOn)
    await expect(
      canvas.getByRole('button', { name: strings.mirror.muteMicrophone })
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(
      canvas.queryByRole('button', { name: strings.mirror.enableMedia })
    ).toBeNull()
  },
}
export const CrowdedControls: Story = {
  args: {
    connection: connection({
      snapshot: { ...snapshot, aiStatus: 'unconfigured', screenSharing: true },
    }),
  },
  play: async ({ canvasElement }) => {
    const footer = canvasElement.querySelector('footer')!
    if (window.innerWidth < 1024) return
    const groups = [...footer.children].map((child) =>
      child.getBoundingClientRect()
    )
    await expect(
      Math.abs(
        groups[0]!.y +
          groups[0]!.height / 2 -
          groups[1]!.y -
          groups[1]!.height / 2
      )
    ).toBeLessThan(1)
    await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
  },
}
export const OfflineReview: Story = {
  args: {
    connection: connection({
      status: 'disconnected',
      snapshot: { ...snapshot, offlineImagesOmitted: true },
    }),
  },
}
export const Reconnecting: Story = {
  args: {
    connection: connection({ status: 'connecting', resuming: true }),
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(strings.mirror.reconnecting)
    ).toBeVisible()
    await expect(
      within(canvasElement).queryByLabelText(strings.mirror.password)
    ).toBeNull()
  },
}
export const NotificationsDialog: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', { name: strings.mirror.notifications })
    )
    const body = within(canvasElement.ownerDocument.body)
    // The dialog fades in from opacity 0; wait for it rather than sample it.
    const dialog = await body.findByRole('dialog', {
      name: strings.mirror.notificationsTitle,
    })
    await waitFor(() => expect(dialog).toBeVisible())
    await expect(
      body.queryByRole('dialog', { name: strings.mirror.controls })
    ).toBeNull()
  },
}
export const SettingsDialog: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', { name: strings.settings.openAriaLabel })
    )
    const body = within(canvasElement.ownerDocument.body)
    const dialog = within(
      await body.findByRole('dialog', { name: strings.mirror.controls })
    )
    // The cursor is on the row in use.
    await userEvent.click(
      rowName(canvasElement.ownerDocument, strings.mirror.screenRow)
    )
    await expect(
      dialog.getByRole('textbox', { name: strings.mirror.topic })
    ).toHaveValue('Linear algebra')
  },
}
export const AiConsentDialog: Story = {
  args: {
    connection: connection({
      snapshot: { ...snapshot, aiEnabled: false, aiEnableNeedsConsent: true },
    }),
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: strings.settings.openAriaLabel,
      })
    )
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await body.findByRole('switch', { name: strings.mirror.aiEnable })
    )
    await waitFor(() =>
      expect(
        body.getByRole('dialog', {
          name: strings.settings.ai.benchmarkWarning.title,
        })
      ).toBeVisible()
    )
  },
}
export const TalkToAi: Story = {
  args: {
    connection: connection({
      snapshot: {
        ...snapshot,
        aiAction: {
          pending: false,
          text: 'Approved. Five minutes, then back to problem four.',
          tone: 'approved',
        },
      },
    }),
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: strings.mirror.aiAction,
      })
    )
    await expect(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: strings.mirror.aiAction,
      })
    ).toBeInTheDocument()
  },
}
export const LongTopic: Story = {
  args: {
    connection: connection({
      snapshot: {
        ...snapshot,
        declaredTopic:
          'Organic chemistry problem set seven, then the whole of the reading for Thursday morning',
        hadAnyPeer: false,
        peers: {},
        tiles: snapshot.tiles.slice(0, 1),
      },
    }),
  },
}
export const Ended: Story = {
  args: {
    connection: connection({
      status: 'disconnected',
      snapshot: { ...snapshot, status: 'ended' },
    }),
  },
}
export const Pairing: Story = {
  args: { connection: connection({ status: 'pairing', snapshot: null }) },
}
export const PairingFailed: Story = {
  args: {
    connection: connection({
      status: 'pairing',
      snapshot: null,
      error: 'rejected',
    }),
  },
}
export const PairingRateLimited: Story = {
  args: {
    connection: connection({
      status: 'pairing',
      snapshot: null,
      error: 'rate_limited',
    }),
  },
}
export const AnotherBrowserConnected: Story = {
  args: {
    connection: connection({
      status: 'pairing',
      snapshot: null,
      error: 'in_use',
    }),
  },
}
export const SessionMovedToAnotherTab: Story = {
  args: {
    connection: connection({
      status: 'disconnected',
      error: 'session_moved',
    }),
  },
}
export const ActionFailed: Story = {
  args: {
    connection: connection({
      snapshot: { ...snapshot, controlError: strings.mirror.imageSendFailed },
    }),
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      strings.mirror.imageSendFailed
    )
    await userEvent.click(
      canvas.getByRole('button', { name: strings.mirror.dismissError })
    )
    await expect(args.connection.sendControl).toHaveBeenCalledWith({
      type: 'dismiss_error',
    })
  },
}
export const InvitationFailed: Story = {
  args: {
    connection: { ...connection(), requestControl: fn(async () => false) },
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', { name: strings.session.invite.cta })
    )
    const dialog = within(canvasElement.ownerDocument.body).getByRole(
      'dialog',
      { name: strings.session.invite.dialogTitle }
    )
    const modal = within(dialog)
    const invite = modal.getByRole('button', {
      name: strings.session.invite.rowInviteAriaLabel('Devin'),
    })
    await userEvent.click(invite)
    await expect(modal.getByRole('alert')).toHaveTextContent(
      strings.mirror.inviteFailed
    )
    await expect(invite).toBeEnabled()
    await expect(args.connection.requestControl).toHaveBeenCalledWith({
      type: 'invite',
      edPubkeyHex: 'd'.repeat(64),
    })
  },
}
export const ScreenSharing: Story = {
  args: {
    connection: connection({ snapshot: { ...snapshot, screenSharing: true } }),
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('button', {
        name: strings.session.screenShare.stopCta,
      })
    ).toBeVisible()
  },
}
export const InvalidSavedSnapshot: Story = {
  args: {
    connection: connection({
      status: 'disconnected',
      snapshot: { version: 1, notes: null },
    }),
  },
}
export const SavedReport: Story = {
  args: {
    connection: connection({
      status: 'disconnected',
      report: {
        session: {
          id: 'mirror-story-session',
          started_at: START,
          ended_at: START + 25 * 60_000,
          total_minutes: 25,
          peer_pubkeys: JSON.stringify([ALICE]),
          declared_topic: 'Linear algebra',
          score: null,
          focused_pct: null,
          generated_at: null,
          confident_samples: 0,
          skipped_samples: 0,
          ai_enabled: 0,
        },
        auditEvents: [],
        nameByEdPubkey: { [SELF]: 'You', [ALICE]: 'Alice' },
        myEdPubkeyHex: SELF,
      },
    }),
  },
}
export const ReportStorageUnavailable: Story = {
  args: {
    connection: connection({
      ...SavedReport.args?.connection?.getState(),
      reportCached: false,
    }),
  },
}
