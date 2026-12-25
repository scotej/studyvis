// Everything a call sends, per friend.
//
// `sync()` makes each connection match what should be going out right now.
// Turning a camera off, sharing a second time or pausing for a friend who can't
// see it swaps a track with `replaceTrack`, which stops the encoder and needs no
// renegotiation. A disabled track would keep encoding black frames.
//
// Two reasons the senders are recorded here instead of looked up:
// - The connection is shared with presence and the inbox and outlives the call.
// - A sender with no track can't be matched to a stream, so trystero would leave
//   it behind when the call ends.

import { logger } from '@/lib/log'
import type { TopicRoom } from '@/lib/trystero'

import {
  cameraLimits,
  isH264,
  screenCodecOrder,
  screenLimits,
  type CameraSize,
  type SenderLimits,
} from './callPolicy'

const log = logger.child('call.publisher')

type Slot = 'audio' | 'camera' | 'screen'

type Link = {
  connection: RTCPeerConnection
  senders: Map<Slot, RTCRtpSender>
  // Tracks waiting for their turn to be added.
  adding: Map<Slot, Promise<void>>
  // Trystero has attached what the stream held. Adding a track before that
  // would collide with its own addTrack.
  facesAttached: boolean
  // The same for the shared screen. Trystero attaches a stream once, so after
  // that a screen that is still missing its sender is ours to add.
  screenAttached: boolean
  sharing: boolean
  stopWatching: () => void
}

export type CallPublisherArgs = {
  room: Pick<TopicRoom, 'addStream' | 'getPeers' | 'withTurn'>
  // Friends match incoming tracks by stream id, so both streams stay the same
  // objects for the whole call and only their tracks change.
  faces: MediaStream
  screen: MediaStream
  // WebKitGTK renumbers payload types when an order is set, and has no H.264.
  canOrderCodecs: boolean
}

export type CallPublisher = {
  connect: (peerId: string) => Promise<void>
  disconnect: (peerId: string) => void
  publishScreen: (
    peerId: string,
    metadata?: Parameters<TopicRoom['addStream']>[2]
  ) => Promise<void>
  unpublishScreen: () => void
  setCameraSize: (size: CameraSize) => void
  // False while a friend's window is hidden: they get sound and no pictures.
  setWatching: (peerId: string, watching: boolean) => void
  // Sends what you have now. Settles once what was sent before is out of the
  // way. `sent` runs for each friend when theirs is on its way, which can be
  // later: the first picture may have to wait its turn.
  sync: (sent?: (peerId: string) => void) => Promise<void>
  release: () => void
}

