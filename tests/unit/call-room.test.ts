import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { AUDIT_ACTION } from '@/features/session/audit'
import { AI_ALERT_ACTION } from '@/features/session/aiAlerts'
import { DIRECT_MESSAGE_ACTION } from '@/features/session/directMessages'
import { serializeHelloForSig } from '@/features/session/hello'
import { IMAGE_ACTION } from '@/features/session/images'
import { NOTE_ACTION } from '@/features/session/notes'
import { POMODORO_ACTION } from '@/features/session/pomodoro'
import type { CallMedia } from '@/features/call/callMedia'
import { generateIdentity, signMessage } from '@/lib/crypto/identity'
import { bytesToHex } from '@/lib/encoding'
import type { TopicRoom } from '@/lib/trystero'
import { useFriendsStore } from '@/stores/friendsStore'
import { useIdentityStore } from '@/stores/identityStore'
import { isMicActive, usePttStore } from '@/stores/pttStore'
import { useSessionStore } from '@/stores/sessionStore'

import { strings } from '@/strings'

import { FakeConnection, FakeStream, FakeTrack, settle } from './call-fakes'

const invoke = vi.hoisted(() => vi.fn(async () => undefined))
const joinTopic = vi.hoisted(() => vi.fn())
const me = vi.hoisted(() => ({
  sign: (message: Uint8Array): Uint8Array => message,
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen: async () => () => {} }))
vi.mock('@/lib/trystero', () => ({ joinTopic }))
vi.mock('@/lib/db/identity', async (original) => ({
  ...(await original<typeof import('@/lib/db/identity')>()),
  signWithKeyring: async (message: Uint8Array<ArrayBuffer>) => me.sign(message),
}))

const { callClosed, IGNORED_SESSION_ACTIONS, joinCall, startCall } =
  await import('@/features/call/callRoom')
const { createCallMedia } = await import('@/features/call/callMedia')
const { useCallStore } = await import('@/features/call/callStore')

type Handler = (data: unknown, peerId: string) => void
type Sent = { action: string; data: unknown; to: string | undefined }

function fakeRoom() {
  const joins = new Set<(peerId: string) => void>()
  const leaves = new Set<(peerId: string) => void>()
  const handlers = new Map<string, Handler | null>()
  const connections: Record<string, FakeConnection> = {}
  const sent: Sent[] = []
  let finishLeaving = () => {}
  // Friends whose turn to be sent something new has not come yet.
  const turns: Record<string, Promise<void>> = {}
  const room = {
    selfId: 'self',
    makeAction: (action: string) => {
      if (!handlers.has(action)) handlers.set(action, null)
      return {
        send: async (data: unknown, to?: string) => {
          sent.push({ action, data, to })
        },
        receive: (handler: Handler) => handlers.set(action, handler),
      }
    },
    onPeerJoin: (fn: (peerId: string) => void) => {
      joins.add(fn)
      return () => joins.delete(fn)
    },
    onPeerLeave: (fn: (peerId: string) => void) => {
      leaves.add(fn)
      return () => leaves.delete(fn)
    },
    onPeerStream: () => () => {},
    addStream: async (stream: FakeStream, peerId: string) => {
      for (const track of stream.getTracks()) {
        connections[peerId]!.addTrack(track)
      }
    },
    removeStream: () => {},
    withTurn: async (peerId: string, _kind: string, add: () => void) => {
      await turns[peerId]
      add()
    },
    getPeers: () => connections,
    leave: vi.fn(() => new Promise<void>((done) => (finishLeaving = done))),
  }
  return {
    turns,
    room: room as unknown as TopicRoom & { leave: typeof room.leave },
    handlers,
    connections,
    sent,
    join(peerId: string) {
      connections[peerId] = new FakeConnection()
      for (const fn of joins) fn(peerId)
    },
    drop(peerId: string) {
      for (const fn of leaves) fn(peerId)
      delete connections[peerId]
    },
    receive(action: string, data: unknown, from: string) {
      handlers.get(action)?.(data, from)
    },
    finishLeaving: () => finishLeaving(),
  }
}

function person(peerId: string, name: string) {
  const identity = generateIdentity()
  const core = {
    v: 1 as const,
    peer_id: peerId,
    ed_pubkey_hex: bytesToHex(identity.edPub),
    display_name: name,
    joined_at: 1,
  }
  return {
    ed: core.ed_pubkey_hex,
    hello: {
      ...core,
      sig: bytesToHex(signMessage(identity.edPriv, serializeHelloForSig(core))),
    },
  }
}

let net: ReturnType<typeof fakeRoom>
let media: CallMedia
let camera: FakeTrack
let voice: FakeTrack
const markStudiedAt = vi.fn(async () => {})

