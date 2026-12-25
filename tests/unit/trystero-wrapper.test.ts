import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { __resetLog, recentRecords } from '@/lib/log'
import type { TopicRoom } from '@/lib/trystero'

// The integration tests mock `@/lib/trystero` and substitute their own
// in-process bus, so the real wrapper's fanout/unsubscribe semantics are
// never exercised there. This file mocks the underlying `trystero` package
// so we can drive `wrapRoom` directly through the public `joinTopic` entry.

type JoinHandler = (peerId: string) => void
type LeaveHandler = (peerId: string) => void
type StreamHandler = (
  stream: MediaStream,
  peerId: string,
  metadata?: unknown
) => void

type ActionHandler = (data: unknown, context: { peerId: string }) => void

const captured: {
  onPeerJoin: JoinHandler | null
  onPeerLeave: LeaveHandler | null
  onPeerStream: StreamHandler | null
  config: Record<string, unknown> | null
  callbacks: Record<string, unknown> | null
  sent: [string, unknown, unknown][]
  actions: Map<string, { onMessage: ActionHandler | null }>
  receive: (name: string, data: unknown, peerId: string) => void
  peers: Record<string, RTCPeerConnection>
  addStream: Array<[MediaStream, unknown]>
  mediaResults: Promise<void>[]
  removeStream: Array<[MediaStream, unknown]>
} = {
  onPeerJoin: null,
  onPeerLeave: null,
  onPeerStream: null,
  config: null,
  callbacks: null,
  sent: [],
  actions: new Map(),
  receive: (name, data, peerId) =>
    captured.actions.get(name)?.onMessage?.(data, { peerId }),
  peers: {},
  addStream: [],
  mediaResults: [],
  removeStream: [],
}

const fakeSockets: Record<string, { readyState: number; url: string }> = {}

vi.mock('trystero', () => ({
  selfId: 'self-fixture',
  getRelaySockets: () => fakeSockets,
  joinRoom: (
    config: Record<string, unknown>,
    _topic: string,
    callbacks: Record<string, unknown> | undefined
  ) => {
    captured.config = config
    captured.callbacks = callbacks ?? null
    // 0.25 handlers are nullable PROPERTIES the wrapper assigns, not
    // registration functions it calls. Setters capture that assignment so the
    // tests below can still fire the underlying event by hand.
    return {
      set onPeerJoin(fn: JoinHandler) {
        captured.onPeerJoin = fn
      },
      set onPeerLeave(fn: LeaveHandler) {
        captured.onPeerLeave = fn
      },
      set onPeerStream(fn: StreamHandler) {
        captured.onPeerStream = fn
      },
      makeAction: (name: string) => {
        const action = {
          send: vi.fn(async (data: unknown, options?: { target?: unknown }) => {
            captured.sent.push([name, data, options?.target])
          }),
          onMessage: null as ActionHandler | null,
          onReceiveProgress: null,
        }
        captured.actions.set(name, action)
        return action
      },
      addStream: (stream: MediaStream, options: unknown) => {
        captured.addStream.push([stream, options])
        return captured.mediaResults
      },
      removeStream: (stream: MediaStream, options: unknown) => {
        captured.removeStream.push([stream, options])
      },
      getPeers: () => captured.peers,
      leave: vi.fn(async () => {}),
    }
  },
}))

const { joinTopic, getRelaySocketMap } = await import('@/lib/trystero')
const { DEFAULT_RELAY_URLS } = await import('@/lib/trystero/relays')

beforeEach(() => {
  captured.onPeerJoin = null
  captured.onPeerLeave = null
  captured.onPeerStream = null
  captured.config = null
  captured.callbacks = null
  captured.sent.length = 0
  captured.actions.clear()
  captured.peers = {}
  captured.addStream.length = 0
  captured.mediaResults = []
  __resetLog()
  captured.removeStream.length = 0
  for (const k of Object.keys(fakeSockets)) delete fakeSockets[k]
})

