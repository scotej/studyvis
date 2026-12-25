import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { createStore } from 'zustand/vanilla'

import { tokens } from '@/design/tokens'
import { CallBar } from '@/features/call/CallBar'
import { CallLobby } from '@/features/call/CallLobby'
import type { CallMedia, CallMediaState } from '@/features/call/callMedia'
import { CallStage } from '@/features/call/CallStage'
import {
  patchCallPeer,
  resetCallStore,
  useCallStore,
} from '@/features/call/callStore'
import { CallTile } from '@/features/call/CallTile'
import { CallView } from '@/features/call/CallView'
import type { PresenceMap } from '@/features/friends/presence'
import type { Friend } from '@/lib/db/friends'
import type { TopicRoom } from '@/lib/trystero'
import { useFriendsStore } from '@/stores/friendsStore'
import { useIdentityStore } from '@/stores/identityStore'
import { usePttStore } from '@/stores/pttStore'
import { useSessionStore } from '@/stores/sessionStore'

// A whole call on canvas cameras and no network, so the lobby, the grid, the
// stage and the bar can be looked at together at the 1024x640 minimum.

type Person = {
  id: string
  name: string
  cameraOff?: boolean
  micOff?: boolean
  speaking?: boolean
  screen?: boolean
  connecting?: boolean
}

type Scene = {
  people: Person[]
  presenting?: boolean
  cameraOff?: boolean
  guest?: boolean
}

const ALICE: Person = { id: 'alice', name: 'Alice' }
const BO: Person = { id: 'bo', name: 'Bo' }
const MEI: Person = { id: 'mei', name: 'Mei' }

const { sprite } = tokens.color
const ROOMS = [sprite.slate, sprite.moss, sprite.blue, sprite.amber]
const SHIRTS = [sprite.sky, sprite.rose, sprite.gold, sprite.leaf]

function canvasStream(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, frame: number) => void
): MediaStream {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  let frame = 0
  const paint = () => {
    if (ctx) draw(ctx, frame++)
  }
  paint()
  const handle = setInterval(paint, 100)
  const stream = canvas.captureStream(10)
  stream
    .getVideoTracks()[0]
    ?.addEventListener('ended', () => clearInterval(handle))
  return stream
}

// A blocky person at a desk, redrawn so the stream keeps sending frames.
function cameraStream(seat: number): MediaStream {
  return canvasStream(640, 360, (ctx, frame) => {
    ctx.fillStyle = ROOMS[seat % ROOMS.length]!
    ctx.fillRect(0, 0, 640, 360)
    ctx.fillStyle = sprite.steel
    ctx.fillRect(40, 40, 140, 110)
    ctx.fillStyle = sprite.ink
    ctx.fillRect(250, 80, 140, 60)
    ctx.fillStyle = sprite.amber
    ctx.fillRect(260, 110, 120, 130)
    ctx.fillStyle = sprite.ink
    ctx.fillRect(285, 160, 15, frame % 40 === 0 ? 4 : 15)
    ctx.fillRect(340, 160, 15, frame % 40 === 0 ? 4 : 15)
    ctx.fillStyle = SHIRTS[seat % SHIRTS.length]!
    ctx.fillRect(200, 240, 240, 120)
  })
}

function screenStream(): MediaStream {
  return canvasStream(1280, 800, (ctx, frame) => {
    ctx.fillStyle = sprite.paper
    ctx.fillRect(0, 0, 1280, 800)
    ctx.fillStyle = sprite.steel
    ctx.fillRect(0, 0, 1280, 60)
    ctx.fillStyle = sprite.ink
    for (let line = 0; line < 9; line += 1) {
      ctx.fillRect(120, 140 + line * 60, 700 + ((line * 137) % 320), 16)
    }
    ctx.fillRect(120, 700, frame % 2 === 0 ? 8 : 0, 28)
  })
}

