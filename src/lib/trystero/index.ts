// Wrapper over trystero's joinRoom: every room in the app goes through
// `joinTopic`, which returns a `TopicRoom` that (a) fans out
// onPeerJoin/Leave/Stream to MULTIPLE subscribers — raw trystero rooms are
// last-listener-wins, so calling room.onPeerJoin directly silently clobbers
// every other subscriber — and (b) can race several discovery transports
// (Nostr + MQTT) on one topic and merge them, with refcounted per-peer
// transport tracking (#47 C1) so a peer counts as joined while ANY transport
// holds them. Data-only rooms (pairing, presence, inbox, invite send) race
// both transports; the media-carrying SESSION room stays single-strategy
// Nostr — a peer connected over two transport rooms would open duplicate
// RTCPeerConnections and double every video stream (needs its own design
// pass).

import {
  getRelaySockets as getMqttRelaySockets,
  joinRoom as joinRoomMqtt,
} from '@trystero-p2p/mqtt'
import {
  getRelaySockets,
  joinRoom,
  selfId,
  type DataPayload,
  type JoinError,
  type JoinRoomCallbacks,
  type JsonValue,
  type ProgressHandler,
  type Room,
  type TargetPeers,
  type TurnServerConfig,
} from 'trystero'

import { logger } from '@/lib/log'
import { managedTurn } from '@/lib/managedTurn'
import { createManagedTurnPeerConnection } from '@/lib/webrtc/managedTurnPeerConnection'
import { createResilientPeerConnection } from '@/lib/webrtc/resilientPeerConnection'
import { createMediaTurns, type TurnMessage } from '@/lib/webrtc/mediaTurns'
import { DEFAULT_MQTT_BROKER_URLS } from './mqttRelayUrls'
import { DEFAULT_RELAY_URLS } from './relays'

const log = logger.child('p2p.trystero')

export const APP_ID = 'studyvis'

export const MEDIA_TURN_ACTION = 'media-turn'

// #264 — every RTCPeerConnection trystero builds gets the transient-disconnect
// hold. It is applied here rather than per-caller because @trystero-p2p/core
// shares ONE connection per friend across every room of an appId
// (SharedPeerManager): the session room usually binds to the connection the
// presence room already created, so a session-only polyfill would never be the
// one in effect. Undefined outside a webview (node-env tests), where trystero
// falls back to the global constructor it can't find either.
const resilientPeerConnection =
  typeof RTCPeerConnection === 'function'
    ? createManagedTurnPeerConnection(
        createResilientPeerConnection(RTCPeerConnection),
        managedTurn
      )
    : undefined

const resilientRtcConfig = resilientPeerConnection
  ? { rtcPolyfill: resilientPeerConnection }
  : {}

// Discovery transports trystero can rendezvous over. 'nostr' is the default
// (curated relay pin in ./relays); 'mqtt' uses the separate curated broker pin
// in ./mqttRelayUrls and is raced alongside Nostr for pairing so a single
// failing layer (dead relays, blocked relay hostnames, or a clock-skewed peer)
// doesn't strand the pair. Both share one @trystero-p2p/core, hence one peerId
// per peer.
export type Strategy = 'nostr' | 'mqtt'

export type { JoinError }

// F1 — surface trystero's join-error stream to consumers. The underlying
// callback fires on a room-level failure (a peer's offer/answer fails to
// decrypt under the room password, or a peer handshake errors out) — distinct
// from "the relays are unreachable", which F2 reads from getRelaySockets. A
// thrown handler must never crash the room, so the wrapper wraps each fan-out
// call in a try/catch the same way onPeerJoinedTopic notifications are guarded.
export type JoinErrorHandler = (details: JoinError) => void

// F2 — live per-relay socket map for the connection-diagnostics panel. Keyed by
// relay URL; each value is the raw WebSocket whose `readyState` (0 CONNECTING,
// 1 OPEN, 2 CLOSING, 3 CLOSED) drives the per-relay dot. trystero types this as
// `any`; we narrow it to the shape the panel actually reads. Pure local read —
// no telemetry, no network call of our own.
export type RelaySocketMap = Record<string, { readyState: number; url: string }>

export function getRelaySocketMap(): RelaySocketMap {
  try {
    return (getRelaySockets() as RelaySocketMap | undefined) ?? {}
  } catch {
    // trystero throws if no room was ever joined; treat as "nothing connected".
    return {}
  }
}