beforeEach(async () => {
  vi.stubGlobal('MediaStream', FakeStream)
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { visibilityState: 'visible' })
  )
  net = fakeRoom()
  joinTopic.mockReset().mockReturnValue(net.room)
  invoke.mockClear()
  markStudiedAt.mockClear()
  useFriendsStore.setState({ markStudiedAt } as never)
  const mine = generateIdentity()
  me.sign = (message) => signMessage(mine.edPriv, message)
  useIdentityStore.setState({
    identity: {
      ed_pubkey_hex: bytesToHex(mine.edPub),
      display_name: 'Ana',
    },
  } as never)
  camera = new FakeTrack('video')
  voice = new FakeTrack('audio')
  media = createCallMedia({
    micDeviceId: null,
    engine: 'chromium',
    getUserMedia: async () =>
      new FakeStream([voice, camera]) as unknown as MediaStream,
  })
  await media.open(true)
})

afterEach(async () => {
  const leaving = useSessionStore.getState().leave?.()
  net.finishLeaving()
  await leaving
  vi.unstubAllGlobals()
})

test('every session message a call ignores has a handler', () => {
  // Unhandled, the 65th one would cut the friend off.
  expect([...IGNORED_SESSION_ACTIONS].sort()).toEqual(
    [
      AUDIT_ACTION,
      POMODORO_ACTION,
      AI_ALERT_ACTION,
      NOTE_ACTION,
      IMAGE_ACTION,
      DIRECT_MESSAGE_ACTION,
    ].sort()
  )
  startCall({ media, micOn: true })
  const unhandled = [...net.handlers].filter(([, handler]) => !handler)
  expect(unhandled).toEqual([])
})

test('starts with the microphone the lobby showed', () => {
  startCall({ media, micOn: true })
  expect(isMicActive(usePttStore.getState())).toBe(true)
  expect(voice.enabled).toBe(true)
  expect(useSessionStore.getState()).toMatchObject({
    status: 'active',
    kind: 'call',
    isHost: true,
  })
})

test('a microphone opened or switched during the call follows the button', async () => {
  startCall({ media, micOn: true })
  const usb = new FakeTrack('audio')
  voice = usb
  await media.swapMic('usb')
  expect(usb.enabled).toBe(true)
  usePttStore.getState().toggleHotMic()
  const headset = new FakeTrack('audio')
  voice = headset
  await media.swapMic('headset')
  expect(headset.enabled).toBe(false)
  expect(
    net.sent.filter(({ action }) => action === 'ptt-state').at(-1)
  ).toEqual({ action: 'ptt-state', data: { active: false }, to: undefined })
})

test('a microphone that is unplugged is off, and pressing the button asks again', async () => {
  startCall({ media, micOn: true })
  voice.lose()
  expect(isMicActive(usePttStore.getState())).toBe(false)
  voice = new FakeTrack('audio')
  useCallStore.getState().controls!.toggleMic()
  await settle()
  expect(voice.enabled).toBe(true)
  expect(isMicActive(usePttStore.getState())).toBe(true)
})

test('a friend is told about your camera and voice as they join', async () => {
  startCall({ media, micOn: false })
  net.join('bo')
  await settle()
  expect(net.sent).toContainEqual({
    action: 'camera-state',
    data: { off: false, hidden: false },
    to: 'bo',
  })
  expect(net.sent).toContainEqual({
    action: 'ptt-state',
    data: { active: false },
    to: 'bo',
  })
  expect(net.connections.bo!.senders).toHaveLength(2)
})

test('names appear, and time in a call is not time studied together', async () => {
  startCall({ media, micOn: true })
  const bo = person('bo', 'Bo')
  net.receive('session-hello', bo.hello, 'bo')
  expect(useSessionStore.getState().peers).toEqual({})
  net.join('bo')
  expect(useSessionStore.getState().peers.bo).toMatchObject({
    displayName: 'Bo',
    edPubkeyHex: bo.ed,
  })
  net.drop('bo')
  await settle()
  expect(markStudiedAt).not.toHaveBeenCalled()
  expect(useCallStore.getState().peers).toEqual({})
})

test('camera off is announced before the picture stops, on after it starts', async () => {
  startCall({ media, micOn: true })
  net.join('bo')
  await settle()
  const face = net.connections.bo!.sender('video')!
  const log: string[] = []
  const swap = face.replaceTrack.bind(face)
  face.replaceTrack = async (track) => {
    log.push(track ? 'picture' : 'no picture')
    await swap(track)
  }
  const push = net.sent.push.bind(net.sent)
  net.sent.push = (...items) => {
    for (const { action, data } of items) {
      if (action === 'camera-state') {
        log.push((data as { off: boolean }).off ? 'says off' : 'says on')
      }
    }
    return push(...items)
  }
  await media.setCamera(false)
  await media.setCamera(true)
  expect(log).toEqual(['says off', 'no picture', 'picture', 'says on'])
})

