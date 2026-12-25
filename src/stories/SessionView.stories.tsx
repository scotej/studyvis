import { type ReactNode, useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import {
  SessionView,
  type SessionViewProps,
} from '@/features/session/SessionView'
import { tokens } from '@/design/tokens'
import { __setEngineRuntime, __resetEngineRuntime } from '@/features/ai/engine'
import { useAlertsUiStore } from '@/features/ai/alertsUiStore'
import { useBreakStore } from '@/features/ai/breakStore'
import { useModelStore } from '@/features/ai/modelStore'
import {
  CAMERA_STATE_ACTION,
  PTT_STATE_ACTION,
} from '@/features/session/lifecycle'
import { useNotesStore } from '@/features/session/notesStore'
import { AUDIT_EVENT_VERSION, type AuditEventKind } from '@/lib/audit-types'
import type { Friend } from '@/lib/db/friends'
import type { TopicRoom } from '@/lib/trystero'
import { useAuditStore } from '@/stores/auditStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useIdentityStore } from '@/stores/identityStore'
import { usePomodoroStore } from '@/stores/pomodoroStore'
import { usePttStore } from '@/stores/pttStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'

// The whole live session on a fake room: real SessionView, real stores, canvas
// "cameras", and no network. It is here so the bars, the grid and the side
// panel can be looked at together, above all with every control present at the
// 1024 px window minimum.

type Person = {
  id: string
  ed: string
  name: string
  camera?: boolean
  screen?: boolean
  talking?: boolean
  cameraOff?: boolean
  companion?: boolean
  offTask?: string
  connection?: 'connecting' | 'failed'
}

type Scene = {
  people: Person[]
  topic?: string
  minutes?: number
  ai?: 'off' | 'needs-model'
  timer?: boolean
  alwaysOnMic?: boolean
  sharing?: boolean
  warning?: string
  onBreak?: boolean
  noCamera?: boolean
  chat?: boolean
}

const SELF = 'a'.repeat(64)
const ALICE: Person = { id: 'alice', ed: 'b'.repeat(64), name: 'Alice' }
const BO: Person = { id: 'bo', ed: 'c'.repeat(64), name: 'Bo' }
const MEI: Person = { id: 'mei', ed: 'd'.repeat(64), name: 'Mei' }

const DEVICES = [
  { deviceId: 'mic-1', kind: 'audioinput', label: 'Built-in Microphone' },
  { deviceId: 'spk-1', kind: 'audiooutput', label: 'Built-in Speakers' },
].map((d) => ({ ...d, groupId: d.deviceId, toJSON: () => d }))

const { sprite } = tokens.color
const ROOMS = [sprite.slate, sprite.moss, sprite.blue, sprite.amber]
const SHIRTS = [sprite.sky, sprite.rose, sprite.gold, sprite.leaf]

// A blocky person at a desk, redrawn so the captured stream keeps sending
// frames. captureStream only emits when the canvas changes.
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

type Receiver = (data: unknown, peerId: string) => void

function fakeRoom(scene: Scene) {
  const receivers = new Map<string, Set<Receiver>>()
  const streamHandlers = new Set<Parameters<TopicRoom['onPeerStream']>[0]>()
  const connections = Object.fromEntries(
    scene.people
      .filter((person) => person.connection)
      .map((person) => [
        person.id,
        Object.assign(new EventTarget(), {
          connectionState: person.connection,
          getSenders: () => [],
        }) as unknown as RTCPeerConnection,
      ])
  )
  const room: TopicRoom = {
    selfId: 'self',
    getPeers: () => connections,
    onPeerJoin: () => () => {},
    onPeerLeave: () => () => {},
    onPeerStream: (fn) => {
      streamHandlers.add(fn)
      return () => streamHandlers.delete(fn)
    },
    addStream: () => {},
    removeStream: () => {},
    withTurn: async (_peerId, _kind, add) => add(),
    leave: async () => {},
    makeAction: (namespace) => ({
      send: async () => {},
      receive: (fn) => {
        const set = receivers.get(namespace) ?? new Set<Receiver>()
        set.add(fn as Receiver)
        receivers.set(namespace, set)
      },
    }),
  }
  const tell = (action: string, data: unknown, peerId: string) =>
    receivers.get(action)?.forEach((fn) => fn(data, peerId))
  const publish = (stream: MediaStream, peerId: string, metadata?: object) =>
    streamHandlers.forEach((fn) => fn(stream, peerId, metadata as never))
  return { room, tell, publish }
}

const LOG: Array<[string, AuditEventKind, number, Record<string, string>?]> = [
  ['self', 'topic_set', 38, { topic: 'Linear algebra' }],
  ['alice', 'joined', 36],
  ['bo', 'joined', 35],
  ['mei', 'joined', 30],
  ['self', 'pomodoro_start', 12],
  ['alice', 'break_approved', 9, { reason: 'First break in an hour.' }],
  ['alice', 'resumed', 4],
  ['mei', 'ai_alert', 0, { reasoning: 'Watching a video on another tab.' }],
]

function seed(scene: Scene, room: ReturnType<typeof fakeRoom>) {
  const now = Date.now()
  const edOf = (id: string) =>
    id === 'self' ? SELF : scene.people.find((p) => p.id === id)?.ed
  const session = useSessionStore.getState()
  scene.people.forEach((person, index) => {
    session.setPeerHello(person.id, {
      ed_pubkey_hex: person.ed,
      display_name: person.name,
      joined_at: now,
    })
    if (person.camera !== false && !person.connection)
      room.publish(cameraStream(index + 1), person.id)
    if (person.screen)
      room.publish(screenStream(), person.id, { kind: 'screen' })
    room.tell(PTT_STATE_ACTION, { active: person.talking }, person.id)
    room.tell(
      CAMERA_STATE_ACTION,
      { off: person.cameraOff, companion: person.companion },
      person.id
    )
    if (person.offTask)
      useAlertsUiStore.getState().setAlertedPeer({
        edPubkeyHex: person.ed,
        reasoning: person.offTask,
        severity: 'alert' as never,
        ts: now,
      })
  })
  for (const [who, kind, minutesAgo, detail] of LOG) {
    const ed = edOf(who)
    if (!ed) continue
    useAuditStore.getState().append({
      v: AUDIT_EVENT_VERSION,
      session_topic: 'story',
      who: ed,
      kind,
      ts: now - minutesAgo * 60_000,
      detail: detail ?? {},
      sig: `${who}-${kind}-${minutesAgo}`,
    })
  }
  if (scene.timer)
    usePomodoroStore.getState().apply({
      phase: 'work-25',
      preset: '25/5',
      endsAt: now + 18 * 60_000 + 42_000,
      workMs: 25 * 60_000,
      restMs: 5 * 60_000,
      broadcasterEdPubkey: SELF,
      iAmBroadcaster: true,
    })
  if (scene.chat) {
    const say = (ed: string, text: string, minutesAgo: number) =>
      useNotesStore.getState().append({
        fromEdPubkeyHex: ed,
        mine: ed === SELF,
        text,
        ts: now - minutesAgo * 60_000,
      })
    say(ALICE.ed, 'Did anyone get past question four?', 6)
    say(SELF, 'Yes. Factor out the determinant first.', 5)
    say(scene.people.at(-1)?.ed ?? SELF, 'That worked, thanks!', 1)
  }
  if (scene.alwaysOnMic) usePttStore.getState().toggleHotMic()
  if (scene.warning)
    useAlertsUiStore.getState().setSelfWarning({
      reasoning: scene.warning,
      severity: 'warning' as never,
      ts: now,
    })
  if (scene.onBreak)
    useBreakStore
      .getState()
      .startApprovedBreak({ durationSec: 5 * 60, startedAt: now })
}

const FRIENDS: Friend[] = [ALICE, BO, MEI].map((person) => ({
  ed_pubkey_hex: person.ed,
  x_pubkey_hex: 'e'.repeat(64),
  display_name: person.name,
  paired_at: 1,
  last_studied_with: null,
}))

// Everything SessionView reads is in place before it mounts, and the parts it
// resets on mount are seeded after it has.
function SessionScene({
  scene,
  ...props
}: SessionViewProps & { scene: Scene }) {
  const [room] = useState(() => {
    const made = fakeRoom(scene)
    const elapsed = (scene.minutes ?? 38) * 60_000 + 12_000
    installBrowserStubs(scene)
    __setEngineRuntime({
      info: async () => ({ supported: true }) as never,
      install: async () => {},
      subscribeProgress: async () => () => {},
    })
    useIdentityStore.setState({
      status: 'ready',
      identity: {
        version: 1,
        ed_pubkey_hex: SELF,
        x_pubkey_hex: SELF,
        display_name: 'Scott',
        created_at: 1,
        mnemonic_fingerprint: 'story',
      },
    })
    useFriendsStore.setState({ friends: FRIENDS })
    useSettingsStore.setState((s) => ({
      status: 'ready',
      values: { ...s.values, aiFeaturesEnabled: scene.ai === 'needs-model' },
    }))
    useModelStore.setState({ status: 'ready', activeModelId: null })
    useSessionStore.getState().reset()
    if (scene.topic)
      useSessionStore.getState().setPendingInitialTopic(scene.topic)
    useSessionStore.getState().begin({
      room: made.room,
      sessionTopic: 'f'.repeat(64),
      sessionPassword: 'story',
      isHost: true,
      startedAt: Date.now() - elapsed,
      leave: async () => {},
    })
    return made
  })
  return (
    <Seeded onMount={() => seed(scene, room)}>
      <SessionView
        presence={{}}
        onInviteFriend={async () => true}
        onOpenSettings={() => {}}
        {...props}
      />
    </Seeded>
  )
}

function Seeded({
  onMount,
  children,
}: {
  onMount: () => void
  children: ReactNode
}) {
  // A parent's effects run after its children's, so SessionView has already
  // subscribed to the room and cleared the last session's stores.
  useEffect(() => {
    onMount()
    return () => {
      __resetEngineRuntime()
      useBreakStore.getState().reset(null)
      useAlertsUiStore.getState().reset()
      useSessionStore.getState().reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return children
}

function installBrowserStubs(scene: Scene) {
  Object.defineProperty(globalThis.navigator, 'mediaDevices', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      enumerateDevices: async () => DEVICES,
      getUserMedia: async () => {
        if (scene.noCamera) throw new DOMException('blocked', 'NotAllowedError')
        return cameraStream(0)
      },
      getDisplayMedia: async () => screenStream(),
    }),
  })
}

// SessionView listens for native events and reports to the native side. Neither
// exists here, so every call resolves to nothing.
function installNativeStub() {
  const host = window as unknown as Record<string, unknown>
  const before = host.__TAURI_INTERNALS__
  host.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: 'main' },
      currentWebview: { label: 'main' },
    },
    transformCallback: () => 0,
    unregisterCallback: () => {},
    // Signing would add a "joined" row of its own, timed now.
    invoke: async (command: string) => {
      if (command === 'identity_sign') throw new Error('no key in a story')
      return null
    },
  }
  host.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} }
  return () => {
    if (before === undefined) delete host.__TAURI_INTERNALS__
    else host.__TAURI_INTERNALS__ = before
  }
}

