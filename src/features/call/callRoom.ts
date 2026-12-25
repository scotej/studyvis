// A call: the room, peers and wire protocol of a study session without the
// topic, timer, AI, notes, report or saved row (ARCHITECTURE.md §7).
//
// It speaks the session protocol on purpose. A friend on an older build opens
// the same invite as an ordinary session and still sees and hears everyone.
//
// Everything here runs outside React. The room is fully wired in the same turn
// it is created, so nothing a friend sends can arrive before its handler.

import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { toast } from 'sonner'

import { readCameraPayload } from '@/features/session/companionMedia'
import { startHelloProtocol, type Hello } from '@/features/session/hello'
import {
  CAMERA_STATE_ACTION,
  createGuestRoom,
  createHostRoom,
  PTT_STATE_ACTION,
  wireSessionRoom,
} from '@/features/session/lifecycle'
import { subscribeMicrophone } from '@/features/session/microphone'
import {
  EntireScreenShareRequiredError,
  requestScreenShareStream,
  startScreenShareController,
} from '@/features/session/screenShare'
import {
  recordPttBroadcast,
  recordPttBroadcastFailure,
} from '@/features/system/pttBroadcastMirror'
import { signWithKeyring } from '@/lib/db/identity'
import { assertSessionIdentityStable } from '@/lib/identityCommitGuard'
import { logger, setLogContext } from '@/lib/log'
import { stopMediaStream } from '@/lib/media'
import { mediaErrorKind } from '@/lib/mediaError'
import { isKeybindCaptureActive } from '@/lib/shortcutCapture'
import type { TopicRoom } from '@/lib/trystero'
import { assertSessionAdmissionAllowed } from '@/lib/updateInstallGuard'
import { isMacLikePlatform } from '@/lib/utils'
import { useIdentityStore } from '@/stores/identityStore'
import { isMicActive, usePttStore } from '@/stores/pttStore'
import { assertSessionSaved, useSessionStore } from '@/stores/sessionStore'
import { strings } from '@/strings'

import type { CallMedia } from './callMedia'
import { isWebKitGtk, SCREEN_MAX_SIZE } from './callPolicy'
import { createCallPublisher } from './callPublisher'
import {
  dropCallPeer,
  patchCallPeer,
  resetCallStore,
  useCallStore,
} from './callStore'
import { watchSpeaking } from './speaking'
import { watchHidden } from './watchHidden'

const log = logger.child('call.room')

// Session messages a call has no use for. They still need a handler: an action
// nobody registered is queued, and after 64 messages the connection is dropped.
// A friend in the full session view sends a timer update every 5 seconds.
export const IGNORED_SESSION_ACTIONS = [
  'audit',
  'pomodoro',
  'ai-alert',
  'session-note',
  'session-image',
  'session-direct-message',
] as const

// `camera-state` with one more field. Builds that don't know it ignore it and
// keep sending, which is what they do today.
type CallCameraPayload = { off: boolean; hidden: boolean }

export type StartCallArgs = {
  media: CallMedia
  micOn: boolean
}

export type JoinCallArgs = StartCallArgs & {
  topic: string
  password: string
  expectedAuthorityEdPubkeyHex: string
  onPeerAuthenticated: (edPubkeyHex: string) => void
}

type RoomInit = ReturnType<typeof createHostRoom>

let lastLeave: Promise<void> = Promise.resolve()

// Joining a room again while it is still closing would hand back the closing
// one, so a second invite to the same call waits for this first.
export function callClosed(): Promise<void> {
  return lastLeave
}

export function startCall(args: StartCallArgs): void {
  enter(args, createHostRoom, null)
}

export function joinCall(args: JoinCallArgs): void {
  enter(args, () => createGuestRoom(args.topic, args.password), {
    edPubkeyHex: args.expectedAuthorityEdPubkeyHex,
    onPeerAuthenticated: args.onPeerAuthenticated,
  })
}