export function createCallPublisher({
  room,
  faces,
  screen,
  canOrderCodecs,
}: CallPublisherArgs): CallPublisher {
  const links = new Map<string, Link>()
  const notWatching = new Set<string>()
  // What each track is for, kept after it leaves its stream: trystero attaches
  // tracks a moment after it is asked to, and one that was stopped in between
  // must still be found and cleaned up.
  const slotOf = new WeakMap<MediaStreamTrack, Slot>()
  const swapTrack = createTrackSwapper()
  const limitSender = createSenderLimiter()
  let cameraSize: CameraSize = 'tile'

  const trackFor = (slot: Slot, peerId: string, link: Link) => {
    if (slot === 'audio') return faces.getAudioTracks()[0] ?? null
    if (notWatching.has(peerId)) return null
    if (slot === 'camera') return faces.getVideoTracks()[0] ?? null
    return link.sharing ? (screen.getVideoTracks()[0] ?? null) : null
  }

  const tune = (link: Link) => {
    const camera = link.senders.get('camera')
    if (camera) limitSender(camera, cameraLimits(cameraSize, links.size))
    const shared = link.senders.get('screen')
    if (shared) {
      const captured = screen.getVideoTracks()[0]?.getSettings() ?? {}
      limitSender(shared, screenLimits(links.size, captured), true)
    }
  }
  const tuneAll = () => {
    for (const link of links.values()) tune(link)
  }

  // Runs before the browser fires `negotiationneeded`, so the first offer
  // already carries the codec order and the first frame obeys the limits.
  const adopt = (link: Link, slot: Slot, sender: RTCRtpSender) => {
    link.senders.set(slot, sender)
    if (slot === 'screen' && canOrderCodecs) {
      preferScreenCodec(link.connection, sender)
    }
    tune(link)
  }

  const noteTracks = () => {
    for (const track of faces.getAudioTracks()) slotOf.set(track, 'audio')
    for (const track of faces.getVideoTracks()) slotOf.set(track, 'camera')
    for (const track of screen.getVideoTracks()) slotOf.set(track, 'screen')
  }

  const adoptAttached = (link: Link) => {
    noteTracks()
    for (const sender of link.connection.getSenders()) {
      const slot = sender.track ? slotOf.get(sender.track) : undefined
      if (slot && !link.senders.has(slot)) adopt(link, slot, sender)
    }
  }

  // A camera that comes on after the friend is connected, or a screen whose
  // stream was attached empty. Checked again when the turn comes, because the
  // friend may have left or the camera gone off by then.
  const addLate = (peerId: string, link: Link, slot: Slot) => {
    const known = link.adding.get(slot)
    if (known) return known
    const adding = room
      .withTurn(peerId, slot === 'audio' ? 'audio' : 'video', () => {
        link.adding.delete(slot)
        const track = trackFor(slot, peerId, link)
        if (!track || link.senders.has(slot)) return
        if (links.get(peerId) !== link) return
        const stream = slot === 'screen' ? screen : faces
        adopt(link, slot, link.connection.addTrack(track, stream))
      })
      .catch((err: unknown) => log.warn('track.add_failed', { slot, err }))
    link.adding.set(slot, adding)
    return adding
  }

  const syncLink = (peerId: string, link: Link) => {
    const swaps: Promise<void>[] = []
    const adds: Promise<void>[] = []
    for (const slot of ['audio', 'camera', 'screen'] as const) {
      const track = trackFor(slot, peerId, link)
      const sender = link.senders.get(slot)
      const attached =
        slot === 'screen' ? link.screenAttached : link.facesAttached
      if (sender) swaps.push(swapTrack(sender, track))
      else if (track && attached) adds.push(addLate(peerId, link, slot))
    }
    return { swaps, adds }
  }
  const settleLink = async (peerId: string, link: Link) => {
    const { swaps, adds } = syncLink(peerId, link)
    await Promise.all([...swaps, ...adds])
  }

  const unlink = (peerId: string, link: Link) => {
    links.delete(peerId)
    link.stopWatching()
    for (const sender of link.senders.values()) {
      try {
        link.connection.removeTrack(sender)
      } catch {
        // The connection is already closed.
      }
    }
  }

  const linkTo = (peerId: string): Link | null => {
    const connection = room.getPeers()[peerId]
    if (!connection) return null
    const current = links.get(peerId)
    if (current?.connection === connection) return current
    if (current) unlink(peerId, current)
    const link: Link = {
      connection,
      senders: new Map(),
      adding: new Map(),
      facesAttached: false,
      screenAttached: false,
      sharing: false,
      stopWatching: () => {},
    }
    // If both sides start sending at once, one side's offer is rolled back and
    // its encoder settings can go with it.
    const retune = () => {
      if (connection.signalingState === 'stable') tune(link)
    }
    connection.addEventListener('signalingstatechange', retune)
    link.stopWatching = () =>
      connection.removeEventListener('signalingstatechange', retune)
    links.set(peerId, link)
    tuneAll()
    return link
  }

  return {
    connect: async (peerId) => {
      const link = linkTo(peerId)
      if (!link) return
      noteTracks()
      await room.addStream(faces, peerId)
      if (links.get(peerId) !== link) return
      adoptAttached(link)
      link.facesAttached = true
      await settleLink(peerId, link)
    },
    disconnect: (peerId) => {
      notWatching.delete(peerId)
      const link = links.get(peerId)
      if (!link) return
      unlink(peerId, link)
      tuneAll()
    },
    publishScreen: async (peerId, metadata) => {
      const link = linkTo(peerId)
      if (!link) return
      noteTracks()
      // The first share attaches the track. Later ones only announce the
      // stream again, and the new track goes into the same sender.
      await room.addStream(screen, peerId, metadata)
      if (links.get(peerId) !== link) return
      adoptAttached(link)
      link.screenAttached = true
      link.sharing = screen.getVideoTracks().length > 0
      await settleLink(peerId, link)
      tune(link)
    },
    unpublishScreen: () => {
      for (const [peerId, link] of links) {
        link.sharing = false
        void settleLink(peerId, link)
      }
    },
    setCameraSize: (size) => {
      if (size === cameraSize) return
      cameraSize = size
      tuneAll()
    },
    setWatching: (peerId, watching) => {
      if (watching) notWatching.delete(peerId)
      else notWatching.add(peerId)
      const link = links.get(peerId)
      if (link) void settleLink(peerId, link)
    },
    sync: async (sent) => {
      noteTracks()
      await Promise.all(
        [...links].map(async ([peerId, link]) => {
          const { swaps, adds } = syncLink(peerId, link)
          await Promise.all(swaps)
          const done = () => {
            if (links.get(peerId) === link) sent?.(peerId)
          }
          if (adds.length === 0) done()
          else void Promise.all(adds).then(done)
        })
      )
    },
    release: () => {
      for (const [peerId, link] of links) unlink(peerId, link)
      notWatching.clear()
    },
  }
}