const DEVICES = [
  { deviceId: 'mic-1', kind: 'audioinput', label: 'Built-in Microphone' },
  { deviceId: 'spk-1', kind: 'audiooutput', label: 'Built-in Speakers' },
].map((device) => ({
  ...device,
  groupId: device.deviceId,
  toJSON: () => device,
}))

function stubDevices(getUserMedia: () => Promise<MediaStream>) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      enumerateDevices: async () => DEVICES,
      getUserMedia,
    }),
  })
}

function fakeMedia(cameraOff: boolean): CallMedia {
  return {
    state: createStore<CallMediaState>(() => ({
      cameraOn: !cameraOff,
      preview: cameraOff ? null : cameraStream(0),
      mic: 'ready',
      micDeviceId: 'mic-1',
      cameraError: null,
      micError: null,
    })),
  } as Partial<CallMedia> as CallMedia
}

const FRIENDS: Friend[] = [ALICE, BO, MEI].map(({ id, name }) => ({
  ed_pubkey_hex: edOf(id),
  x_pubkey_hex: 'e'.repeat(64),
  display_name: name,
  paired_at: 1,
  last_studied_with: null,
}))

function edOf(id: string): string {
  return id.charCodeAt(0).toString(16).repeat(32)
}

function seed(scene: Scene) {
  stubDevices(async () => cameraStream(0))
  resetCallStore()
  usePttStore.getState().reset()
  useFriendsStore.setState({ friends: FRIENDS })
  useIdentityStore.setState({
    status: 'ready',
    identity: {
      version: 1,
      ed_pubkey_hex: 'a'.repeat(64),
      x_pubkey_hex: 'a'.repeat(64),
      display_name: 'Sam',
      created_at: 1,
      mnemonic_fingerprint: 'story',
    },
  })
  useSessionStore.getState().reset()
  useSessionStore.getState().begin({
    kind: 'call',
    room: {} as TopicRoom,
    sessionTopic: 'f'.repeat(64),
    sessionPassword: 'story',
    isHost: !scene.guest,
    startedAt: Date.now(),
    leave: async () => {},
  })
  usePttStore.getState().toggleHotMic()
  scene.people.forEach((person, index) => {
    useSessionStore.getState().peerJoined(person.id)
    useSessionStore.getState().setPeerHello(person.id, {
      ed_pubkey_hex: edOf(person.id),
      display_name: person.name,
      joined_at: 1,
    })
    patchCallPeer(person.id, {
      stream: person.connecting ? null : cameraStream(index + 1),
      screen: person.screen ? screenStream() : null,
      cameraOff: person.cameraOff ?? false,
      micOn: !person.micOff,
      speaking: person.speaking ?? false,
    })
  })
  useCallStore.setState({
    presenting: scene.presenting ?? false,
    controls: {
      media: fakeMedia(scene.cameraOff ?? false),
      toggleMic: () => usePttStore.getState().toggleHotMic(),
      toggleCamera: () => {},
      togglePresenting: () =>
        useCallStore.setState((state) => ({ presenting: !state.presenting })),
      leave: async () => {},
    },
  })
}

function CallScene({ scene }: { scene: Scene }) {
  const [presence] = useState((): PresenceMap => {
    seed(scene)
    const now = Date.now()
    return Object.fromEntries(
      FRIENDS.map((friend) => [
        friend.ed_pubkey_hex,
        { lastP2pAt: now, lastSeenAt: now, onlineSince: now },
      ])
    )
  })
  useEffect(
    () => () => {
      resetCallStore()
      useSessionStore.getState().reset()
      usePttStore.getState().reset()
    },
    []
  )
  return <CallView presence={presence} onInviteFriend={async () => true} />
}

