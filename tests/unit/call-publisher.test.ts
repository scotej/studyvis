import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  createCallPublisher,
  type CallPublisher,
} from '@/features/call/callPublisher'

import {
  FakeConnection,
  FakeStream,
  FakeTrack,
  settle,
  type FakeSender,
} from './call-fakes'

let faces: FakeStream
let screen: FakeStream
let connections: Record<string, FakeConnection>
let publisher: CallPublisher
// Trystero announces a stream before it attaches the tracks.
let announce: () => Promise<void>
let turn: Promise<void>

function build(canOrderCodecs = true): CallPublisher {
  const owned = new Set<string>()
  return createCallPublisher({
    room: {
      withTurn: async (_peerId, _kind, add) => {
        await turn
        add()
      },
      getPeers: () =>
        connections as unknown as Record<string, RTCPeerConnection>,
      addStream: async (stream, peerId) => {
        await announce()
        const key = `${(stream as unknown as FakeStream).id}:${String(peerId)}`
        if (owned.has(key)) return
        owned.add(key)
        for (const track of (stream as unknown as FakeStream).getTracks()) {
          connections[peerId as string]!.addTrack(track)
        }
      },
    },
    faces: faces as unknown as MediaStream,
    screen: screen as unknown as MediaStream,
    canOrderCodecs,
  })
}

beforeEach(() => {
  faces = new FakeStream([new FakeTrack('audio'), new FakeTrack('video')])
  screen = new FakeStream()
  connections = { bo: new FakeConnection() }
  announce = () => Promise.resolve()
  turn = Promise.resolve()
  vi.stubGlobal('RTCRtpReceiver', {
    getCapabilities: () => ({
      codecs: [{ mimeType: 'video/VP8' }, { mimeType: 'video/H264' }],
    }),
  })
  publisher = build()
})
afterEach(() => vi.unstubAllGlobals())

const camera = () => faces.getVideoTracks()[0]!
function setCamera(track: FakeTrack | null) {
  for (const old of faces.getVideoTracks()) faces.removeTrack(old)
  if (track) faces.addTrack(track)
  return publisher.sync()
}
async function share(track = new FakeTrack('video', { width: 1920 })) {
  screen.addTrack(track)
  await publisher.publishScreen('bo')
  await settle()
  return track
}
function unshare() {
  publisher.unpublishScreen()
  for (const track of screen.getTracks()) screen.removeTrack(track)
  return settle()
}

describe('a friend joins', () => {
  test('gets your voice and face once, already limited', async () => {
    await publisher.connect('bo')
    await settle()
    expect(connections.bo!.senders).toHaveLength(2)
    expect(connections.bo!.sender('video')!.limits).toMatchObject({
      maxBitrate: 600_000,
      maxFramerate: 24,
    })
    expect(connections.bo!.sender('audio')!.limits).toEqual({})
  })

  test('limits follow the number of viewers', async () => {
    connections.mei = new FakeConnection()
    await publisher.connect('bo')
    await publisher.connect('mei')
    await settle()
    expect(connections.bo!.sender('video')!.limits.maxBitrate).toBe(450_000)
    publisher.disconnect('mei')
    await settle()
    expect(connections.bo!.sender('video')!.limits.maxBitrate).toBe(600_000)
  })

  test('a camera switched on while they were being added is sent once', async () => {
    faces = new FakeStream([new FakeTrack('audio')])
    publisher = build()
    let attach = () => {}
    announce = () => new Promise((resolve) => (attach = resolve))
    const joining = publisher.connect('bo')
    await setCamera(new FakeTrack('video'))
    expect(connections.bo!.senders).toHaveLength(0)
    attach()
    await joining
    expect(connections.bo!.senders).toHaveLength(2)
  })

  test('a replaced connection starts over, and the old one is let go', async () => {
    await publisher.connect('bo')
    const old = connections.bo!
    connections.bo = new FakeConnection()
    await publisher.connect('bo')
    expect(old.removed).toHaveLength(2)
  })
})