// PR-21 — the MQTT strategy's live broker-socket map. Pairing races Nostr + MQTT
// (see joinTopic/mergeRooms), so a "network down" verdict must consider BOTH
// transports: when every curated Nostr relay is blocked but MQTT connects,
// pairing still completes and the user must not be told their network is down.
// Empty when no MQTT room has ever been joined (e.g. during a Nostr-only invite).
export function getMqttRelaySocketMap(): RelaySocketMap {
  try {
    return (getMqttRelaySockets() as RelaySocketMap | undefined) ?? {}
  } catch {
    return {}
  }
}

// Trystero's `selfId` is a process-global string (one trystero instance per
// Tauri webview), so production `wrapRoom` exposes that module-global value
// as `room.selfId`. Consumers MUST read `room.selfId` (never import `selfId`
// directly): integration tests substitute their own mock room objects, each
// carrying a distinct per-peer `selfId`, so a simulated multi-peer session
// works without monkey-patching the trystero module.

export type TopicConfig = {
  topic: string
  password: string
  // Optional ICE config forwarded to the underlying RTCPeerConnection. When
  // absent, trystero uses its STUN-only defaults. Callers that want TURN (so a
  // connection survives strict NAT / firewalls) pass these — see
  // `buildIceOptions` in ./ice.
  turnConfig?: TurnServerConfig[]
  rtcConfig?: RTCConfiguration
  // Optional override for the Nostr signaling relays used for room rendezvous.
  // When absent, joinTopic pins DEFAULT_RELAY_URLS (see ./relays) so peers don't
  // depend on whichever relays trystero's appId-seeded shuffle happens to pick.
  // Passing `urls` makes trystero use that entire list (`redundancy` ignored).
  // Only consumed by the Nostr strategy — it is NOT forwarded to MQTT (those are
  // Nostr wss relays, not MQTT brokers).
  relayConfig?: { urls?: string[]; redundancy?: number }
  // Discovery transports to race. Defaults to ['nostr'] (the prior behavior).
  // Passing more than one opens one room per strategy on the SAME topic +
  // password and merges them, so rendezvous succeeds if ANY transport connects.
  // This is how pairing survives a dark/blocked Nostr relay set OR a clock-skewed
  // peer: trystero's Nostr strategy filters incoming announces on `since: now()`
  // over ephemeral (never-replayed) events, so a peer whose system clock is
  // behind is silently invisible forever — the MQTT strategy has no such
  // time filter and rides entirely separate infrastructure, so the two fail
  // independently. Every strategy shares the one @trystero-p2p/core instance, so
  // a peer keeps a single stable `selfId`/peerId across transports and the merge
  // dedups joins by peerId. See mergeRooms.
  strategies?: Strategy[]
  // A room with cameras in it. Both sides then agree who sends an offer first
  // (lib/webrtc/mediaTurns).
  carriesMedia?: boolean
  // F1 — fires on a trystero room-level join error (offer/answer decrypt
  // failure under the room password, or a peer handshake error). Forwarded to
  // trystero's `onJoinError` callback. Callers that omit it stay on the prior
  // behavior (errors are swallowed). Distinct from relay-down, which the
  // diagnostics panel reads from getRelaySocketMap.
  onJoinError?: JoinErrorHandler
}

// trystero 0.25 replaced the `[send, receive, progress]` tuple with an action
// OBJECT: `send(data, {target, metadata, onProgress})` and a nullable
// `onMessage` PROPERTY that hands the handler a `{peerId, metadata}` context
// instead of positional args. These two types keep the wrapper's app-facing
// action shape exactly as it was on 0.24 — positional send arguments, a
// `receive(fn)` registrar, and an `(data, peerId, metadata)` handler — so the
// migration stayed inside this file rather than rewriting every consumer in
// features/session and features/friends. trystero no longer exports
// ActionSender/ActionReceiver, hence the local definitions.
export type TopicActionSender<T extends DataPayload> = (
  data: T,
  targetPeers?: TargetPeers,
  metadata?: JsonValue,
  onProgress?: ProgressHandler
) => Promise<void>

export type TopicActionReceiver<T extends DataPayload> = (
  onData: (data: T, peerId: string, metadata?: JsonValue) => void
) => void

export type TopicAction<T extends DataPayload> = {
  send: TopicActionSender<T>
  receive: TopicActionReceiver<T>
}

export type PeerStreamHandler = (
  stream: MediaStream,
  peerId: string,
  metadata?: JsonValue
) => void

export type Unsubscribe = () => void