const meta = {
  title: 'Features/Call',
  component: CallScene,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CallScene>

export default meta
type Story = StoryObj<typeof meta>

export const Alone: Story = { args: { scene: { people: [] } } }

// The host left, and only they could invite.
export const AloneAsGuest: Story = {
  args: { scene: { people: [], guest: true } },
}

export const OneFriend: Story = {
  args: { scene: { people: [{ ...ALICE, speaking: true }] } },
}

export const FullCall: Story = {
  args: {
    scene: {
      people: [
        { ...ALICE, speaking: true },
        { ...BO, cameraOff: true, micOff: true },
        { ...MEI, connecting: true },
      ],
    },
  },
}

export const FriendPresents: Story = {
  args: {
    scene: {
      people: [{ ...ALICE, screen: true, speaking: true }, BO, MEI],
    },
  },
}

export const TwoScreens: Story = {
  args: {
    scene: {
      people: [{ ...ALICE, screen: true }, { ...BO, screen: true }, MEI],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const stage = (name: string) =>
      canvas.getByRole('region', { name: `${name} is presenting` })
    await expect(stage('Bo')).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: "Show Alice's screen" })
    )
    await expect(stage('Alice')).toBeVisible()
    // The button that was pressed is still there to hold the keyboard.
    await expect(document.activeElement).toBe(
      canvas.getByRole('button', { name: "Show Alice's screen", pressed: true })
    )
  },
}

export const YouPresent: Story = {
  args: { scene: { people: [ALICE], presenting: true, cameraOff: true } },
}

export const AddingPeople: Story = {
  args: { scene: { people: [ALICE] } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Add people' }))
    const dialog = within(document.body)
    await waitFor(() =>
      expect(
        dialog.getByRole('button', { name: 'Add Bo to this call' })
      ).toBeVisible()
    )
    await expect(
      dialog.queryByRole('button', { name: 'Add Alice to this call' })
    ).toBeNull()
  },
}

function Lobby({
  blocked = false,
  ...props
}: Partial<React.ComponentProps<typeof CallLobby>> & { blocked?: boolean }) {
  useState(() =>
    stubDevices(() =>
      blocked
        ? Promise.reject(new DOMException('', 'NotAllowedError'))
        : Promise.resolve(cameraStream(0))
    )
  )
  return (
    <CallLobby
      intent={{ kind: 'join', name: 'Alice' }}
      onStart={async () => false}
      onBack={() => {}}
      {...props}
    />
  )
}

type LobbyStory = Omit<Story, 'args'> & { args?: Story['args'] }
const NO_SCENE = { scene: { people: [] } }

export const LobbyToJoin: LobbyStory = {
  args: NO_SCENE,
  render: () => <Lobby />,
}

export const LobbyToCall: LobbyStory = {
  args: NO_SCENE,
  render: () => <Lobby intent={{ kind: 'call', name: 'Bo' }} />,
}

export const LobbyBlocked: LobbyStory = {
  args: NO_SCENE,
  render: () => <Lobby intent={{ kind: 'new' }} blocked />,
}

// The parts on their own.
export const Tile: LobbyStory = {
  args: NO_SCENE,
  render: () => (
    <div className="w-80 p-4">
      <CallTile
        name="Bartholomew Featherstonehaugh-Cholmondeley from the library"
        stream={null}
        micOn={false}
        status="Reconnecting…"
      />
    </div>
  ),
}

function Stage() {
  const [stream] = useState(screenStream)
  return (
    <div className="flex h-96 p-4">
      <CallStage
        name="Alice"
        stream={stream}
        full={false}
        onFullChange={() => {}}
        note="You are presenting too"
      />
    </div>
  )
}

export const PresentedScreen: LobbyStory = {
  args: NO_SCENE,
  render: () => <Stage />,
}

export const Bar: LobbyStory = {
  args: NO_SCENE,
  render: () => (
    <CallBar
      micOn={false}
      cameraOn
      presenting
      onToggleMic={() => {}}
      onToggleCamera={() => {}}
      onTogglePresenting={() => {}}
      onLeave={() => {}}
    />
  ),
}