describe('the camera', () => {
  test('off empties the sender instead of sending black, on refills it', async () => {
    await publisher.connect('bo')
    const sender = connections.bo!.sender('video')!
    await setCamera(null)
    expect(sender.track).toBeNull()
    const next = new FakeTrack('video')
    await setCamera(next)
    expect(sender.track).toBe(next)
    expect(connections.bo!.senders).toHaveLength(2)
  })

  test('on for the first time in the call adds one sender, with limits', async () => {
    faces = new FakeStream([new FakeTrack('audio')])
    publisher = build()
    await publisher.connect('bo')
    await setCamera(new FakeTrack('video'))
    await publisher.sync()
    await settle()
    expect(connections.bo!.senders).toHaveLength(2)
    expect(connections.bo!.sender('video')!.limits.maxBitrate).toBe(600_000)
  })

  test('waiting for its turn, it is added once and as it is by then', async () => {
    faces = new FakeStream([new FakeTrack('audio')])
    publisher = build()
    await publisher.connect('bo')
    let go = () => {}
    turn = new Promise((resolve) => (go = resolve))
    void setCamera(new FakeTrack('video'))
    const last = new FakeTrack('video')
    const done = setCamera(last)
    await settle()
    expect(connections.bo!.senders).toHaveLength(1)
    await done
    go()
    await settle()
    expect(connections.bo!.senders.map(({ track }) => track)).toEqual([
      faces.getAudioTracks()[0],
      last,
    ])
  })

  test('off again before its turn adds nothing', async () => {
    faces = new FakeStream([new FakeTrack('audio')])
    publisher = build()
    await publisher.connect('bo')
    let go = () => {}
    turn = new Promise((resolve) => (go = resolve))
    void setCamera(new FakeTrack('video'))
    void setCamera(null)
    go()
    await settle()
    expect(connections.bo!.senders).toHaveLength(1)
  })

  test('a friend who left before its turn is sent nothing', async () => {
    faces = new FakeStream([new FakeTrack('audio')])
    connections.mei = new FakeConnection()
    publisher = build()
    await publisher.connect('bo')
    await publisher.connect('mei')
    let go = () => {}
    turn = new Promise((resolve) => (go = resolve))
    const sent = vi.fn()
    faces.addTrack(new FakeTrack('video'))
    await publisher.sync(sent)
    expect(sent).not.toHaveBeenCalled()
    const { mei } = connections
    publisher.disconnect('mei')
    const before = mei.senders.length
    go()
    await settle()
    expect(mei.senders).toHaveLength(before)
    expect(connections.bo!.senders).toHaveLength(2)
    expect(sent.mock.calls).toEqual([['bo']])
  })

  test('fast clicks end on the last one', async () => {
    await publisher.connect('bo')
    const sender = connections.bo!.sender('video')!
    let open = () => {}
    sender.gate = new Promise((resolve) => (open = resolve))
    const last = new FakeTrack('video')
    void setCamera(null)
    void setCamera(new FakeTrack('video'))
    const done = setCamera(last)
    open()
    await done
    expect(sender.track).toBe(last)
  })

  test('a refused swap is tried again next time', async () => {
    await publisher.connect('bo')
    const sender = connections.bo!.sender('video')!
    const replace = sender.replaceTrack.bind(sender)
    sender.replaceTrack = () => Promise.reject(new Error('busy'))
    await setCamera(null)
    expect(sender.track).not.toBeNull()
    sender.replaceTrack = replace
    await publisher.sync()
    expect(sender.track).toBeNull()
  })

  test('shrinks to a thumbnail beside a shared screen', async () => {
    await publisher.connect('bo')
    publisher.setCameraSize('thumbnail')
    await settle()
    expect(connections.bo!.sender('video')!.limits).toMatchObject({
      maxBitrate: 150_000,
      maxFramerate: 15,
    })
  })
})