const meta = {
  title: 'Session/SessionView',
  component: SessionView,
  parameters: { layout: 'fullscreen' },
  beforeEach: installNativeStub,
} satisfies Meta<typeof SessionView>

export default meta
type Story = StoryObj<typeof meta>

const scene = (value: Scene): Story => ({
  render: () => <SessionScene scene={value} />,
})

export const WithFriends: Story = scene({
  people: [
    ALICE,
    { ...BO, talking: true },
    { ...MEI, offTask: 'Watching a video on another tab.' },
  ],
  topic: 'Linear algebra',
  chat: true,
})

// The most a footer ever has to hold: sharing, always-on microphone, AI that
// needs a model, a clock past the hour and a running timer. It must stay on one
// line at 1024 px.
export const Crowded: Story = {
  ...scene({
    people: [
      { ...ALICE, name: 'Alexandria Papadopoulos', screen: true },
      { ...BO, cameraOff: true, talking: true },
      { ...MEI, companion: true },
    ],
    topic:
      'Eigenvalues, eigenvectors and the spectral theorem, chapters 5 to 7',
    minutes: 132,
    ai: 'needs-model',
    timer: true,
    alwaysOnMic: true,
    chat: true,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Share screen' })
    )
    const stop = await canvas.findByRole('button', { name: 'Stop sharing' })
    const footer = stop.closest('footer')!
    await waitFor(() =>
      expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
    )
  },
}

export const Alone: Story = scene({
  people: [],
  topic: 'Linear algebra',
  minutes: 0,
})

export const Connecting: Story = scene({
  people: [
    { ...ALICE, connection: 'connecting' },
    { ...BO, connection: 'failed' },
    { ...MEI, companion: true },
  ],
  topic: 'Linear algebra',
})

export const LookingOffTask: Story = scene({
  people: [ALICE],
  topic: 'Linear algebra',
  warning: 'Your eyes have been on your phone for a while.',
  timer: true,
  chat: true,
})

export const OnABreak: Story = scene({
  people: [ALICE, BO],
  topic: 'Linear algebra',
  onBreak: true,
  timer: true,
  chat: true,
})

export const CameraBlocked: Story = scene({
  people: [ALICE],
  topic: 'Linear algebra',
  noCamera: true,
})