// Trystero's underlying onPeerJoin / onPeerLeave / onPeerStream are last-wins:
// only the most recently registered callback fires (per Trystero README + our
// Context7 lookup). Multiple unrelated subscribers in this app (cap-evict,
// hello-targeted-resend, stream binding, etc.) used to silently overwrite
// each other. The wrapper fans out from a single underlying registration to
// any number of subscribers and returns an unsubscribe so a re-mounting
// effect can drop its registration on cleanup.
export type TopicRoom = {
  selfId: string
  makeAction: <T extends DataPayload>(namespace: string) => TopicAction<T>
  onPeerJoin: (fn: (peerId: string) => void) => Unsubscribe
  onPeerLeave: (fn: (peerId: string) => void) => Unsubscribe
  onPeerStream: (fn: PeerStreamHandler) => Unsubscribe
  // Settles, and never rejects, once every targeted connection has the tracks.
  // A caller that tunes its senders must do it in the same microtask run,
  // before the browser queues `negotiationneeded`.
  addStream: (
    stream: MediaStream,
    targetPeers?: TargetPeers,
    metadata?: JsonValue
  ) => void | Promise<void>
  removeStream: (stream: MediaStream, targetPeers?: TargetPeers) => void
  // Runs `add` when it is our turn to add a track to this peer's connection.
  // For a caller that adds one itself, to a stream it has already published.
  withTurn: (peerId: string, kind: string, add: () => void) => Promise<void>
  getPeers: () => Record<string, RTCPeerConnection>
  leave: () => Promise<void>
}

export type JoinTopicFn = (
  config: TopicConfig,
  callbacks?: JoinRoomCallbacks
) => TopicRoom

export const joinTopic: JoinTopicFn = (
  {
    topic,
    password,
    turnConfig,
    rtcConfig,
    relayConfig,
    onJoinError,
    strategies = ['nostr'],
    carriesMedia = false,
  },
  callbacks
) => {
  // Merge the config-level onJoinError (the ergonomic call-site path) with any
  // explicit `callbacks` object (used by tests / advanced callers). The config
  // form wins when both are present; either alone works.
  const mergedCallbacks: JoinRoomCallbacks | undefined =
    onJoinError || callbacks
      ? { ...callbacks, ...(onJoinError ? { onJoinError } : {}) }
      : undefined

  const rooms = strategies.map((strategy): TopicRoom => {
    if (strategy === 'mqtt') {
      // The Nostr `relayConfig` is deliberately NOT forwarded (wss Nostr relays
      // are not MQTT brokers). MQTT gets its own curated broker pin so package
      // default changes or a dead first-party test broker cannot silently alter
      // shipped rendezvous. turnConfig/rtcConfig still apply: the WebRTC leg is
      // the same regardless of which strategy carried the signaling.
      const mqttRoom: Room = joinRoomMqtt(
        {
          appId: APP_ID,
          password,
          turnConfig,
          rtcConfig,
          ...resilientRtcConfig,
          relayConfig: { urls: DEFAULT_MQTT_BROKER_URLS },
        },
        topic,
        mergedCallbacks
      )
      return wrapRoom(mqttRoom, false)
    }
    const nostrRoom: Room = joinRoom(
      {
        appId: APP_ID,
        password,
        turnConfig,
        rtcConfig,
        ...resilientRtcConfig,
        // Default-merge so the curated relay pin always applies when a caller
        // omits `urls`. A caller passing only `{ redundancy }` (no urls) would
        // otherwise short-circuit the pin and fall back to trystero's
        // appId-seeded shuffle of its bundled pool — see ARCHITECTURE.md
        // "Relay selection". An explicit `urls`/`redundancy` still wins.
        relayConfig: { urls: DEFAULT_RELAY_URLS, ...relayConfig },
      },
      topic,
      mergedCallbacks
    )
    return wrapRoom(nostrRoom, carriesMedia)
  })

  return rooms.length === 1 ? rooms[0] : mergeRooms(rooms)
}