describe('trystero wrapRoom fanout', () => {
  test('multiple onPeerJoin subscribers all fire for the same peer event', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    const a = vi.fn()
    const b = vi.fn()
    room.onPeerJoin(a)
    room.onPeerJoin(b)
    captured.onPeerJoin?.('peer-1')
    expect(a).toHaveBeenCalledWith('peer-1')
    expect(b).toHaveBeenCalledWith('peer-1')
  })

  test('unsubscribe removes only that subscriber; others keep firing', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    const a = vi.fn()
    const b = vi.fn()
    const unsubA = room.onPeerJoin(a)
    room.onPeerJoin(b)
    unsubA()
    captured.onPeerJoin?.('peer-2')
    expect(a).not.toHaveBeenCalled()
    expect(b).toHaveBeenCalledWith('peer-2')
  })

  // F1 contract: the JoinErrorHandler comment promises a thrown handler
  // never crashes the room — which also means one throwing subscriber must
  // not starve the subscribers registered after it (cap-evict, hello
  // re-send, and stream binding share these fan-outs).
  test('a throwing subscriber does not starve later subscribers or the room', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const room = joinTopic({ topic: 't', password: 'p' })
    const boom = vi.fn(() => {
      throw new Error('subscriber exploded')
    })
    const after = vi.fn()
    room.onPeerJoin(boom)
    room.onPeerJoin(after)
    expect(() => captured.onPeerJoin?.('peer-3')).not.toThrow()
    expect(boom).toHaveBeenCalled()
    expect(after).toHaveBeenCalledWith('peer-3')
    expect(errSpy).toHaveBeenCalled()
    errSpy.mockRestore()
  })

  test('onPeerLeave fans out and unsubscribe is independent of onPeerJoin', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    const left = vi.fn()
    const joined = vi.fn()
    const unsubLeft = room.onPeerLeave(left)
    room.onPeerJoin(joined)
    captured.onPeerLeave?.('peer-3')
    expect(left).toHaveBeenCalledWith('peer-3')
    unsubLeft()
    captured.onPeerLeave?.('peer-4')
    expect(left).toHaveBeenCalledTimes(1)
    captured.onPeerJoin?.('peer-5')
    expect(joined).toHaveBeenCalledWith('peer-5')
  })

  test('onPeerStream fans out with stream + peerId + metadata', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    const a = vi.fn()
    const b = vi.fn()
    room.onPeerStream(a)
    const unsubB = room.onPeerStream(b)
    const fakeStream = {} as MediaStream
    captured.onPeerStream?.(fakeStream, 'peer-6', { kind: 'cam' })
    expect(a).toHaveBeenCalledWith(fakeStream, 'peer-6', { kind: 'cam' })
    expect(b).toHaveBeenCalledWith(fakeStream, 'peer-6', { kind: 'cam' })
    unsubB()
    captured.onPeerStream?.(fakeStream, 'peer-7', undefined)
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).toHaveBeenCalledTimes(2)
  })
})

// 0.25 moved the media APIs from trailing positional args to an options
// object. The wrapper keeps the positional shape for callers, so this pins the
// translation — screenShare.ts is the app's only metadata producer, and
// SessionView reads that metadata to tell a screen share from a camera.
describe('trystero wrapRoom media options mapping', () => {
  test('observes every publication rejection without delaying join subscription', async () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    let rejectFirst!: (reason: Error) => void
    let rejectSecond!: (reason: Error) => void
    captured.mediaResults = [
      new Promise<void>((_, reject) => {
        rejectFirst = reject
      }),
      new Promise<void>((_, reject) => {
        rejectSecond = reject
      }),
    ]
    const published = room.addStream({} as MediaStream)
    const onJoin = vi.fn()
    room.onPeerJoin(onJoin)
    captured.onPeerJoin?.('new-peer')
    expect(onJoin).toHaveBeenCalledWith('new-peer')

    rejectFirst(new Error('private SDP and device details'))
    rejectSecond(new Error('second private failure'))
    await expect(published).resolves.toBeUndefined()
    const records = recentRecords()
    expect(records).toContainEqual(
      expect.objectContaining({
        scope: 'p2p.trystero',
        msg: 'media.publish_failed',
        lvl: 'warn',
      })
    )
    expect(JSON.stringify(records)).not.toContain('private')
  })

  test('addStream maps positional target + metadata onto the options object', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    const stream = {} as MediaStream

    room.addStream(stream)
    room.addStream(stream, 'peer-1')
    room.addStream(stream, 'peer-2', { screen: true })

    expect(captured.addStream).toEqual([
      [stream, { target: undefined, metadata: undefined }],
      [stream, { target: 'peer-1', metadata: undefined }],
      [stream, { target: 'peer-2', metadata: { screen: true } }],
    ])
  })

  test('removeStream maps the positional target onto the options object', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    const stream = {} as MediaStream

    room.removeStream(stream)
    room.removeStream(stream, ['peer-1', 'peer-2'])

    expect(captured.removeStream).toEqual([
      [stream, { target: undefined }],
      [stream, { target: ['peer-1', 'peer-2'] }],
    ])
  })
})