describe('a shared screen', () => {
  let shared: FakeSender

  beforeEach(async () => {
    await publisher.connect('bo')
    await share()
    shared = connections.bo!.sender('video', 1)!
  })

  test('asks for H.264 first and keeps text sharp', () => {
    expect(connections.bo!.codecOrders).toEqual([
      [{ mimeType: 'video/H264' }, { mimeType: 'video/VP8' }],
    ])
    expect(shared.parameters.degradationPreference).toBe('maintain-resolution')
    expect(shared.limits).toMatchObject({
      maxBitrate: 4_000_000,
      maxFramerate: 15,
    })
  })

  test('a second share uses the first one’s sender', async () => {
    await unshare()
    expect(shared.track).toBeNull()
    const again = await share()
    expect(shared.track).toBe(again)
    expect(connections.bo!.senders).toHaveLength(3)
  })

  test('is pinned to H.264 when the friend’s answer prefers VP8', async () => {
    shared.parameters.codecs = [
      { mimeType: 'video/VP8' },
      { mimeType: 'video/H264' },
    ]
    connections.bo!.dispatchEvent(new Event('signalingstatechange'))
    await settle()
    expect(shared.limits.codec).toEqual({ mimeType: 'video/H264' })
  })

  test('is left alone when the friend has no H.264', async () => {
    shared.parameters.codecs = [{ mimeType: 'video/VP8' }]
    connections.bo!.dispatchEvent(new Event('signalingstatechange'))
    await settle()
    expect(shared.limits.codec).toBeUndefined()
  })

  test('stopped before it was attached still lets the next one through', async () => {
    await unshare()
    connections.mei = new FakeConnection()
    await publisher.connect('mei')
    let attach = () => {}
    announce = () => new Promise((resolve) => (attach = resolve))
    screen.addTrack(new FakeTrack('video'))
    const stopped = publisher.publishScreen('mei')
    await settle()
    await unshare()
    attach()
    await stopped
    expect(connections.mei.senders).toHaveLength(2)

    // Trystero now counts the stream as attached, though it held nothing.
    announce = () => Promise.resolve()
    const next = new FakeTrack('video', { width: 1920 })
    screen.addTrack(next)
    await publisher.publishScreen('mei')
    await settle()
    const sender = connections.mei.senders.find(({ track }) => track === next)
    expect(sender?.parameters.degradationPreference).toBe('maintain-resolution')
  })

  test('stopped before it was attached leaves nothing behind', async () => {
    await unshare()
    connections.mei = new FakeConnection()
    let attach = () => {}
    await publisher.connect('mei')
    announce = () => new Promise((resolve) => (attach = resolve))
    const track = new FakeTrack('video')
    screen.addTrack(track)
    const sharing = publisher.publishScreen('mei')
    await settle()
    attach()
    await Promise.resolve()
    await unshare()
    await sharing
    await settle()
    expect(
      connections.mei.senders.filter((sender) => sender.track === track)
    ).toEqual([])
    publisher.release()
    expect(connections.mei.senders).toEqual([])
  })
})

test('Linux keeps its own codec order', async () => {
  publisher = build(false)
  await publisher.connect('bo')
  await share()
  expect(connections.bo!.codecOrders).toEqual([])
})

describe('a hidden window', () => {
  test('is sent sound and no pictures until it is back', async () => {
    await publisher.connect('bo')
    const shown = await share()
    const [voice, face, shared] = connections.bo!.senders
    publisher.setWatching('bo', false)
    await settle()
    expect(voice!.track).toBe(faces.getAudioTracks()[0])
    expect(face!.track).toBeNull()
    expect(shared!.track).toBeNull()
    publisher.setWatching('bo', true)
    await settle()
    expect(face!.track).toBe(camera())
    expect(shared!.track).toBe(shown)
  })

  test('can be reported before its connection is known', async () => {
    publisher.setWatching('bo', false)
    await publisher.connect('bo')
    expect(connections.bo!.sender('video')).toBeUndefined()
    expect(connections.bo!.sender('audio')).toBeDefined()
  })
})

describe('the end', () => {
  test('removes every sender, even one with no track', async () => {
    await publisher.connect('bo')
    await share()
    await setCamera(null)
    await unshare()
    publisher.release()
    // The connection lives on for presence and the inbox.
    expect(connections.bo!.senders).toEqual([])
    expect(connections.bo!.removed).toHaveLength(3)
  })

  test('a friend who left takes only their own senders', async () => {
    connections.mei = new FakeConnection()
    await publisher.connect('bo')
    await publisher.connect('mei')
    publisher.disconnect('mei')
    expect(connections.mei.senders).toEqual([])
    expect(connections.bo!.senders).toHaveLength(2)
  })
})