// One replaceTrack at a time per sender, always ending on the last track asked
// for however fast someone clicks.
function createTrackSwapper() {
  type Swap = {
    wanted: MediaStreamTrack | null
    busy: boolean
    done: Promise<void>
  }
  const swaps = new WeakMap<RTCRtpSender, Swap>()

  const run = async (sender: RTCRtpSender, swap: Swap): Promise<void> => {
    swap.busy = true
    try {
      let sent = sender.track
      while (sent !== swap.wanted) {
        const next = swap.wanted
        await sender.replaceTrack(next)
        sent = next
      }
    } catch (err) {
      log.warn('track.replace_failed', { err })
    } finally {
      swap.busy = false
    }
  }

  return (
    sender: RTCRtpSender,
    track: MediaStreamTrack | null
  ): Promise<void> => {
    const swap: Swap = swaps.get(sender) ?? {
      wanted: track,
      busy: false,
      done: Promise.resolve(),
    }
    swaps.set(sender, swap)
    swap.wanted = track
    if (!swap.busy) swap.done = run(sender, swap)
    return swap.done
  }
}

// setParameters needs the result of a getParameters from the same turn, so
// changes to one sender wait for each other. A refusal only costs efficiency.
function createSenderLimiter() {
  const queue = new WeakMap<RTCRtpSender, Promise<void>>()

  const apply = async (
    sender: RTCRtpSender,
    { degradationPreference, ...limits }: SenderLimits,
    pinH264: boolean
  ) => {
    try {
      const parameters = sender.getParameters()
      const encoding = parameters.encodings[0]
      if (!encoding) return
      Object.assign(encoding, limits)
      if (degradationPreference) {
        parameters.degradationPreference = degradationPreference
      }
      // The friend's answer decides the order. When it still puts something
      // else first, Chromium can be told directly; other engines ignore this.
      const [first] = parameters.codecs
      const h264 = parameters.codecs.find(isH264)
      if (pinH264 && first && h264 && !isH264(first)) {
        Object.assign(encoding, { codec: h264 })
      }
      await sender.setParameters(parameters)
    } catch (err) {
      log.debug('sender.limit_failed', { err })
    }
  }

  return (sender: RTCRtpSender, limits: SenderLimits, pinH264 = false) => {
    const previous = queue.get(sender) ?? Promise.resolve()
    queue.set(
      sender,
      previous.then(() => apply(sender, limits, pinH264))
    )
  }
}

function preferScreenCodec(
  connection: RTCPeerConnection,
  sender: RTCRtpSender
): void {
  try {
    const codecs = RTCRtpReceiver.getCapabilities('video')?.codecs
    const transceiver = connection
      .getTransceivers()
      .find((candidate) => candidate.sender === sender)
    if (codecs) transceiver?.setCodecPreferences(screenCodecOrder(codecs))
  } catch (err) {
    log.debug('screen.codec_order_failed', { err })
  }
}