describe('trystero joinTopic ICE forwarding', () => {
  test('forwards turnConfig and rtcConfig to joinRoom under the studyvis appId', () => {
    const turnConfig = [
      { urls: 'turn:example.test:3478', username: 'u', credential: 'c' },
    ]
    const rtcConfig = { iceTransportPolicy: 'relay' as const }
    joinTopic({ topic: 't', password: 'p', turnConfig, rtcConfig })
    expect(captured.config).toMatchObject({
      appId: 'studyvis',
      password: 'p',
      turnConfig,
      rtcConfig,
    })
  })

  test('omits TURN/rtc config when the caller provides none', () => {
    joinTopic({ topic: 't', password: 'p' })
    expect(captured.config?.turnConfig).toBeUndefined()
    expect(captured.config?.rtcConfig).toBeUndefined()
  })
})

describe('trystero joinTopic relay config', () => {
  test('pins DEFAULT_RELAY_URLS when the caller provides no relayConfig', () => {
    joinTopic({ topic: 't', password: 'p' })
    expect(captured.config?.relayConfig).toEqual({ urls: DEFAULT_RELAY_URLS })
  })

  test('forwards a caller-provided relayConfig (explicit urls win over the default)', () => {
    const relayConfig = { urls: ['wss://relay.example.test'], redundancy: 3 }
    joinTopic({ topic: 't', password: 'p', relayConfig })
    expect(captured.config?.relayConfig).toEqual(relayConfig)
  })

  test('default-merges the curated urls when the caller omits them', () => {
    // A partial relayConfig (e.g. redundancy only) must NOT bypass the pin —
    // urls always defaults to the curated list when absent.
    joinTopic({ topic: 't', password: 'p', relayConfig: { redundancy: 3 } })
    expect(captured.config?.relayConfig).toEqual({
      urls: DEFAULT_RELAY_URLS,
      redundancy: 3,
    })
  })
})

describe('F1: joinTopic onJoinError forwarding', () => {
  test('forwards a config-level onJoinError to trystero callbacks', () => {
    const onJoinError = vi.fn()
    joinTopic({ topic: 't', password: 'p', onJoinError })
    expect(captured.callbacks?.onJoinError).toBe(onJoinError)
  })

  test('omits callbacks entirely when no onJoinError is provided', () => {
    joinTopic({ topic: 't', password: 'p' })
    expect(captured.callbacks).toBeNull()
  })

  test('the forwarded handler receives trystero JoinError details', () => {
    const onJoinError = vi.fn()
    joinTopic({ topic: 't', password: 'p', onJoinError })
    const details = {
      error: 'incorrect room password',
      appId: 'studyvis',
      roomId: 't',
      peerId: 'peer-x',
    }
    ;(captured.callbacks?.onJoinError as (d: unknown) => void)(details)
    expect(onJoinError).toHaveBeenCalledWith(details)
  })
})

describe('F2: getRelaySocketMap', () => {
  test('returns the live trystero socket map', () => {
    fakeSockets['wss://relay.a'] = { readyState: 1, url: 'wss://relay.a' }
    fakeSockets['wss://relay.b'] = { readyState: 0, url: 'wss://relay.b' }
    const map = getRelaySocketMap()
    expect(map['wss://relay.a']?.readyState).toBe(1)
    expect(map['wss://relay.b']?.readyState).toBe(0)
  })

  test('returns an empty object when there are no sockets', () => {
    expect(getRelaySocketMap()).toEqual({})
  })
})