test('a friend who is slow to take your camera holds up nobody else', async () => {
  await media.setCamera(false)
  startCall({ media, micOn: true })
  let go = () => {}
  net.turns.mei = new Promise((resolve) => (go = resolve))
  net.join('bo')
  net.join('mei')
  await settle()
  const told = () =>
    net.sent
      .filter(
        ({ action, data }) =>
          action === 'camera-state' && !(data as { off: boolean }).off
      )
      .map(({ to }) => to)
  await media.setCamera(true)
  await settle()
  expect(told()).toEqual(['bo'])
  go()
  await settle()
  expect(told()).toEqual(['bo', 'mei'])
})

test('a friend whose window is hidden is sent no pictures', async () => {
  startCall({ media, micOn: true })
  net.join('bo')
  await settle()
  const sound = net.connections.bo!.sender('audio')
  const face = net.connections.bo!.sender('video')
  net.receive('camera-state', { off: true, hidden: true }, 'bo')
  await settle()
  expect(face!.track).toBeNull()
  expect(sound!.track).toBe(voice)
  // An older build never mentions its window.
  net.receive('camera-state', { off: false }, 'bo')
  await settle()
  expect(face!.track).toBe(camera)
})

describe('joining', () => {
  const join = (ed: string, onPeerAuthenticated = vi.fn()) => {
    joinCall({
      media,
      micOn: true,
      topic: 'topic',
      password: 'password',
      expectedAuthorityEdPubkeyHex: ed.toUpperCase(),
      onPeerAuthenticated,
    })
    return onPeerAuthenticated
  }

  test('lets in the friend who sent the invite and uses the invite up', () => {
    const bo = person('bo', 'Bo')
    const used = join(bo.ed)
    net.join('bo')
    net.receive('session-hello', bo.hello, 'bo')
    net.receive(
      'session-admission',
      {
        v: 1,
        authority_peer_id: 'bo',
        admitted_peer_ids: ['self'],
        roster_revision: 0,
      },
      'bo'
    )
    expect(useSessionStore.getState().peers.bo?.displayName).toBe('Bo')
    expect(used).toHaveBeenCalledWith(bo.ed)
  })

  test('a full call says so in its own words, and the devices go off', () => {
    const error = vi.spyOn(toast, 'error')
    const bo = person('bo', 'Bo')
    const used = join(bo.ed)
    net.join('bo')
    net.receive('session-hello', bo.hello, 'bo')
    net.receive('session-full', null, 'bo')
    expect(error).toHaveBeenCalledWith(strings.call.invite.full)
    expect(camera.readyState).toBe('ended')
    expect(useSessionStore.getState().status).toBe('idle')
    expect(used).not.toHaveBeenCalled()
  })

  test('someone else in the room does not use the invite up', () => {
    const bo = person('bo', 'Bo')
    const used = join(bo.ed)
    const eve = person('eve', 'Eve')
    net.join('eve')
    net.receive('session-hello', eve.hello, 'eve')
    expect(used).not.toHaveBeenCalled()
    expect(useSessionStore.getState().peers).toEqual({})
  })
})

describe('leaving', () => {
  test('is over at once: devices off, no report, nothing saved', async () => {
    startCall({ media, micOn: true })
    net.join('bo')
    await settle()
    const connection = net.connections.bo!
    const leaving = useSessionStore.getState().leave!()
    // Before friends have even heard the goodbye.
    expect(camera.readyState).toBe('ended')
    expect(voice.readyState).toBe('ended')
    expect(connection.senders).toEqual([])
    expect(useSessionStore.getState()).toMatchObject({
      status: 'idle',
      kind: 'study',
      room: null,
      pendingSave: null,
    })
    expect(useCallStore.getState().controls).toBeNull()
    expect(isMicActive(usePttStore.getState())).toBe(false)
    net.finishLeaving()
    await leaving
    expect(invoke.mock.calls).toEqual([
      ['session_set_active', { active: true }],
      ['session_set_active', { active: false }],
    ])
  })

  test('twice is one goodbye, and the next join waits for it', async () => {
    startCall({ media, micOn: true })
    const { leave } = useSessionStore.getState()
    expect(leave!()).toBe(leave!())
    expect(net.room.leave).toHaveBeenCalledOnce()
    let closed = false
    void callClosed().then(() => (closed = true))
    await settle()
    expect(closed).toBe(false)
    net.finishLeaving()
    await settle()
    expect(closed).toBe(true)
  })

  test('messages that arrive late change nothing', async () => {
    startCall({ media, micOn: true })
    net.join('bo')
    const leaving = useSessionStore.getState().leave!()
    net.receive('camera-state', { off: true }, 'bo')
    net.receive('ptt-state', { active: true }, 'bo')
    expect(useCallStore.getState().peers).toEqual({})
    net.finishLeaving()
    await leaving
  })
})