function enter(
  { media, micOn }: StartCallArgs,
  openRoom: () => RoomInit,
  guest: {
    edPubkeyHex: string
    onPeerAuthenticated: (edPubkeyHex: string) => void
  } | null
): void {
  assertSessionAdmissionAllowed()
  assertSessionIdentityStable()
  assertSessionSaved(useSessionStore.getState())
  const identity = useIdentityStore.getState().identity
  if (!identity) throw new Error(strings.call.joinErrorFallback)

  usePttStore.getState().reset()
  const { room, topic, password } = openRoom()
  setLogContext({ sess: topic })
  const isHost = guest === null
  const startedAt = Date.now()
  const cleanups: (() => void)[] = []
  let lifecycle: ReturnType<typeof wireSessionRoom> | null = null
  let left: Promise<void> | null = null

  const leave = (): Promise<void> => {
    if (left) return left
    log.info('call.left', { role: isHost ? 'host' : 'guest' })
    // The screen changes and the devices go off now. Saying goodbye to friends
    // takes up to a second and finishes behind it.
    lifecycle?.dispose()
    for (const cleanup of cleanups.reverse()) {
      try {
        cleanup()
      } catch (err) {
        log.warn('call.cleanup_failed', { err })
      }
    }
    media.close()
    resetCallStore()
    left = room
      .leave()
      .catch((err: unknown) => log.warn('call.leave_failed', { err }))
      .then(() => setLogContext({ sess: undefined }))
    lastLeave = left
    if (useSessionStore.getState().room === room) {
      useSessionStore.getState().reset()
    }
    return left
  }

  try {
    useSessionStore.getState().begin({
      kind: 'call',
      sessionTopic: topic,
      sessionPassword: password,
      isHost,
      expectedAuthorityEdPubkeyHex: guest?.edPubkeyHex ?? null,
      startedAt,
      startedAtMono: performance.now(),
      room,
      leave,
    })
    log.info('call.started', { role: isHost ? 'host' : 'guest' })
    lifecycle = wireSessionRoom(room, {
      isHost,
      expectedAuthorityEdPubkeyHex: guest?.edPubkeyHex ?? null,
      leave,
    })
    const { authenticateAuthority } = lifecycle
    for (const action of IGNORED_SESSION_ACTIONS) {
      room.makeAction(action).receive(() => {})
    }
    cleanups.push(
      wireNames({
        room,
        joinedAt: startedAt,
        identity,
        onHello: (edPubkeyHex, peerId) => {
          if (edPubkeyHex === guest?.edPubkeyHex.toLowerCase()) {
            authenticateAuthority(peerId, edPubkeyHex)
          }
        },
        onPeerAuthenticated: guest?.onPeerAuthenticated,
      })
    )
    cleanups.push(wireMedia(room, media, micOn, leave))
    cleanups.push(armNativeShortcuts())
  } catch (err) {
    void leave()
    throw err
  }
}

// Names. A friend's signed hello can arrive before the host's roster admits
// them, so it is held until they are in the room.
function wireNames({
  room,
  joinedAt,
  identity,
  onHello,
  onPeerAuthenticated,
}: {
  room: TopicRoom
  joinedAt: number
  identity: { ed_pubkey_hex: string; display_name: string }
  onHello: (edPubkeyHex: string, peerId: string) => void
  onPeerAuthenticated: ((edPubkeyHex: string) => void) | undefined
}): () => void {
  const waiting = new Map<string, Hello>()
  let stopped = false
  const admit = () => {
    if (stopped || useSessionStore.getState().room !== room) return
    for (const [peerId, hello] of waiting) {
      if (!useSessionStore.getState().peers[peerId]) continue
      waiting.delete(peerId)
      useSessionStore.getState().setPeerHello(peerId, hello)
      onPeerAuthenticated?.(hello.ed_pubkey_hex)
    }
  }
  const unsubscribe = useSessionStore.subscribe(admit)
  const hello = startHelloProtocol({
    room,
    myEdPubkeyHex: identity.ed_pubkey_hex,
    myDisplayName: identity.display_name,
    selfJoinedAt: joinedAt,
    sign: signWithKeyring,
    onPeerHello: (peerId, incoming) => {
      waiting.set(peerId, incoming)
      onHello(incoming.ed_pubkey_hex, peerId)
      admit()
    },
    onPeerLeave: (peerId) => {
      waiting.delete(peerId)
    },
  })
  hello.ourHelloSent.catch((err: unknown) =>
    log.warn('call.hello_failed', { err })
  )
  return () => {
    stopped = true
    unsubscribe()
    hello.teardown()
  }
}