// Who may offer when is lib/webrtc/mediaTurns. This is what the room does with it.
describe('trystero wrapRoom waits for its turn to add media', () => {
  class FakeConnection extends EventTarget {
    // Trystero sets this on the side that didn't open the connection.
    ondatachannel: (() => void) | null = () => {}
    signalingState = 'stable'
    lines: string[] = []
    ours: { currentDirection: string | null }[] = []
    getTransceivers() {
      return [
        ...this.lines.map((kind) => ({
          sender: { track: null as object | null },
          receiver: { track: { kind } },
          currentDirection: null as string | null,
        })),
        ...this.ours.map(({ currentDirection }) => ({
          sender: { track: {} },
          receiver: { track: { kind: 'video' } },
          currentDirection,
        })),
      ]
    }
    // An offer with room for these.
    offer(...lines: string[]) {
      this.lines = lines
      this.signal('have-remote-offer')
    }
    signal(state: string) {
      this.signalingState = state
      this.dispatchEvent(new Event('signalingstatechange'))
    }
  }
  const connect = (peerId: string, setup?: (c: FakeConnection) => void) => {
    const connection = new FakeConnection()
    setup?.(connection)
    captured.peers[peerId] = connection as unknown as RTCPeerConnection
    captured.onPeerJoin?.(peerId)
    return connection
  }
  const opened = (c: FakeConnection) => (c.ondatachannel = null)
  const join = () =>
    joinTopic({ topic: 't', password: 'p', carriesMedia: true })
  const stream = (id: string, ...kinds: string[]) =>
    ({ id, getTracks: () => kinds.map((kind) => ({ kind })) }) as MediaStream
  const camera = stream('camera', 'audio', 'video')
  const screen = stream('screen', 'video')
  const added = () =>
    captured.addStream.map(([stream, options]) => [
      stream.id,
      (options as { target?: unknown }).target,
    ])
  const later = () => vi.advanceTimersByTimeAsync(0)

  beforeEach(() => {
    vi.useFakeTimers()
    captured.mediaResults = []
  })
  afterEach(() => vi.useRealTimers())

  test('the side that opened the connection sends in the same instant', () => {
    const room = join()
    connect('bo', opened)
    room.addStream(camera)
    expect(added()).toEqual([['camera', undefined]])
  })

  test('the other side asks on arrival, and sends when told to', async () => {
    const room = join()
    connect('bo')
    expect(captured.sent).toEqual([['media-turn', 'ask', 'bo']])
    const sent = room.addStream(camera, 'bo')
    await later()
    expect(added()).toEqual([])
    captured.receive('media-turn', 'go', 'bo')
    await sent
    expect(added()).toEqual([['camera', 'bo']])
  })

  test('the turn goes back only once the stream is attached', async () => {
    const room = join()
    connect('bo')
    let attach = () => {}
    captured.mediaResults = [new Promise<void>((resolve) => (attach = resolve))]
    void room.addStream(camera, 'bo')
    captured.receive('media-turn', 'go', 'bo')
    await later()
    expect(added()).toEqual([['camera', 'bo']])
    expect(captured.sent).not.toContainEqual(['media-turn', 'pass', 'bo'])
    attach()
    await later()
    expect(captured.sent).toContainEqual(['media-turn', 'pass', 'bo'])
  })

  test('a track the caller adds waits as well, and holds the turn until it is through', async () => {
    const room = join()
    const bo = connect('bo')
    const track = { currentDirection: null as string | null }
    const add = vi.fn(() => void bo.ours.push(track))
    const done = room.withTurn('bo', 'video', add)
    await later()
    expect(add).not.toHaveBeenCalled()
    captured.receive('media-turn', 'go', 'bo')
    await done
    expect(add).toHaveBeenCalledOnce()
    await later()
    expect(captured.sent).not.toContainEqual(['media-turn', 'pass', 'bo'])
    track.currentDirection = 'sendonly'
    bo.signal('stable')
    expect(captured.sent).toContainEqual(['media-turn', 'pass', 'bo'])
  })

  test('friends who are ready do not wait for one who is not', async () => {
    const room = join()
    connect('bo', opened)
    const mei = connect('mei')
    room.addStream(camera)
    expect(added()).toEqual([['camera', ['bo']]])
    mei.offer('audio', 'video')
    await later()
    expect(added()).toEqual([
      ['camera', ['bo']],
      ['camera', 'mei'],
    ])
  })

  test('a shared screen waits behind the camera, in order', async () => {
    const room = join()
    const bo = connect('bo')
    room.addStream(camera, 'bo')
    room.addStream(screen, 'bo')
    bo.offer('audio', 'video')
    await later()
    // There was room for one of them. The other needs an offer of its own.
    expect(added()).toEqual([['camera', 'bo']])
    captured.receive('media-turn', 'go', 'bo')
    await later()
    expect(added()).toEqual([
      ['camera', 'bo'],
      ['screen', 'bo'],
    ])
  })

  test('a stream taken back while it waits is never sent', async () => {
    const room = join()
    const bo = connect('bo')
    room.addStream(camera, 'bo')
    room.addStream(screen, 'bo')
    room.removeStream(camera)
    bo.offer('audio', 'video', 'video')
    await later()
    expect(added()).toEqual([['screen', 'bo']])
  })

  test.each([
    ['the friend leaves', () => captured.onPeerLeave?.('bo')],
    ['we leave', (room: TopicRoom) => void room.leave()],
  ])('nothing is sent after %s', async (_, end) => {
    const room = join()
    connect('bo')
    room.addStream(camera, 'bo')
    end(room)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(added()).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  test('a friend who reconnects gets the stream once, on the new connection', async () => {
    const room = join()
    room.onPeerJoin((peerId) => void room.addStream(camera, peerId))
    const old = connect('bo')
    const now = connect('bo')
    old.offer('audio', 'video')
    await later()
    expect(added()).toEqual([])
    now.offer('audio', 'video')
    await later()
    expect(added()).toEqual([['camera', 'bo']])
  })

  test('rooms without media keep out of it', () => {
    const room = joinTopic({ topic: 't', password: 'p' })
    connect('bo')
    expect(captured.sent).toEqual([])
    room.addStream(camera, 'bo')
    expect(added()).toHaveLength(1)
  })
})
