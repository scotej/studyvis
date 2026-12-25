import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import {
  createMediaTurns,
  NO_ANSWER_MS,
  type MediaTurns,
  type TurnMessage,
} from '@/lib/webrtc/mediaTurns'

// Two apps on one connection. Each adds its streams when it likes; the browser
// takes its time to notice; messages and offers share one ordered channel, as
// they do on the wire. An offer that meets another one is a collision.
type Net = { latency: () => number; stall: () => number; lines: number }

class Side extends EventTarget {
  signalingState = 'stable'
  ondatachannel: (() => void) | null
  senders = 0
  offered = 0
  // Lines in the connection, counting an offer that is being answered.
  known = 0
  // How many of our senders the other side has answered.
  through = 0
  collisions = 0
  sentAt: number[] = []
  other!: Side
  turns: MediaTurns | null
  heard: TurnMessage[] = []
  private quietUntil = 0
  private readonly net: Net

  constructor(opens: boolean, speaks: boolean, net: Net) {
    super()
    this.net = net
    this.ondatachannel = opens ? null : () => {}
    this.turns = speaks
      ? createMediaTurns({
          connectionOf: () => this as unknown as RTCPeerConnection,
          send: (message) =>
            this.wire(() => {
              this.other.heard.push(message)
              this.other.turns?.receive(message, 'friend')
            }),
        })
      : null
  }
  getTransceivers() {
    return [
      ...Array.from({ length: this.senders }, (_, i) => ({
        sender: { track: {} as object | null },
        receiver: { track: { kind: 'video' } },
        currentDirection: i < this.through ? 'sendonly' : null,
      })),
      // Lines that only the other side uses, as this side sees them.
      ...Array.from(
        { length: Math.max(0, this.known - this.senders) },
        (_, i) => ({
          sender: { track: null },
          receiver: { track: { kind: 'video' } },
          currentDirection:
            this.senders + i < this.net.lines ? 'recvonly' : null,
        })
      ),
    ]
  }
  private set(state: string) {
    this.signalingState = state
    this.dispatchEvent(new Event('signalingstatechange'))
  }
  private wire(deliver: () => void) {
    const at = Math.max(Date.now() + this.net.latency(), this.quietUntil)
    this.quietUntil = at
    setTimeout(deliver, at - Date.now())
  }

  async add(newSenders = 1) {
    const turn = this.turns?.take('friend', Array(newSenders).fill('video'))
    if (turn) await turn
    const attached = this.turns?.attaching('friend')
    // The stream's description goes out before its tracks are attached.
    await Promise.resolve()
    this.senders += newSenders
    attached?.()
    this.sentAt.push(Date.now())
    if (newSenders > 0) setTimeout(() => this.negotiate(), this.net.stall())
  }
  private negotiate() {
    // An offer that has gone out, or an answer about to, covers it already.
    if (this.through === this.senders) return
    if (this.signalingState !== 'stable') return
    this.offered = this.senders
    this.set('have-local-offer')
    this.wire(() => this.other.receiveOffer())
  }
  private receiveOffer() {
    if (this.signalingState !== 'stable') {
      this.collisions += 1
      // Trystero: the opener ignores it, the other side rolls back.
      if (!this.ondatachannel) return
    }
    this.known = Math.max(this.net.lines, this.other.offered)
    this.set('have-remote-offer')
    setTimeout(() => {
      // An answer can't add lines to the offer. What doesn't fit needs an offer
      // of its own afterwards.
      this.net.lines = Math.max(this.net.lines, this.other.offered)
      this.through = Math.min(this.senders, this.net.lines)
      this.set('stable')
      this.wire(() => this.other.receiveAnswer())
      this.negotiate()
    }, 2)
  }
  private receiveAnswer() {
    this.through = this.offered
    this.net.lines = Math.max(this.net.lines, this.offered)
    this.set('stable')
    this.negotiate()
  }
}

function pair({
  latency = () => 20,
  stall = () => 0,
  openerSpeaks = true,
  askerSpeaks = true,
}: {
  latency?: () => number
  stall?: () => number
  openerSpeaks?: boolean
  askerSpeaks?: boolean
} = {}) {
  const net: Net = { latency, stall, lines: 0 }
  const opener = new Side(true, openerSpeaks, net)
  const asker = new Side(false, askerSpeaks, net)
  opener.other = asker
  asker.other = opener
  opener.turns?.meet('friend')
  asker.turns?.meet('friend')
  return { opener, asker, crossed: () => opener.collisions + asker.collisions }
}

beforeEach(() => vi.useFakeTimers({ now: 0 }))
afterEach(() => vi.useRealTimers())

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

test('the simulation collides when nobody takes turns', async () => {
  const { opener, asker, crossed } = pair({
    openerSpeaks: false,
    askerSpeaks: false,
  })
  void opener.add()
  void asker.add()
  await pass(1_000)
  expect(crossed()).toBeGreaterThan(0)
})

test('both cameras on: one exchange carries both, with no delay', async () => {
  const { opener, asker, crossed } = pair()
  void opener.add()
  void asker.add()
  await pass(100)
  expect(crossed()).toBe(0)
  expect(opener.sentAt).toEqual([0])
  // As soon as the opener's offer is there, in time for the answer.
  expect(asker.sentAt).toEqual([20])
  expect(asker.through).toBe(1)
  expect(asker.offered).toBe(0)
})

test('a camera that is on already waits one round trip at most', async () => {
  const { asker, crossed } = pair()
  void asker.add()
  await pass(100)
  expect(asker.sentAt).toEqual([40])
  expect(crossed()).toBe(0)
})