function wireMedia(
  room: TopicRoom,
  media: CallMedia,
  micOn: boolean,
  leave: () => Promise<void>
): () => void {
  const screen = new MediaStream()
  const publisher = createCallPublisher({
    room,
    faces: media.faces,
    screen,
    canOrderCodecs: !isWebKitGtk(navigator.userAgent),
  })
  let stopped = false
  let hidden = false

  // --- What you tell friends -------------------------------------------------

  const camera = room.makeAction<CallCameraPayload>(CAMERA_STATE_ACTION)
  const mic = room.makeAction<{ active: boolean }>(PTT_STATE_ACTION)
  const micLive = () => isMicActive(usePttStore.getState())

  const sendCamera = (target?: string) => {
    const off = media.faces.getVideoTracks().length === 0
    camera
      .send({ off, hidden }, target)
      .catch((err: unknown) => log.debug('camera.send_failed', { err }))
  }
  const sendMic = (target?: string) => {
    const active = micLive() && media.faces.getAudioTracks().length > 0
    recordPttBroadcast({ active, kind: target ? 'resend' : 'state-change' })
    mic.send({ active }, target).catch((err: unknown) => {
      recordPttBroadcastFailure()
      log.debug('mic.send_failed', { err })
    })
  }

  // A handler can't be taken off a room, so late messages stop here.
  camera.receive((data, peerId) => {
    if (stopped) return
    patchCallPeer(peerId, { cameraOff: readCameraPayload(data).off })
    publisher.setWatching(peerId, data?.hidden !== true)
  })
  mic.receive((data, peerId) => {
    if (stopped) return
    const active = Boolean(data?.active)
    patchCallPeer(
      peerId,
      active ? { micOn: true } : { micOn: false, speaking: false }
    )
    useSessionStore.getState().setPeerPtt(peerId, active)
  })

  // --- Screens ---------------------------------------------------------------

  const share = startScreenShareController({
    // The controller decides who gets the screen and when. The publisher does
    // the sending, so that a second share reuses the first one's sender.
    room: {
      ...room,
      addStream: (_stream, peerId, metadata) => {
        if (typeof peerId === 'string') {
          return publisher.publishScreen(peerId, metadata)
        }
      },
      removeStream: () => publisher.unpublishScreen(),
    },
    onPeerSharingChange: (peerId, sharing) => {
      if (!sharing && useCallStore.getState().peers[peerId]) {
        patchCallPeer(peerId, { screen: null })
      }
    },
  })
  let presentTurn = 0

  const stopPresenting = () => {
    presentTurn += 1
    const tracks = screen.getTracks()
    if (tracks.length === 0) return
    share.unpublish()
    for (const track of tracks) {
      screen.removeTrack(track)
      track.stop()
    }
    useCallStore.setState({ presenting: false })
  }

  const present = () => {
    const turn = ++presentTurn
    requestScreenShareStream(undefined, SCREEN_MAX_SIZE)
      .then((stream) => {
        const track = stream.getVideoTracks()[0]
        if (stopped || turn !== presentTurn || !track) {
          stopMediaStream(stream)
          return
        }
        // Read when the track is handed to a sender, so it goes first.
        if ('contentHint' in track) track.contentHint = 'text'
        track.addEventListener('ended', () => {
          if (screen.getTracks().includes(track)) stopPresenting()
        })
        screen.addTrack(track)
        useCallStore.setState({ presenting: true })
        share.publish(screen)
      })
      .catch((err: unknown) => {
        if (!stopped && turn === presentTurn) explainPresentFailure(err)
      })
  }

  // --- Friends ---------------------------------------------------------------

  const offs = [
    room.onPeerStream((stream, peerId, metadata) => {
      const kind = share.classify(peerId, stream, metadata)
      if (kind === 'ignore') return
      patchCallPeer(peerId, kind === 'screen' ? { screen: stream } : { stream })
    }),
    room.onPeerJoin((peerId) => {
      sendCamera(peerId)
      sendMic(peerId)
      void publisher.connect(peerId)
    }),
    room.onPeerLeave((peerId) => {
      publisher.disconnect(peerId)
      dropCallPeer(peerId)
    }),
    // Beside a shared screen every face is a thumbnail, so nobody needs to
    // send more than that.
    useCallStore.subscribe((state, previous) => {
      if (
        state.presenting === previous.presenting &&
        state.presenters === previous.presenters
      ) {
        return
      }
      const size =
        state.presenting || state.presenters.length > 0 ? 'thumbnail' : 'tile'
      media.setCameraSize(size)
      publisher.setCameraSize(size)
    }),
    watchSpeaking({
      voices: () => micsOn(room),
      onChange: (peerId, speaking) => {
        if (useCallStore.getState().peers[peerId]) {
          patchCallPeer(peerId, { speaking })
        }
      },
    }),
    // A hidden window still decodes every picture it is sent, and each friend
    // still encodes one for it. Only the senders can stop that.
    watchHidden((next) => {
      hidden = next
      sendCamera()
    }),
  ]

  // --- You -------------------------------------------------------------------

  media.attach({
    micLive,
    tracksChanged: async () => {
      if (stopped) return
      const off = media.faces.getVideoTracks().length === 0
      // Off is announced first and on last, so friends never see the picture
      // the camera stopped on. Each hears it separately, so that one who is
      // slow to connect holds up nobody else.
      if (off) sendCamera()
      await publisher.sync((peerId) => {
        if (!off && !stopped) sendCamera(peerId)
      })
      if (!stopped) sendMic()
    },
  })
  const setHotMic = (on: boolean) => {
    if (usePttStore.getState().hotMic !== on) {
      usePttStore.getState().toggleHotMic()
    }
  }
  const micFailed = () => media.state.getState().mic === 'failed'
  setHotMic(micOn && !micFailed())
  offs.push(
    subscribeMicrophone(
      () => media.faces,
      () => sendMic()
    ),
    // Nothing may say the microphone is on when there isn't one.
    media.state.subscribe((state, previous) => {
      if (state.mic === 'failed' && previous.mic !== 'failed') setHotMic(false)
    })
  )

  const toggleMic = () => {
    if (!micFailed()) {
      usePttStore.getState().toggleHotMic()
      return
    }
    // It was blocked, missing or unplugged. Ask for it again.
    void media.openMic().then((opened) => {
      if (opened && !stopped) setHotMic(true)
    })
  }
  offs.push(listenMicShortcut(toggleMic))

  useCallStore.setState({
    controls: {
      media,
      toggleMic,
      toggleCamera: () =>
        void media.setCamera(!media.state.getState().cameraOn),
      togglePresenting: () => {
        if (screen.getTracks().length > 0) stopPresenting()
        else present()
      },
      leave,
    },
  })

  return () => {
    stopped = true
    for (const off of offs) off()
    stopPresenting()
    share.teardown()
    publisher.release()
    usePttStore.getState().reset()
  }
}

