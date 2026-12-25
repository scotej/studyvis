// Whose turn it is to start sending something new on a connection.
//
// When both sides add a camera or a screen at once, their offers cross and one
// side has to roll its own back. WebKit never unmutes what that side receives:
// the friend's voice and face arrive, are decoded, and are never played, until
// they reconnect. No renegotiation brings them back, and repairing it in place
// can crash the page, so offers must not cross in the first place. (Taking a
// track away makes an offer too, but a crossing there does no harm.)
//
// Trystero rolls back on the side that didn't open the connection, so that side
// asks first. The opener hands the turn over, once its own offers are through,
// and adds nothing until the asker passes it back. In the usual case the opener's
// offer is on its way already, and the asker answers it with as much of its own
// as it has room for: one exchange for both directions.
//
// The asker asks once as soon as the two connect, so by the time a camera has
// opened both know where they stand. A build that predates this never answers.
// It is waited for briefly, which covers both cameras being on already, and then
// left alone.

export type TurnMessage = 'ask' | 'go' | 'mine' | 'pass'

// Long enough for an offer that is already on its way.
export const NO_ANSWER_MS = 1_000
// Only something broken takes this long, once a friend has shown they take turns.
export const STUCK_MS = 10_000

export type MediaTurnsDeps = {
  connectionOf: (peerId: string) => RTCPeerConnection | undefined
  send: (message: TurnMessage, peerId: string) => void
}

export type MediaTurns = {
  // Two apps have connected, before either adds anything.
  meet: (peerId: string) => void
  // Null when tracks of these kinds can be added now.
  take: (peerId: string, kinds: string[]) => Promise<void> | null
  // Around adding them. Trystero attaches a stream a moment after it is asked.
  attaching: (peerId: string) => () => void
  receive: (message: unknown, peerId: string) => void
  forget: (peerId: string) => void
  close: () => void
}

type Timer = ReturnType<typeof setTimeout>

type Shared = {
  connection: RTCPeerConnection
  attaching: number
  // Runs out on tracks that are never negotiated, so nothing waits for ever.
  patience?: Timer
  stopWatching: () => void
}

type Opener = Shared & {
  opens: true
  // They asked, and get the turn once everything of ours is through.
  owesTurn: boolean
  // Turns handed over and not passed back yet. Ours wait behind them.
  given: number
  hold: Queued | null
  holdBy?: Timer
}

type Asker = Shared & {
  opens: false
  // Null until the friend's build has shown whether it takes turns.
  answers: boolean | null
  answerBy?: Timer
  asked: boolean
  askedBy?: Timer
  queue: Queued[]
  // One `pass` is due for each `go`, so that a late one can't end a newer turn.
  owesPass: number
  // What the friend's offer still has room for, while it is being answered.
  room: string[]
}

type Queued = { kinds: string[]; done: Promise<void>; release: () => void }