// Fan a single TopicRoom API out over several underlying transport rooms (one
// per strategy) joined on the same topic/password. Discovery succeeds the moment
// ANY transport sees the peer. Because every strategy shares the one
// @trystero-p2p/core, a peer has the SAME peerId on each transport, so joins and
// leaves can be refcounted per peer across transports (see below) and
// makeAction sends on every transport / receives from every transport. Used by
// every DATA-ONLY room that races transports (#47 C1: pairing, presence, inbox,
// invite send). The media-carrying session room never reaches this path — two
// transport rooms would open duplicate RTCPeerConnections and double video.
function mergeRooms(rooms: TopicRoom[]): TopicRoom {
  // #47 C1 — refcounted per-peer transport tracking, registered ONCE at
  // construction and fanned out to subscribers (mirrors wrapRoom). The old
  // shared-dedup-set approach fired the consumer's onPeerLeave when ONE
  // transport dropped even though the peer was still connected on the other
  // — tolerable for a short-lived pairing room, wrong for the long-lived
  // presence/inbox rooms that now race transports: join fires when the FIRST
  // transport sees the peer, leave only when the LAST transport loses them.
  //
  // Duplicate delivery note: makeAction sends on every transport and
  // receives from every transport, so a peer connected over BOTH may deliver
  // one logical message twice. Every dual-strategy consumer is idempotent by
  // construction: presence stamps last-seen (re-stamp is harmless), the
  // inbox has the PR-18 (from, nonce) replay guard, the invite ACK latches a
  // boolean, and pairing's handshake tolerates replays.
  const peerTransports = new Map<string, Set<number>>()
  const joinSubs = new Set<(peerId: string) => void>()
  const leaveSubs = new Set<(peerId: string) => void>()

  rooms.forEach((room, index) => {
    room.onPeerJoin((peerId) => {
      let transports = peerTransports.get(peerId)
      const isFirst = !transports || transports.size === 0
      if (!transports) {
        transports = new Set()
        peerTransports.set(peerId, transports)
      }
      transports.add(index)
      if (isFirst) {
        guardedFanout(joinSubs, peerId)
      }
    })
    room.onPeerLeave((peerId) => {
      const transports = peerTransports.get(peerId)
      if (!transports || !transports.has(index)) return
      transports.delete(index)
      if (transports.size === 0) {
        peerTransports.delete(peerId)
        guardedFanout(leaveSubs, peerId)
      }
    })
  })

  return {
    selfId: rooms[0].selfId,
    makeAction<T extends DataPayload>(namespace: string): TopicAction<T> {
      const actions = rooms.map((r) => r.makeAction<T>(namespace))
      const send: TopicActionSender<T> = (
        data,
        targetPeers,
        metadata,
        onProgress
      ) =>
        Promise.all(
          actions.map((a) => a.send(data, targetPeers, metadata, onProgress))
        ).then(() => {})
      const receive: TopicActionReceiver<T> = (onData) => {
        for (const a of actions) a.receive(onData)
      }
      return { send, receive }
    },
    onPeerJoin: (fn) => {
      joinSubs.add(fn)
      return () => {
        joinSubs.delete(fn)
      }
    },
    onPeerLeave: (fn) => {
      leaveSubs.add(fn)
      return () => {
        leaveSubs.delete(fn)
      }
    },
    onPeerStream: (fn) => {
      const unsubs = rooms.map((r) => r.onPeerStream(fn))
      return () => {
        for (const u of unsubs) u()
      }
    },
    addStream: (stream, targetPeers, metadata) =>
      Promise.all(
        rooms.map((r) => r.addStream(stream, targetPeers, metadata))
      ).then(() => {}),
    removeStream: (stream, targetPeers) => {
      for (const r of rooms) r.removeStream(stream, targetPeers)
    },
    withTurn: async (_peerId, _kind, add) => add(),
    getPeers: () => Object.assign({}, ...rooms.map((r) => r.getPeers())),
    leave: () => Promise.all(rooms.map((r) => r.leave())).then(() => {}),
  }
}

// F1 contract (see JoinErrorHandler above): a thrown subscriber must never
// crash the room or starve subscribers registered after it. These fan-outs
// are invoked from trystero's own internals, so an unguarded throw would
// propagate there AND skip every later subscriber for that event (the
// session room's cap-evict, hello re-send, and stream-binding subscribers
// all share them). Log-and-continue per subscriber.
function guardedFanout<Args extends unknown[]>(
  subs: Iterable<(...args: Args) => void>,
  ...args: Args
): void {
  let index = 0
  for (const fn of subs) {
    try {
      fn(...args)
    } catch (err) {
      log.error('subscriber.threw', { subscriberIndex: index, err })
    }
    index += 1
  }
}