function* micsOn(
  room: TopicRoom
): Generator<readonly [string, RTCRtpReceiver]> {
  const connections = room.getPeers()
  for (const [peerId, peer] of Object.entries(useCallStore.getState().peers)) {
    const track = peer.micOn ? peer.stream?.getAudioTracks()[0] : undefined
    if (!track) continue
    const receiver = connections[peerId]
      ?.getReceivers()
      .find((candidate) => candidate.track === track)
    if (receiver) yield [peerId, receiver]
  }
}

// The push-to-talk and mic shortcuts work outside the window, and quitting asks
// first, for as long as this flag is set.
function armNativeShortcuts(): () => void {
  const set = (active: boolean) =>
    invoke('session_set_active', { active }).catch((err: unknown) =>
      log.warn('call.arm_failed', { active, err })
    )
  void set(true)
  return () => void set(false)
}

function listenMicShortcut(onToggle: () => void): () => void {
  let stopped = false
  let unlisten: (() => void) | undefined
  listen('mic-toggle', () => {
    if (!stopped && !isKeybindCaptureActive()) onToggle()
  })
    .then((off) => {
      if (stopped) off()
      else unlisten = off
    })
    .catch((err: unknown) => log.warn('mic.toggle_listen_failed', { err }))
  return () => {
    stopped = true
    unlisten?.()
  }
}

function explainPresentFailure(err: unknown): void {
  const copy = strings.session.screenShare
  if (err instanceof EntireScreenShareRequiredError) {
    toast.error(
      err.displaySurface === undefined
        ? copy.entireScreenUnverifiedToast
        : copy.entireScreenRequiredToast
    )
    return
  }
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String(err.name)
      : ''
  if (mediaErrorKind(name) !== 'denied') {
    toast.error(copy.failedToast)
    return
  }
  // Closing the picker and a system block look the same from here.
  toast(
    copy.blockedToast,
    isMacLikePlatform()
      ? {
          action: {
            label: copy.openSettingsCta,
            onClick: () =>
              void invoke('system_open_screen_capture_settings').catch(
                () => {}
              ),
          },
        }
      : undefined
  )
}