test('the opener waits for an asker it let go, and no longer', async () => {
  const { opener, asker, crossed } = pair()
  void asker.add()
  await pass(25)
  void opener.add()
  await pass(300)
  expect(crossed()).toBe(0)
  // Asked at 0, let go at 20, their offer here at 60, and the turn is passed
  // back as soon as our answer reaches them.
  expect(opener.sentAt[0]).toBeGreaterThanOrEqual(80)
  expect(opener.sentAt[0]).toBeLessThan(110)
})

test('an opener whose browser stalls for seconds is still waited for', async () => {
  const { opener, asker, crossed } = pair({ stall: () => 2_400 })
  void opener.add()
  void asker.add()
  await pass(6_000)
  expect(crossed()).toBe(0)
  expect(asker.senders).toBe(1)
  expect(asker.sentAt[0]).toBeGreaterThan(2_400)
})

test('more than fits the answer, and a second stream meanwhile, still never cross', async () => {
  const { opener, asker, crossed } = pair()
  void opener.add(1)
  void asker.add(2)
  // A shared screen that follows the opener's voice before the first answer.
  await pass(30)
  void opener.add(1)
  await pass(1_000)
  expect(crossed()).toBe(0)
  expect([opener.through, asker.through]).toEqual([2, 2])
})

test('a message that arrives while leaving starts nothing', () => {
  const connection = Object.assign(new EventTarget(), {
    ondatachannel: null,
    signalingState: 'stable',
    getTransceivers: () => [],
  })
  const listen = vi.spyOn(connection, 'addEventListener')
  const send = vi.fn()
  const turns = createMediaTurns({
    connectionOf: () => connection as unknown as RTCPeerConnection,
    send,
  })
  turns.close()
  turns.receive('ask', 'bo')
  turns.meet('bo')
  expect(listen).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

test('a stream that was attached before holds nobody up', async () => {
  const { opener, asker } = pair()
  void opener.add()
  void asker.add()
  await pass(500)
  void asker.add(0)
  await pass(100)
  const from = Date.now()
  void opener.add()
  await pass(100)
  expect(opener.sentAt.at(-1)).toBe(from)
})

test('a pass for an earlier turn does not end the next one', () => {
  const sent: TurnMessage[] = []
  const connection = Object.assign(new EventTarget(), {
    ondatachannel: null,
    signalingState: 'stable',
    getTransceivers: () => [],
  })
  const turns = createMediaTurns({
    connectionOf: () => connection as unknown as RTCPeerConnection,
    send: (message) => sent.push(message),
  })
  turns.receive('ask', 'bo')
  turns.receive('ask', 'bo')
  expect(sent).toEqual(['go', 'go'])
  turns.receive('pass', 'bo')
  expect(turns.take('bo', ['video'])).not.toBeNull()
  turns.receive('pass', 'bo')
  expect(turns.take('bo', ['video'])).toBeNull()
  turns.close()
})

describe('a friend on a build from before this', () => {
  test('is asked once, waited for briefly, and not asked again', async () => {
    const { opener, asker } = pair({ openerSpeaks: false })
    void asker.add()
    await pass(NO_ANSWER_MS - 1)
    expect(asker.sentAt).toEqual([])
    await pass(1)
    expect(asker.sentAt).toEqual([NO_ANSWER_MS])
    await pass(500)
    void asker.add()
    await pass(0)
    expect(asker.sentAt).toHaveLength(2)
    // Older builds drop a friend after 64 messages they don't know.
    expect(opener.heard).toEqual(['ask'])
  })

  test('with their camera on, nothing crosses and nothing waits', async () => {
    const { opener, asker, crossed } = pair({ openerSpeaks: false })
    void opener.add()
    void asker.add()
    await pass(100)
    expect(crossed()).toBe(0)
    expect(asker.sentAt).toEqual([20])
  })

  test('who would be the one to ask is let through as before', async () => {
    const { opener } = pair({ askerSpeaks: false })
    void opener.add()
    await pass(0)
    expect(opener.sentAt).toEqual([0])
  })
})

test('leaving ends every wait', async () => {
  const { opener, asker } = pair()
  const wait = asker.turns!.take('friend', ['video'])
  asker.turns!.close()
  await expect(wait).resolves.toBeUndefined()
  opener.turns!.close()
  await pass(100)
  expect(vi.getTimerCount()).toBe(0)
})

// mulberry32: small, seeded, and the same on every machine.
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('no two offers cross, and everything is sent, whatever the timing', async () => {
  const failures: string[] = []
  for (let seed = 1; seed <= 400; seed += 1) {
    const roll = random(seed)
    const base = 2 + roll() * 300
    const { opener, asker, crossed } = pair({
      latency: () => base * (0.5 + roll()),
      // Now and then the browser takes seconds, as WebKit was seen to.
      stall: () => (roll() < 0.15 ? roll() * 3_000 : roll() * 30),
    })
    const wanted = [0, 0]
    for (let i = 0; i < 5; i += 1) {
      const side = roll() < 0.5 ? 0 : 1
      const senders = roll() < 0.2 ? 0 : 1 + Math.floor(roll() * 2)
      wanted[side]! += senders
      setTimeout(
        () => void (side === 0 ? opener : asker).add(senders),
        // Mostly bunched together, where offers would cross.
        roll() * (roll() < 0.7 ? 400 : 8_000)
      )
    }
    await pass(40_000)
    if (crossed() > 0) failures.push(`seed ${seed}: ${crossed()} crossed`)
    if (opener.through !== wanted[0] || asker.through !== wanted[1]) {
      failures.push(`seed ${seed}: something was never sent`)
    }
  }
  expect(failures).toEqual([])
})