function wrapRoom(room: Room, carriesMedia: boolean): TopicRoom {
  const joinSubs = new Set<(peerId: string) => void>()
  const leaveSubs = new Set<(peerId: string) => void>()
  const streamSubs = new Set<PeerStreamHandler>()

  // New media waits for its turn, so that two offers never cross.
  const turnAction = carriesMedia
    ? room.makeAction<TurnMessage>(MEDIA_TURN_ACTION)
    : null
  const turns = turnAction
    ? createMediaTurns({
        connectionOf: (peerId) => room.getPeers()[peerId],
        send: (message, peerId) => {
          turnAction.send(message, { target: peerId }).catch(() => {
            log.debug('media.turn_failed')
          })
        },
      })
    : null
  if (turnAction) {
    turnAction.onMessage = (message, { peerId }) =>
      turns?.receive(message, peerId)
  }
  const pendingAdds = new Set<{ stream: MediaStream; peerId: string }>()
  const forgetPeer = (peerId: string) => {
    for (const add of pendingAdds) {
      if (add.peerId === peerId) pendingAdds.delete(add)
    }
    turns?.forget(peerId)
  }
  const attach = (
    stream: MediaStream,
    target: TargetPeers | undefined,
    metadata: JsonValue | undefined
  ) => {
    const peerIds = peerList(target) ?? Object.keys(room.getPeers())
    const attached = peerIds.map((peerId) => turns?.attaching(peerId))
    return Promise.all(
      room.addStream(stream, { target, metadata }).map((pending) =>
        pending.catch(() => {
          // Native error text can contain SDP, addresses or device details.
          log.warn('media.publish_failed')
        })
      )
    ).then(() => {
      for (const done of attached) done?.()
    })
  }

  // 0.25 turned these from registration functions into nullable properties.
  // Assigning is still last-wins underneath — which is exactly why this fan-out
  // layer exists; the single assignment here is the only one in the app.
  room.onPeerJoin = (peerId) => {
    forgetPeer(peerId)
    turns?.meet(peerId)
    guardedFanout(joinSubs, peerId)
  }
  room.onPeerLeave = (peerId) => {
    forgetPeer(peerId)
    guardedFanout(leaveSubs, peerId)
  }
  room.onPeerStream = (stream, peerId, metadata) => {
    guardedFanout(streamSubs, stream, peerId, metadata)
  }

  return {
    selfId,
    makeAction<T extends DataPayload>(namespace: string): TopicAction<T> {
      const action = room.makeAction<T>(namespace)
      return {
        send: (data, targetPeers, metadata, onProgress) =>
          action.send(data, {
            target: targetPeers,
            metadata,
            // 0.25 hands progress a {peerId, metadata} context; the app-facing
            // ProgressHandler stays positional.
            onProgress:
              onProgress &&
              ((percent, context) =>
                onProgress(percent, context.peerId, context.metadata)),
          }),
        receive: (onData) => {
          action.onMessage = (data, context) =>
            onData(data, context.peerId, context.metadata)
        },
      }
    },
    onPeerJoin: (fn) => {
      joinSubs.add(fn)
      return () => {
        joinSubs.delete(fn)
      }
    },
    onPeerLeave: (fn) => {
      leaveSubs.add(fn)
      return () => {
        leaveSubs.delete(fn)
      }
    },
    onPeerStream: (fn) => {
      streamSubs.add(fn)
      return () => {
        streamSubs.delete(fn)
      }
    },
    // 0.25 moved the media APIs to options objects. addStream returns a
    // per-peer Promise[] in both versions. Observe failures without awaiting:
    // publishLocalStream must register its join listener in the same turn.
    addStream: (stream, targetPeers, metadata) => {
      const targets = peerList(targetPeers) ?? Object.keys(room.getPeers())
      const waits = targets.flatMap((peerId) => {
        const turn = turns?.take(
          peerId,
          stream.getTracks().map((track) => track.kind)
        )
        return turn ? [{ peerId, turn }] : []
      })
      if (waits.length === 0) return attach(stream, targetPeers, metadata)

      const waiting = new Set(waits.map(({ peerId }) => peerId))
      const ready = targets.filter((peerId) => !waiting.has(peerId))
      return Promise.all([
        ready.length > 0 ? attach(stream, ready, metadata) : undefined,
        ...waits.map(async ({ peerId, turn }) => {
          const add = { stream, peerId }
          pendingAdds.add(add)
          await turn
          // Gone if the stream was removed, or the peer or we left, meanwhile.
          if (pendingAdds.delete(add)) await attach(stream, peerId, metadata)
        }),
      ]).then(() => {})
    },
    removeStream: (stream, targetPeers) => {
      const targets = peerList(targetPeers)
      for (const add of pendingAdds) {
        if (add.stream === stream && (targets?.includes(add.peerId) ?? true)) {
          pendingAdds.delete(add)
        }
      }
      room.removeStream(stream, { target: targetPeers })
    },
    withTurn: async (peerId, kind, add) => {
      const turn = turns?.take(peerId, [kind])
      if (turn) await turn
      const attached = turns?.attaching(peerId)
      try {
        add()
      } finally {
        attached?.()
      }
    },
    getPeers: () => room.getPeers(),
    leave: () => {
      pendingAdds.clear()
      turns?.close()
      return room.leave()
    },
  }
}

function peerList(targets: TargetPeers | undefined): string[] | null {
  if (targets == null) return null
  return typeof targets === 'string' ? [targets] : [...targets]
}