export function createMediaTurns({
  connectionOf,
  send,
}: MediaTurnsDeps): MediaTurns {
  const peers = new Map<string, Opener | Asker>()
  let closed = false

  const forget = (peerId: string) => {
    const peer = peers.get(peerId)
    if (!peer) return
    peers.delete(peerId)
    peer.stopWatching()
    clearTimeout(peer.patience)
    if (peer.opens) endHold(peer)
    else {
      clearTimeout(peer.answerBy)
      releaseAll(peer)
    }
  }

  // Hands over what is owed, once every track of ours is through.
  const settle = (peer: Opener | Asker, peerId: string, stuck = false) => {
    const owes = peer.opens ? peer.owesTurn : peer.owesPass > 0
    if (peers.get(peerId) !== peer || !owes || peer.attaching > 0) return
    if (!stuck && !isThrough(peer.connection)) {
      peer.patience ??= setTimeout(() => {
        peer.patience = undefined
        settle(peer, peerId, true)
      }, STUCK_MS)
      return
    }
    clearTimeout(peer.patience)
    peer.patience = undefined
    if (peer.opens) {
      peer.owesTurn = false
      peer.given += 1
      hold(peer)
      send('go', peerId)
      return
    }
    for (; peer.owesPass > 0; peer.owesPass -= 1) send('pass', peerId)
  }

  const ask = (peer: Asker, peerId: string) => {
    if (peer.asked) return
    peer.asked = true
    peer.askedBy = setTimeout(() => releaseAll(peer), STUCK_MS)
    if (peer.answers === null) {
      peer.answerBy ??= setTimeout(() => {
        peer.answers ??= false
        if (!peer.answers) releaseAll(peer)
      }, NO_ANSWER_MS)
    }
    send('ask', peerId)
  }

  const onSignal = (peer: Opener | Asker, peerId: string) => {
    const state = peer.connection.signalingState
    if (!peer.opens) {
      peer.room =
        state === 'have-remote-offer' ? unusedLines(peer.connection) : []
      while (peer.queue[0] && claim(peer, peer.queue[0].kinds)) {
        peer.queue.shift()!.release()
      }
    }
    if (state === 'stable') settle(peer, peerId)
  }

  const peerFor = (peerId: string): Opener | Asker | null => {
    const connection = connectionOf(peerId)
    // A room takes a moment to leave, and friends can still be heard meanwhile.
    if (!connection || closed) return null
    const known = peers.get(peerId)
    if (known?.connection === connection) return known
    if (known) forget(peerId)
    const onChange = () => onSignal(peer, peerId)
    const shared: Shared = {
      connection,
      attaching: 0,
      stopWatching: () =>
        connection.removeEventListener('signalingstatechange', onChange),
    }
    // Trystero listens for the data channel only where it didn't open it.
    const peer: Opener | Asker = connection.ondatachannel
      ? {
          ...shared,
          opens: false,
          answers: null,
          asked: false,
          queue: [],
          owesPass: 0,
          room: [],
        }
      : { ...shared, opens: true, owesTurn: false, given: 0, hold: null }
    connection.addEventListener('signalingstatechange', onChange)
    peers.set(peerId, peer)
    return peer
  }

  return {
    meet: (peerId) => {
      const peer = peerFor(peerId)
      if (peer && !peer.opens && peer.answers === null) ask(peer, peerId)
    },
    take: (peerId, kinds) => {
      const peer = peerFor(peerId)
      if (!peer) return null
      if (peer.opens) {
        // Someone who asked while our offer was out may have more to send than
        // it has room for, so anything new of ours goes after that.
        return peer.hold || peer.owesTurn ? hold(peer).done : null
      }
      if (peer.answers === false) return null
      if (peer.queue.length === 0) {
        if (peer.owesPass > 0 || claim(peer, kinds)) return null
      }
      const add = queued(kinds)
      peer.queue.push(add)
      ask(peer, peerId)
      return add.done
    },
    attaching: (peerId) => {
      const peer = peerFor(peerId)
      if (!peer) return () => {}
      peer.attaching += 1
      return () => {
        peer.attaching -= 1
        settle(peer, peerId)
      }
    },
    receive: (message, peerId) => {
      const peer = peerFor(peerId)
      if (!peer) return
      if (peer.opens) {
        if (message === 'pass') {
          peer.given -= 1
          if (peer.given <= 0) endHold(peer)
        }
        if (message !== 'ask') return
        peer.owesTurn = true
        settle(peer, peerId)
        if (peer.owesTurn) send('mine', peerId)
        return
      }
      if (message !== 'go' && message !== 'mine') return
      peer.answers = true
      clearTimeout(peer.answerBy)
      if (message === 'mine') return
      peer.owesPass += 1
      // What was waiting is added first. Then the turn goes back.
      void releaseAll(peer).then(() => settle(peer, peerId))
    },
    forget,
    close: () => {
      for (const peerId of [...peers.keys()]) forget(peerId)
      closed = true
    },
  }
}

function queued(kinds: string[]): Queued {
  let release = () => {}
  const done = new Promise<void>((resolve) => (release = resolve))
  return { kinds, done, release }
}

function hold(peer: Opener): Queued {
  if (!peer.hold) {
    peer.hold = queued([])
    peer.holdBy = setTimeout(() => endHold(peer), STUCK_MS)
  }
  return peer.hold
}

function endHold(peer: Opener): void {
  clearTimeout(peer.holdBy)
  peer.given = 0
  peer.hold?.release()
  peer.hold = null
}

function releaseAll(peer: Asker): Promise<unknown> {
  clearTimeout(peer.askedBy)
  peer.asked = false
  const adds = peer.queue.splice(0)
  for (const add of adds) add.release()
  return Promise.all(adds.map((add) => add.done))
}

// Takes room in the friend's offer, if there is enough for all of it.
function claim(peer: Asker, kinds: string[]): boolean {
  if (peer.connection.signalingState !== 'have-remote-offer') return false
  const left = [...peer.room]
  for (const kind of kinds) {
    const at = left.indexOf(kind)
    if (at < 0) return false
    left.splice(at, 1)
  }
  peer.room = left
  return true
}

// The kinds of new lines in an offer that nothing of ours is using. An answer
// can fill these, but can't add any.
function unusedLines(connection: RTCPeerConnection): string[] {
  return connection
    .getTransceivers()
    .filter(
      ({ sender, currentDirection }) =>
        !sender.track && currentDirection === null
    )
    .map(({ receiver }) => receiver.track.kind)
}

// Every track of ours has been offered and answered.
function isThrough(connection: RTCPeerConnection): boolean {
  return (
    connection.signalingState === 'stable' &&
    connection
      .getTransceivers()
      .every(
        ({ sender, currentDirection }) =>
          !sender.track || /send/.test(currentDirection ?? '')
      )
  )
}
