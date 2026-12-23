import { getModelUnavailableReason } from '@/features/ai/models'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emitTo, listen } from '@tauri-apps/api/event'
import {
  ScreenShareIcon,
  ScreenShareOffIcon,
  Settings2Icon,
  MicIcon,
  MicOffIcon,
  UserPlusIcon,
  VideoIcon,
  VideoOffIcon,
  LaptopIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { useShallow } from 'zustand/react/shallow'

import { AiStatusChip, type AiStatus } from '@/components/AiStatusChip'
import { AudioDevicePicker } from '@/components/AudioDevicePicker'
import { AudioOutputPicker } from '@/components/AudioOutputPicker'
import { AuditLogPanel, type AuditLogEntry } from '@/components/AuditLogPanel'
import { BreakCountdownBadge } from '@/components/BreakCountdownBadge'
import type { FocusState } from '@/components/FocusIndicator'
import { isKeybindCaptureActive } from '@/lib/shortcutCapture'
import { MediaErrorBanner } from '@/components/MediaErrorBanner'
import { MicToggleButton } from '@/components/MicToggleButton'
import { ScreenCapturePermissionOverlay } from '@/components/ScreenCapturePermissionOverlay'
import { ScreenShareViewer } from '@/components/ScreenShareViewer'
import { SelfWarningBadge } from '@/components/SelfWarningBadge'
import { SessionTimer } from '@/components/SessionTimer'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { VideoGrid } from '@/components/VideoGrid'
import { VideoTile } from '@/components/VideoTile'
import { WaitingTile } from '@/components/WaitingTile'
import { useAlertsUiStore } from '@/features/ai/alertsUiStore'
import {
  AI_DIALOG_BREAK_REQUEST,
  AI_DIALOG_BREAK_RESPONSE,
  AI_DIALOG_CONTEXT,
  AI_DIALOG_CONTEXT_REQUEST,
  AI_DIALOG_TOPIC_CHANGE,
  AI_DIALOG_WINDOW_LABEL,
  discardPendingScreenStream,
  getAiPlatformSupported,
  useAiPlatformSupported,
  ERR_ENGINE_NOT_INSTALLED,
  isUncertainVerdict,
  preacquireScreenStream,
  startSampleLoop,
  resetFocusForSessionStart,
  useBreakStore,
  useFocusStore,
  useModelStore,
  type AiDialogBreakRequestPayload,
  type AiDialogContextPayload,
  type AiDialogTopicChangePayload,
  type BreakResponsePayload,
  type SampleBlockReason,
  type SampleLoopHandle,
} from '@/features/ai'
import { tokens } from '@/design/tokens'
import { isOnline, type PresenceMap } from '@/features/friends/presence'
import { useIdentity } from '@/features/identity'
import type { SettingsCategoryId } from '@/features/settings'
import type { Friend } from '@/lib/db/friends'
import { signWithKeyring } from '@/lib/db/identity'
import { mediaErrorKind } from '@/lib/mediaError'
import {
  comboToInlineDisplay,
  DEFAULT_PTT_FRIENDS_COMBO,
  DEFAULT_MIC_TOGGLE_COMBO,
  parseAccelerator,
} from '@/lib/keybindings'
import { isMacLikePlatform } from '@/lib/utils'
import { detectChromePlatform } from '@/lib/windowChrome'
import {
  buildAuditEvent,
  useAuditStore,
  verifyIncomingAuditEvent,
} from '@/stores/auditStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { useIdentityStore } from '@/stores/identityStore'
import { usePomodoroStore } from '@/stores/pomodoroStore'
import {
  DEFAULT_DECLARED_STUDY_TOPIC,
  useSessionStore,
} from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import {
  isMicActive,
  usePttStore,
  withPttButtonMutation,
} from '@/stores/pttStore'
import { subscribeMicrophone } from './microphone'
import { strings } from '@/strings'
import { MirrorHostPanel } from '@/features/mirror/MirrorHostPanel'
import { useSessionMirror } from '@/features/mirror/useSessionMirror'
import { startMirrorAiRuntime } from '@/features/mirror/aiRuntime'
import { notifyCurrentMirror } from '@/features/mirror/reportHandoff'
import { detectPhaseTransition } from './pomodoroNotify'
import {
  base64ToBytes,
  activeMirrorChat,
  blobToBase64,
  type MirrorChatControls,
  type MirrorChatSnapshot,
  type MirrorControl,
  type MirrorImage,
  type MirrorSessionSnapshot,
} from '@/features/mirror/sessionBridge'
import { AiAgentError, handleUserText } from '@/features/ai/aiAgent'
import { getAiEnableReadiness } from '@/features/ai/benchmarkGate'

import { startAiAlertDispatcher, type AiAlertDispatcher } from './aiAlerts'
import { deriveAiChipStatus, deriveMirrorAiChipStatus } from './aiChip'

import {
  cancelActiveBreakTimer,
  requestBreak,
  snapshotBreakState,
} from './break'

import { ESC_LEAVE_WINDOW_MS, shouldLeaveOnEsc } from './escLeave'

import {
  AUDIT_ACTION,
  type AuditEvent,
  type AuditEventDetail,
  type AuditEventKind,
} from './audit'
import { swapAudioInput } from './audioDevices'
import { startHelloProtocol, type Hello } from './hello'
import {
  CAMERA_STATE_ACTION,
  connectionFocusState,
  MAX_REMOTE_PEERS,
  PTT_STATE_ACTION,
  publishLocalStream,
} from './lifecycle'
import {
  cameraPayload,
  readCameraPayload,
  relayTracksEverPublished,
  swapRelayTracks,
  watchLiveVideo,
  type CameraPayload,
} from './companionMedia'
import { SessionImageViewer } from './SessionImageViewer'
import { SessionInviteDialog } from './SessionInviteDialog'
import {
  appendVerifiedIncomingImage,
  buildImagePayload,
  IMAGE_ACTION,
  inspectImageBytes,
  isImageMimeType,
  readImageDimensions,
  SessionImageError,
  validateOutgoingImage,
  verifyIncomingImage,
  type ImageMetadata,
} from './images'
import {
  buildNotePayload,
  NOTE_ACTION,
  verifyIncomingNote,
  type NotePayload,
} from './notes'
import {
  useNotesStore,
  type SessionImage,
  type SessionNote,
} from './notesStore'
import { recordSampleObservation } from './sessionJournal'
import {
  EntireScreenShareRequiredError,
  requestScreenShareStream,
  startScreenShareController,
  type ScreenShareController,
} from './screenShare'
import { SessionNotesPanel } from './SessionNotesPanel'
import {
  startPomodoroController,
  type PeerOrderingEntry,
  type StartArgs as PomodoroStartArgs,
} from './pomodoro'
import { logger } from '@/lib/log'
import {
  recordPttBroadcast,
  recordPttBroadcastFailure,
} from '@/features/system/pttBroadcastMirror'
import { readPttRenderState } from '@/features/system/pttRenderProbe'

const log = logger.child('session')
// #226 — PTT records share the `ptt` scope wherever they are emitted from, so
// one grep reconstructs the whole path regardless of which file wrote a line.
const pttLog = logger.child('ptt')
const dialogLog = log.child('aidialog')

// #47 B4 — honor the persisted mic pick on acquisition. `ideal` (never
// `exact`) so an unplugged/renamed device falls back to the OS default
// instead of failing the whole getUserMedia.
function mediaConstraints(
  preferredAudioDeviceId: string | null
): MediaStreamConstraints {
  return {
    video: true,
    audio: preferredAudioDeviceId
      ? { deviceId: { ideal: preferredAudioDeviceId } }
      : true,
  }
}

type PttPayload = { active: boolean }
type AuditOptions = { now?: () => number; signal?: AbortSignal }

const DEFAULT_PEER_VOLUME = 1

// #96 — key for "the screen I'm sharing" in the expanded-viewer state, which is
// otherwise keyed by peerId. trystero generates peerIds from an alphanumeric
// alphabet, so a leading '@' can never collide with one.
const LOCAL_SCREEN_KEY = '@local'

// I82 — copy for the "AI hasn't managed a reading" notice, one entry per
// `SampleBlockReason`. Typed as full Records so a new reason in the loop is a
// type error here rather than an `undefined` toast.
const AI_NO_READING_TOAST: Record<SampleBlockReason, string> =
  strings.session.errors.aiNoReading
const AI_NO_READING_LOG: Record<SampleBlockReason, string> =
  strings.session.errors.aiNoReadingLog

// The subset whose fix lives in Settings → AI (restart the engine, pick a
// lighter model). A missing camera frame or a stopped screen share is fixed
// in the session bar instead, so those toasts carry no settings shortcut.
const AI_ENGINE_BLOCK_REASONS = new Set<SampleBlockReason>([
  'engine_warming',
  'inference_timeout',
  'inference_failed',
])

// Composed session feature surface (DESIGN-SYSTEM.md §8.3): tiles for self +
// each peer, PTT-driven mute on the local audio track, an audit log right
// rail, a Pomodoro timer in the bottom bar, and a Leave button. Mounted
// only while the session store reports an active session — Home.tsx
// switches to the V2-P8 Report view as soon as status flips to 'ended'.
export type SessionViewProps = {
  // #47 A2 — presence + invite sender injected by Home so the host can grow
  // a live session toward the 4-user mesh. Both omitted in tests, which
  // hides the invite affordance entirely.
  presence?: PresenceMap
  onInviteFriend?: (friend: Friend) => Promise<boolean>
  // #47 B2 — open the Home-hosted settings overlay (optionally deep-linked
  // to a category) WITHOUT unmounting the session. Shipped error copy sends
  // users to "Settings → AI"; before this, following it meant leaving — and
  // in a 2-person session, ending it for everyone.
  onOpenSettings?: (category?: SettingsCategoryId) => void
}

export function SessionView({
  presence,
  onInviteFriend,
  onOpenSettings,
}: SessionViewProps) {
  const status = useSessionStore((s) => s.status)
  const room = useSessionStore((s) => s.room)
  const isHost = useSessionStore((s) => s.isHost)
  const isRejoin = useSessionStore((s) => s.isRejoin)
  const expectedAuthorityEdPubkeyHex = useSessionStore(
    (s) => s.expectedAuthorityEdPubkeyHex
  )
  const sessionLeave = useSessionStore((s) => s.leave)
  const sessionTopic = useSessionStore((s) => s.sessionTopic)
  const declaredStudyTopic = useSessionStore((s) => s.declaredStudyTopic)
  const startedAt = useSessionStore((s) => s.startedAt)
  const startedAtMono = useSessionStore((s) => s.startedAtMono)
  const peers = useSessionStore((s) => s.peers)
  const setPeerHello = useSessionStore((s) => s.setPeerHello)
  const seenPeerNames = useSessionStore((s) => s.seenPeerNames)
  // Whether a friend has ever been admitted this session. This is transport-
  // level membership rather than signed-hello history, so a peer who drops
  // before their hello lands still moves the empty-room UI into solo mode.
  const hadAnyPeer = useSessionStore((s) => s.hadAnyPeer)
  const aiPreferenceEnabled = useSettingsStore(
    (s) => s.values.aiFeaturesEnabled
  )
  const aiPlatformSupported = useAiPlatformSupported(aiPreferenceEnabled)
  const aiFeaturesEnabled = aiPreferenceEnabled && aiPlatformSupported === true
  // The footer hint must show the PERSISTED binding: rebinding shipped in
  // V3-P3, and a hardcoded default lied every session to exactly the users
  // who rebound because CmdOrCtrl+[ clashed with another app.
  const pttFriendsAccelerator = useSettingsStore(
    (s) => s.values.pttFriendsAccelerator
  )
  const pttFriendsLabel = comboToInlineDisplay(
    parseAccelerator(pttFriendsAccelerator) ?? DEFAULT_PTT_FRIENDS_COMBO,
    isMacLikePlatform() ? 'mac' : 'other'
  )
  const micToggleAccelerator = useSettingsStore(
    (s) => s.values.micToggleAccelerator
  )
  const micToggleLabel = comboToInlineDisplay(
    parseAccelerator(micToggleAccelerator) ?? DEFAULT_MIC_TOGGLE_COMBO,
    isMacLikePlatform() ? 'mac' : 'other'
  )
  const showLinuxHoldFallback = detectChromePlatform() === 'linux'
  // #47 B4 — persisted per-friend volumes (ed_pubkey → 0..1); the fallback
  // when this session hasn't touched a peer's slider yet.
  const persistedPeerVolumes = useSettingsStore((s) => s.values.peerVolumes)
  const activeModelId = useModelStore((s) => s.activeModelId)
  // I83 — distinguishes "no model picked" from "model store hasn't loaded
  // yet". Only the former is worth telling the user about.
  const modelStatus = useModelStore((s) => s.status)
  const selfWarning = useAlertsUiStore((s) => s.selfWarning)
  const clearSelfWarning = useAlertsUiStore((s) => s.clearSelfWarning)
  const alertedPeers = useAlertsUiStore((s) => s.alertedPeers)
  const onBreak = useBreakStore((s) => s.onBreak)
  const breakEndsAt = useBreakStore((s) => s.breakEndsAt)
  const { identity } = useIdentity()
  // The hello+audit+pomodoro effect depends only on stable identity slices
  // (ed_pubkey_hex + x_pubkey_hex) so a display-name edit during a session
  // does not retear the controller. The display_name is read from the
  // singleton identity store at effect-mount time so the hello payload
  // reflects whatever name was set when we joined.
  const myEdPubkeyHex = identity?.ed_pubkey_hex ?? null
  const myXPubkeyHex = identity?.x_pubkey_hex ?? null
  const pttActive = usePttStore(isMicActive)
  const hotMic = usePttStore((s) => s.hotMic)
  const pttHeld = usePttStore((s) => s.active)
  const mirrorMicrophoneGenerationRef = useRef<string | null>(null)
  const auditEvents = useAuditStore((s) => s.events)
  // #47 B6 — the ephemeral note feed + the wire sender owned by the
  // hello/audit effect (same ref pattern as emitAuditRef).
  const sessionNotes = useNotesStore((s) => s.notes)
  const sessionImages = useNotesStore((s) => s.images)
  const sendNoteRef = useRef<((text: string) => Promise<void>) | null>(null)
  const sendImageRef = useRef<((file: File) => Promise<void>) | null>(null)
  // A valid inbox inviter hello can race its admission roster/onPeerJoin.
  // Keep it in component-local memory until lifecycle admission, never in the
  // session store where a rejected full-room attempt would pollute history.
  const provisionalAuthorityHellosRef = useRef(new Map<string, Hello>())
  // useShallow stops the hello+audit+pomodoro effect from re-firing on every
  // 5-second broadcaster tick: without it the selector returns a fresh
  // object literal each store mutation, which would re-render SessionView
  // and tear down the controller mid-session.
  const pomodoroSnapshot = usePomodoroStore(
    useShallow((s) => ({
      phase: s.phase,
      endsAt: s.endsAt,
      endsAtMono: s.endsAtMono,
      preset: s.preset,
      broadcasterEdPubkey: s.broadcasterEdPubkey,
      iAmBroadcaster: s.iAmBroadcaster,
    }))
  )

  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  // Holds the failed getUserMedia DOMException `name` (e.g.
  // 'NotAllowedError'), not the raw message — MediaErrorBanner maps the
  // name to calm, specific copy. Bumping mediaRetryNonce re-runs the
  // acquisition effect when the user clicks "Try again".
  const [mediaErrorName, setMediaErrorName] = useState<string | null>(null)
  const [mediaRetryNonce, setMediaRetryNonce] = useState(0)

  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, MediaStream>
  >({})
  const [peerPtt, setPeerPtt] = useState<Record<string, boolean>>({})
  // F4 — per-peer RTCPeerConnection.connectionState, fed from the trystero
  // wrapper's getPeers() + a connectionstatechange subscription so a peer
  // mid-ICE-handshake or with a failed connection no longer reads as a frozen
  // offline tile.
  const [peerConnState, setPeerConnState] = useState<
    Record<string, RTCPeerConnectionState>
  >({})
  const [activeAudioDeviceId, setActiveAudioDeviceId] = useState<string | null>(
    null
  )
  const [audioSwapping, setAudioSwapping] = useState(false)
  const audioSwapAbortRef = useRef<AbortController | null>(null)
  const audioSenderOperationsRef = useRef(new Set<Promise<void>>())
  // #47 A2 — mid-session invite picker (host only; see the footer button).
  const [inviteOpen, setInviteOpen] = useState(false)
  const [mirrorOpen, setMirrorOpen] = useState(false)
  const [mirrorSharing, setMirrorSharing] = useState(false)
  const [mirrorAiAction, setMirrorAiAction] =
    useState<MirrorSessionSnapshot['aiAction']>(null)
  const [mirrorControlError, setMirrorControlError] = useState<string | null>(
    null
  )
  const [mirrorChat, setMirrorChat] = useState<MirrorChatSnapshot>({
    directMessages: {},
    aiMessages: [],
    aiSending: false,
    directSending: false,
  })
  const mirrorControlRef = useRef<
    (control: MirrorControl) => boolean | void | Promise<boolean | void>
  >(() => false)
  const mirrorChatControlsRef = useRef<MirrorChatControls | null>(null)
  const mirrorAiReadyRef = useRef<Promise<boolean> | null>(null)
  const mirror = useSessionMirror(sessionTopic, (control) =>
    mirrorControlRef.current(control)
  )
  useLayoutEffect(() => {
    if (
      mirrorMicrophoneGenerationRef.current !== null &&
      mirrorMicrophoneGenerationRef.current !== mirror.config?.generation
    ) {
      mirrorMicrophoneGenerationRef.current = null
      if (usePttStore.getState().hotMic) usePttStore.getState().toggleHotMic()
    }
  }, [mirror.config?.generation])
  const mirrorTakeoverRef = useRef(mirror.takeover)
  useLayoutEffect(() => {
    if (mirrorTakeoverRef.current !== mirror.takeover) {
      mirrorMicrophoneGenerationRef.current = null
      usePttStore.getState().reset()
    }
    mirrorTakeoverRef.current = mirror.takeover
  }, [mirror.takeover])
  useLayoutEffect(() => {
    // A retired room's senders cannot be reused by the next room. Keep the
    // same room's operations across takeover changes, but isolate new rooms.
    audioSenderOperationsRef.current = new Set()
  }, [room])
  useLayoutEffect(
    () => () => {
      audioSwapAbortRef.current?.abort()
      audioSwapAbortRef.current = null
      setAudioSwapping(false)
    },
    [room, status, sessionTopic, mirror.takeover, mediaRetryNonce]
  )
  const previousMirrorCaptureRef = useRef({
    takeover: mirror.takeover,
    screen: mirror.screen,
    connected: mirror.connected,
  })
  useLayoutEffect(() => {
    const previous = previousMirrorCaptureRef.current
    previousMirrorCaptureRef.current = {
      takeover: mirror.takeover,
      screen: mirror.screen,
      connected: mirror.connected,
    }
    if (
      previous.takeover &&
      (!mirror.takeover ||
        (previous.screen && !mirror.screen) ||
        (previous.connected && !mirror.connected))
    ) {
      // PR-368 — a later AI-only selection must not inherit an earlier share.
      // The initial control may arrive before its first stream, so only a
      // previously captured source disappearing clears consent.
      setMirrorSharing(false)
    }
  }, [mirror.takeover, mirror.screen, mirror.connected])
  const mirrorChatBridge = useMemo(
    () => ({
      publish: setMirrorChat,
      prepareAi: () => mirrorAiReadyRef.current ?? Promise.resolve(true),
      notify: notifyCurrentMirror,
      register: (controls: MirrorChatControls) => {
        mirrorChatControlsRef.current = controls
        return () => {
          if (mirrorChatControlsRef.current === controls)
            mirrorChatControlsRef.current = null
        }
      },
    }),
    []
  )
  const notifyMirror = mirror.notify
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an action error belongs to one companion lease and must not reappear after restart or a new session
    setMirrorControlError(null)
  }, [sessionTopic, mirror.config?.generation])
  useEffect(
    () =>
      usePomodoroStore.subscribe((next, previous) => {
        if (!useSettingsStore.getState().values.pomodoroNotificationEnabled)
          return
        const transition = detectPhaseTransition(previous.phase, next.phase)
        if (!transition) return
        const copy = strings.notifications.pomodoro
        notifyMirror(
          transition === 'to-rest'
            ? { title: copy.breakTitle, body: copy.breakBody }
            : { title: copy.workTitle, body: copy.workBody }
        )
      }),
    [notifyMirror]
  )
  const [openSessionImageId, setOpenSessionImageId] = useState<string | null>(
    null
  )
  const openSessionImage =
    sessionImages.find((image) => image.id === openSessionImageId) ?? null
  const friends = useFriendsStore((s) => s.friends)
  // #47 B2 — ref so the sample-loop effect's toast callbacks reach the
  // current opener without adding it to the effect deps (same pattern as
  // emitAuditRef): a re-render must not tear down the AI loop.
  const onOpenSettingsRef = useRef(onOpenSettings)
  useEffect(() => {
    onOpenSettingsRef.current = onOpenSettings
  })
  const aiSettingsToastAction = () => {
    const open = onOpenSettingsRef.current
    return open
      ? {
          action: {
            label: strings.session.errors.openSettingsAction,
            onClick: () => open('ai'),
          },
        }
      : undefined
  }
  // S3 — local camera on/off. Toggling flips the local video track's `enabled`
  // flag (never replaces the stream — V2-P5's focus-reset depends on a
  // monotonic localStream). When off, the AI sample loop pauses (getFaceTrack
  // would otherwise read a black frame) and the state is broadcast so peers
  // render an explicit camera-off tile.
  const [cameraOn, setCameraOn] = useState(true)
  const [peerCameraOff, setPeerCameraOff] = useState<Record<string, boolean>>(
    {}
  )
  // S4 — chosen audio OUTPUT device (null = system default) and per-peer
  // volume in [0, 1]. setSinkId is unsupported in macOS WKWebView, so the
  // picker that drives `activeOutputDeviceId` is hidden there (feature-
  // detected in AudioOutputPicker); volume is always available. #47 B4:
  // both now persist — the output pick seeds from settings and per-friend
  // volumes fall back to the ed_pubkey-keyed persisted map (a vanished
  // persisted device degrades silently: VideoTile swallows setSinkId
  // failures, so playback stays on the OS default).
  const [activeOutputDeviceId, setActiveOutputDeviceId] = useState<
    string | null
  >(() => useSettingsStore.getState().values.audioOutputDeviceId)
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({})
  // #96 — the classifier keeps shared screens separate from camera streams.
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)
  const [peerScreenStreams, setPeerScreenStreams] = useState<
    Record<string, MediaStream>
  >({})
  const [expandedVideo, setExpandedVideo] = useState<{
    kind: 'camera' | 'screen'
    id: string
  } | null>(null)
  const expandedVideoStream =
    expandedVideo === null
      ? null
      : expandedVideo.kind === 'camera'
        ? peerCameraOff[expandedVideo.id]
          ? null
          : (remoteStreams[expandedVideo.id] ?? null)
        : expandedVideo.id === LOCAL_SCREEN_KEY
          ? screenStream
          : (peerScreenStreams[expandedVideo.id] ?? null)
  useEffect(() => {
    if (expandedVideo === null || expandedVideoStream !== null) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a retired stream must not reopen fullscreen when the peer resumes capture
    setExpandedVideo(null)
  }, [expandedVideo, expandedVideoStream])
  const screenStreamRef = useRef<MediaStream | null>(null)
  const screenShareRef = useRef<ScreenShareController | null>(null)
  const screenRequestGenerationRef = useRef(0)
  useLayoutEffect(() => {
    // PR-368 — a picker can outlive a room or a temporary browser takeover.
    screenRequestGenerationRef.current += 1
    return () => {
      screenRequestGenerationRef.current += 1
    }
  }, [room, mirror.takeover])
  const companionRelayRef = useRef<{
    room: NonNullable<typeof room>
    stream: MediaStream
    offJoin: () => void
  } | null>(null)
  const [companionLiveVideo, setCompanionLiveVideo] = useState(false)
  useEffect(
    () => watchLiveVideo(mirror.camera, setCompanionLiveVideo),
    [mirror.camera]
  )
  const companionSetup = mirror.takeover && !companionLiveVideo
  const companionSetupRef = useRef(companionSetup)
  const [peerCompanionSetup, setPeerCompanionSetup] = useState<
    Record<string, boolean>
  >({})
  const cameraSendRef = useRef<
    ((payload: CameraPayload) => Promise<void>) | null
  >(null)
  // Imperative mirror of `cameraOn` so the on-join camera-state resend reads
  // the live value without re-subscribing the action on every toggle.
  const cameraOnRef = useRef(true)
  // V2-P9 (V2-P5 carry-forward): the long-lived screen acquire latches the
  // loop dead on denial / "Stop sharing". Mount the permission overlay; a
  // successful retry resets focus and clears this flag, which is in the
  // sample-loop effect's deps so the loop remounts and resumes.
  const [captureDenied, setCaptureDenied] = useState(false)
  // Overlay visibility is separate from the loop latch: "Not now" closes the
  // overlay but leaves the loop dead for this session; only a successful
  // retry clears `captureDenied` and remounts the loop.
  const [captureOverlayOpen, setCaptureOverlayOpen] = useState(false)
  // Persistent AI-runtime status for the footer chip. The sample-loop
  // callbacks below set this alongside their existing toasts so "is the
  // camera being analyzed?" is answerable at a glance, not only from a
  // transient toast. The off/active distinction is derived from
  // aiFeaturesEnabled + activeModelId + localStream; this state only tracks
  // the paused/error/resumed transitions within a running loop.
  const [aiRuntimeStatus, setAiRuntimeStatus] = useState<AiStatus>('active')
  // I82 — is a reported stall still outstanding? Only a resolved sample
  // (`onSamplesResumed`) clears it. Other events that would otherwise flip the
  // chip back to "AI watching" — notably the battery-pause resume, which fires
  // on the first unpaused tick without any sample having landed — must not
  // claim the loop is working again while this is true.
  const aiStalledRef = useRef(false)
  const localStreamRef = useRef<MediaStream | null>(null)
  const pttSendRef = useRef<((payload: PttPayload) => Promise<void>) | null>(
    null
  )
  // Stable refs the audit/pomodoro wiring closes over. Avoids re-creating the
  // hello/audit/pomodoro pipeline on every render (which would resend
  // hellos and reset broadcaster state).
  const emitAuditRef = useRef<
    | ((
        kind: AuditEventKind,
        detail?: AuditEventDetail,
        options?: AuditOptions
      ) => Promise<void>)
    | null
  >(null)
  // Local-only audit append. V2-P6 added the split (warning path needs
  // local-only); V2-P7's break_request audit row is also local-only (the
  // user's intent is private until the verdict resolves).
  const appendLocalAuditRef = useRef<
    | ((
        kind: AuditEventKind,
        detail?: AuditEventDetail,
        options?: AuditOptions
      ) => Promise<void>)
    | null
  >(null)
  const pomodoroStartRef = useRef<((args: PomodoroStartArgs) => void) | null>(
    null
  )
  const pomodoroStopRef = useRef<(() => void) | null>(null)
  // The AI-alert dispatcher is created inside the hello+audit+pomodoro
  // effect (where `sign`, `sessionTopic`, and the audit pipeline already
  // exist) and read by the sample-loop effect through this ref. Matches
  // the existing pomodoroStartRef / emitAuditRef pattern.
  const aiAlertDispatcherRef = useRef<AiAlertDispatcher | null>(null)

  // Two-tap Esc-to-leave: the timestamp of the last "armed" Esc. A ref
  // (not state) so updating it never re-attaches the keydown listener.
  const escLeaveArmedAtRef = useRef<number | null>(null)
  // Claim a local Leave synchronously, before its signed audit broadcast can
  // yield. This makes click / double-Esc races one request and lets the store's
  // first-writer-wins end attribution reflect the action the user took first.
  const leaveRequestedRef = useRef(false)

  // N4 — single chokepoint for the Rust SessionActiveFlag. Every teardown
  // path (local Leave, forced eviction, component unmount, and the boot/idle
  // reset) funnels through `status` leaving 'active', so this effect's cleanup
  // is the one place that flips the flag back off. While active, a quit attempt
  // (window close with
  // minimize-to-tray off, tray Quit, macOS Cmd+Q) is intercepted by Rust and
  // routed to QuitConfirmListener instead of dropping peers mid-session.
  useEffect(() => {
    if (status !== 'active') return
    // #226 — this invoke is what registers the global PTT shortcut and starts
    // the macOS physical watcher. Both swallows are replaced: a lost or failed
    // arm meant PTT was inert for the whole session with nothing in the log to
    // say so, and Rust writes its own matching record from the other side.
    const armAt = performance.now()
    void invoke('session_set_active', { active: true }).then(
      () =>
        pttLog.info('session.armed', {
          active: true,
          ok: true,
          elapsedMs: Math.round(performance.now() - armAt),
          status,
        }),
      (err: unknown) =>
        pttLog.warn('session.arm_failed', {
          active: true,
          elapsedMs: Math.round(performance.now() - armAt),
          status,
          err,
        })
    )
    return () => {
      const disarmAt = performance.now()
      void invoke('session_set_active', { active: false }).then(
        () =>
          pttLog.info('session.armed', {
            active: false,
            ok: true,
            elapsedMs: Math.round(performance.now() - disarmAt),
            status,
          }),
        (err: unknown) =>
          pttLog.warn('session.arm_failed', {
            active: false,
            elapsedMs: Math.round(performance.now() - disarmAt),
            status,
            err,
          })
      )
    }
  }, [status])

  // Capture the camera + mic once per active session and publish the resulting
  // MediaStream to the room. I77 — publishing is `publishLocalStream`, not a
  // bare `addStream`: trystero only ever delivers a stream to the peers active
  // at call time, so the host (alone in a freshly derived topic when its camera
  // opens) reached nobody. See the contract on that function.
  useEffect(() => {
    if (!room) return
    if (mirror.takeover) {
      const stream = mirror.camera
      for (const track of stream?.getVideoTracks() ?? [])
        track.enabled = cameraOnRef.current
      for (const track of stream?.getAudioTracks() ?? [])
        track.enabled = isMicActive(usePttStore.getState())
      let cancelled = false
      const owns = () =>
        !cancelled &&
        mirrorTakeoverRef.current &&
        useSessionStore.getState().room === room &&
        useSessionStore.getState().status === 'active'
      if (!stream) localStreamRef.current = null
      if (stream) {
        void (async () => {
          // PR-368 — an unfinished native replacement can overwrite a sender
          // reused by addTrack; acquisition itself must never delay takeover.
          await Promise.all([...audioSenderOperationsRef.current])
          if (!owns()) return
          if (
            stream.getTracks().some((track) => track.readyState === 'ended')
          ) {
            setMediaErrorName('NotReadableError')
            return
          }
          // #515 — publish one relay per takeover and swap its tracks in place,
          // so a browser reconnect never makes peers renegotiate the stream.
          const relay = companionRelayRef.current
          if (relay && relay.room === room) {
            const swapped = await swapRelayTracks({
              relay: relay.stream,
              next: stream,
              peers: () => Object.values(room.getPeers()),
              isCurrent: () => owns() && companionRelayRef.current === relay,
              onReplaceTrack: (operation) => {
                const operations = audioSenderOperationsRef.current
                operations.add(operation)
                void operation.finally(() => operations.delete(operation))
              },
            })
            if (!swapped || !owns()) return
          } else {
            const published = new MediaStream(stream.getTracks())
            companionRelayRef.current = {
              room,
              stream: published,
              offJoin: publishLocalStream(room, published),
            }
          }
          const current = companionRelayRef.current!.stream
          // Final re-read after every await, as on the native acquire path.
          for (const track of current.getVideoTracks())
            track.enabled = cameraOnRef.current
          for (const track of current.getAudioTracks())
            track.enabled = isMicActive(usePttStore.getState())
          localStreamRef.current = current
        })()
      }
      queueMicrotask(() => {
        if (cancelled) return
        setLocalStream(stream)
        setMediaErrorName(
          stream?.getTracks().some((track) => track.readyState === 'ended')
            ? 'NotReadableError'
            : null
        )
      })
      return () => {
        cancelled = true
      }
    }
    let cancelled = false
    let acquiredStream: MediaStream | null = null
    let detachTrackEnded: (() => void) | null = null
    let offJoinStream: (() => void) | null = null
    void (async () => {
      try {
        log.info('media.acquire_started')
        const stream = await navigator.mediaDevices.getUserMedia(
          mediaConstraints(
            useSettingsStore.getState().values.audioInputDeviceId
          )
        )
        if (cancelled) {
          stopTracks(stream)
          return
        }
        acquiredStream = stream
        log.info('media.acquired', {
          audioTracks: stream.getAudioTracks().length,
          videoTracks: stream.getVideoTracks().length,
        })
        // Default-muted unless PTT is currently held (PLAN.md §5: "Default-
        // muted; PTT key unmutes only while held."). Read the live PTT state
        // imperatively so a stream re-acquire mid-hold (e.g. clicking
        // MediaErrorBanner "Try again" while pressing the key) comes up
        // unmuted — the PTT effect only re-fires on change and would
        // otherwise leave the fresh track silently muted.
        const pttHeld = isMicActive(usePttStore.getState())
        for (const t of stream.getAudioTracks()) t.enabled = pttHeld
        // S3 — a fresh track defaults to enabled; if the user re-acquires
        // (MediaErrorBanner "Try again") while the camera is toggled off, mirror
        // that state so the new video track doesn't come up live behind a
        // camera-off tile. Reads the ref so it's correct without re-running on
        // every toggle.
        for (const t of stream.getVideoTracks()) t.enabled = cameraOnRef.current
        // Recover from a mid-session device loss. A live track can end at any
        // time — camera unplugged, disabled in OS settings, privacy permission
        // revoked, or (common on Windows, where camera access is often
        // exclusive) grabbed by another app. Without this the peers see a
        // frozen tile for the rest of the session and the AI face path reads a
        // dead track, all with zero feedback. Surface the same recovery banner
        // ("Try again" re-runs getUserMedia + room.addStream) the initial
        // acquisition failure uses; 'NotReadableError' maps to the device
        // in-use / unavailable copy bucket.
        const handleTrackEnded = () => {
          if (cancelled) return
          if (localStreamRef.current !== stream) return
          log.warn('media.track_ended')
          setMediaErrorName('NotReadableError')
        }
        const endedTracks = stream.getTracks()
        for (const t of endedTracks) {
          t.addEventListener('ended', handleTrackEnded)
        }
        detachTrackEnded = () => {
          for (const t of endedTracks) {
            t.removeEventListener('ended', handleTrackEnded)
          }
        }
        await Promise.all([...audioSenderOperationsRef.current])
        if (
          cancelled ||
          mirrorTakeoverRef.current ||
          useSessionStore.getState().room !== room ||
          useSessionStore.getState().status !== 'active'
        ) {
          stopTracks(stream)
          return
        }
        if (stream.getTracks().some((track) => track.readyState === 'ended')) {
          stopTracks(stream)
          setMediaErrorName('NotReadableError')
          return
        }
        for (const track of stream.getAudioTracks())
          track.enabled = isMicActive(usePttStore.getState())
        for (const track of stream.getVideoTracks())
          track.enabled = cameraOnRef.current
        offJoinStream = publishLocalStream(room, stream)
        setLocalStream(stream)
        localStreamRef.current = stream
        // Surface the OS-chosen default deviceId so the audio picker can
        // highlight it. enumerateDevices labels are only populated once
        // a getUserMedia call has succeeded, so this also unblocks the
        // picker's first render.
        const initialDeviceId =
          stream.getAudioTracks()[0]?.getSettings().deviceId ?? null
        setActiveAudioDeviceId(initialDeviceId)
      } catch (err) {
        if (cancelled) return
        // Read `.name` off the rejection directly: getUserMedia rejects with
        // a DOMException, and OverconstrainedError isn't an `instanceof Error`
        // in every engine — gating on Error would drop that branch.
        const name =
          typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name: unknown }).name)
            : ''
        log.warn('media.acquire_failed', { kind: mediaErrorKind(name) })
        setMediaErrorName(name)
      }
    })()
    return () => {
      cancelled = true
      detachTrackEnded?.()
      // Drop the join re-send BEFORE the stream dies: a "Try again"
      // (mediaRetryNonce) tears this effect down and a surviving subscriber
      // would hand a peer joining a moment later a stream whose tracks were
      // just stopped below.
      offJoinStream?.()
      if (acquiredStream) {
        try {
          room.removeStream(acquiredStream)
        } catch {
          // best-effort
        }
        stopTracks(acquiredStream)
      }
      localStreamRef.current = null
      setLocalStream(null)
    }
  }, [room, mediaRetryNonce, mirror.takeover, mirror.camera])

  // #515 — the companion relay lives for the whole takeover; ending takeover
  // or leaving the room is what unpublishes it.
  useEffect(() => {
    if (!room || !mirror.takeover) return
    return () => {
      const relay = companionRelayRef.current
      companionRelayRef.current = null
      if (!relay) return
      relay.offJoin()
      const published = new Set(relayTracksEverPublished(relay.stream))
      try {
        room.removeStream(relay.stream)
      } catch {
        /* already removed */
      }
      // An interrupted swap can leave a sender on an earlier relay track.
      for (const connection of Object.values(room.getPeers()))
        for (const sender of connection.getSenders())
          if (sender.track && published.has(sender.track))
            try {
              connection.removeTrack(sender)
            } catch {
              /* connection already closed */
            }
      if (localStreamRef.current === relay.stream) localStreamRef.current = null
      setLocalStream(null)
    }
  }, [room, mirror.takeover])

  // S2 — on a genuine session teardown (local leave, forced eviction, unmount)
  // drop PTT so a held key at the moment the room closes can't latch `active`
  // across sessions.
  // Keyed on `[room]` ONLY, deliberately separate from the media-acquire effect
  // above: a "Try again" re-acquire bumps `mediaRetryNonce`, and resetting PTT
  // on that path would clobber the held state the acquire effect reads back
  // imperatively (the "mid-hold-unmuted" contract) — the fresh track would come
  // up muted even though the key is still down. Room changes only on real
  // teardown, so this fires exactly when intended.
  useEffect(() => {
    if (!room) return
    return () => {
      usePttStore.getState().reset()
    }
  }, [room])

  useEffect(() => {
    if (!room || mirror.takeover) return
    let cancelled = false
    let unlisten: (() => void) | undefined
    void listen('mic-toggle', () => {
      if (
        cancelled ||
        mirrorTakeoverRef.current ||
        leaveRequestedRef.current ||
        isKeybindCaptureActive()
      )
        return
      const session = useSessionStore.getState()
      if (session.room === room && session.status === 'active')
        usePttStore.getState().toggleHotMic()
    })
      .then((off) => {
        if (cancelled) off()
        else unlisten = off
      })
      .catch((err: unknown) => log.warn('mic.toggle_listen_failed', { err }))
    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [room, mirror.takeover])

  // Bind peer streams to per-peer state. I77 — `onPeerStream` does NOT replay:
  // trystero assigns it bare (room.mjs:511) and only `onPeerJoin` sweeps
  // already-active peers (room.mjs:506-509), a replay our wrapper consumes at
  // construction anyway. Nothing re-delivers a stream we were not subscribed
  // for, so this effect is only correct because `begin()` publishes the room
  // and `status: 'active'` in one store write — the subscriber is live one
  // commit later, long before any handshake can complete. We also drop stream
  // + PTT entries when a peer leaves
  // — this keeps cleanup inside an event callback so the lint rule against
  // "setState synchronously inside an effect body" doesn't fire.
  useEffect(() => {
    if (!room) return
    const offStream = room.onPeerStream((stream, peerId, metadata) => {
      // #96 — a sharing peer publishes a second stream on the same connection.
      // Ask the screen-share controller which tile it belongs to before binding
      // it, or the friend's face is replaced by their desktop.
      const streamKind = screenShareRef.current?.classify(
        peerId,
        stream,
        metadata
      )
      if (streamKind === 'ignore') return
      if (streamKind === 'screen') {
        setPeerScreenStreams((cur) => ({ ...cur, [peerId]: stream }))
        return
      }
      setRemoteStreams((cur) => ({ ...cur, [peerId]: stream }))
      const cur = useSessionStore.getState().peers[peerId]
      if (cur) useSessionStore.getState().setPeerStream(peerId, true)
    })
    const offLeave = room.onPeerLeave((peerId) => {
      setRemoteStreams((cur) => {
        if (!(peerId in cur)) return cur
        const next = { ...cur }
        delete next[peerId]
        return next
      })
      setPeerPtt((cur) => {
        if (!(peerId in cur)) return cur
        const next = { ...cur }
        delete next[peerId]
        return next
      })
    })
    return () => {
      offStream()
      offLeave()
    }
  }, [room])

  // F4 — track each peer's RTCPeerConnection.connectionState. trystero exposes
  // the live RTCPeerConnection map via getPeers(); we read the initial state
  // on join and subscribe to connectionstatechange, tearing the listener down
  // on peer-leave and on unmount. A peer's connection appears slightly after
  // onPeerJoin (the datachannel forms first), so we also re-resolve any
  // not-yet-bound peers on each join event.
  useEffect(() => {
    if (!room) return
    const subscriptions = new Map<string, () => void>()

    const bind = (peerId: string): void => {
      if (subscriptions.has(peerId)) return
      const conn = room.getPeers()[peerId]
      if (!conn) return
      const update = () => {
        setPeerConnState((cur) => ({ ...cur, [peerId]: conn.connectionState }))
      }
      conn.addEventListener('connectionstatechange', update)
      subscriptions.set(peerId, () => {
        conn.removeEventListener('connectionstatechange', update)
      })
      update()
    }

    const offJoin = room.onPeerJoin((peerId) => {
      bind(peerId)
    })
    const offLeave = room.onPeerLeave((peerId) => {
      const off = subscriptions.get(peerId)
      if (off) {
        off()
        subscriptions.delete(peerId)
      }
      setPeerConnState((cur) => {
        if (!(peerId in cur)) return cur
        const next = { ...cur }
        delete next[peerId]
        return next
      })
    })
    // Bind peers already present when this effect mounts (re-mount after an
    // HMR / dependency change).
    for (const peerId of Object.keys(room.getPeers())) bind(peerId)

    return () => {
      offJoin()
      offLeave()
      for (const off of subscriptions.values()) off()
      subscriptions.clear()
    }
  }, [room])

  // PTT broadcast: send our active-state on every change so peers can render
  // the PTT indicator. ARCHITECTURE.md §7's data channel carries this.
  useEffect(() => {
    if (!room) return
    const action = room.makeAction<PttPayload>(PTT_STATE_ACTION)
    pttSendRef.current = action.send
    action.receive((data, peerId) => {
      const active = Boolean((data as PttPayload)?.active)
      setPeerPtt((cur) => ({ ...cur, [peerId]: active }))
      useSessionStore.getState().setPeerPtt(peerId, active)
    })
    // trystero actions aren't replayed to late joiners, so a peer who joins
    // while we're mid-transmit would never light our PTT indicator until we
    // re-press. Send our current state directly to each new peer on join.
    const offJoin = room.onPeerJoin((peerId) => {
      const want = isMicActive(usePttStore.getState())
      recordPttBroadcast({ active: want, kind: 'resend' })
      void action.send({ active: want }, peerId).then(
        () => pttLog.debug('broadcast.resend', { want, ok: true }),
        (err: unknown) => {
          recordPttBroadcastFailure()
          pttLog.warn('broadcast.failed', { reason: 'resend', want, err })
        }
      )
    })
    return () => {
      offJoin()
      pttSendRef.current = null
    }
  }, [room])

  useEffect(
    () =>
      subscribeMicrophone(
        () => localStreamRef.current,
        ({ active: pttActive, revision, audioTracks, enabledTracks }) => {
          const send = pttSendRef.current
          if (send) {
            recordPttBroadcast({ active: pttActive, kind: 'state-change' })
            void send({ active: pttActive }).then(
              () => {
                pttLog.debug('broadcast.sent', {
                  reason: 'state-change',
                  want: pttActive,
                  storeRevision: revision,
                  ok: true,
                  audioTracks,
                  enabledTracks,
                })
              },
              (err: unknown) => {
                recordPttBroadcastFailure()
                pttLog.warn('broadcast.failed', {
                  reason: 'state-change',
                  want: pttActive,
                  storeRevision: revision,
                  err,
                })
              }
            )
          } else {
            pttLog.debug('broadcast.sent', {
              reason: 'state-change',
              want: pttActive,
              storeRevision: revision,
              ok: false,
              audioTracks,
              enabledTracks,
            })
          }
        }
      ),
    []
  )

  // #226 — effects run after the DOM is committed, so this is the earliest
  // point the rendered indicator can be compared with the state it is supposed
  // to show. Only a disagreement is recorded: the watchdog already carries the
  // agreeing case on its heartbeat, and a record per hold would double the
  // per-hold volume to say "it worked".
  useEffect(() => {
    const render = readPttRenderState(
      typeof document === 'undefined' ? null : document
    )
    if (render.probeError || render.selfLit === pttActive) return
    pttLog.debug('render.committed', {
      pttActive,
      storeRevision: usePttStore.getState().revision,
      selfLit: render.selfLit,
      peerLit: render.peerLit,
      peerTiles: render.peerTiles,
      surfaces: render.surfaces,
    })
  }, [pttActive])

  // S3 — camera-state broadcast: peers render an explicit camera-off tile
  // (a disabled video track sends black, not a clean "off" signal). Mirrors
  // the PTT broadcast wire pattern, including the on-join resend so a late
  // joiner sees our current camera state immediately.
  useEffect(() => {
    if (!room) return
    const action = room.makeAction<CameraPayload>(CAMERA_STATE_ACTION)
    cameraSendRef.current = action.send
    action.receive((data, peerId) => {
      const { off, companion } = readCameraPayload(data)
      setPeerCameraOff((cur) => ({ ...cur, [peerId]: off }))
      setPeerCompanionSetup((cur) =>
        Boolean(cur[peerId]) === companion
          ? cur
          : { ...cur, [peerId]: companion }
      )
    })
    const offJoin = room.onPeerJoin((peerId) => {
      void action.send(
        cameraPayload(cameraOnRef.current, companionSetupRef.current),
        peerId
      )
    })
    const offLeave = room.onPeerLeave((peerId) => {
      setPeerCameraOff((cur) => {
        if (!(peerId in cur)) return cur
        const next = { ...cur }
        delete next[peerId]
        return next
      })
      setPeerCompanionSetup((cur) => {
        if (!(peerId in cur)) return cur
        const next = { ...cur }
        delete next[peerId]
        return next
      })
    })
    return () => {
      offJoin()
      offLeave()
      cameraSendRef.current = null
    }
  }, [room])

  // S3 — reflect the local camera toggle on the video track's `enabled` flag
  // (NOT a stream replace — V2-P5's focus-reset depends on a monotonic
  // localStream) and broadcast the new state to peers.
  useEffect(() => {
    cameraOnRef.current = cameraOn
    const stream = localStreamRef.current
    if (stream) {
      for (const t of stream.getVideoTracks()) t.enabled = cameraOn
    }
    companionSetupRef.current = companionSetup
    const send = cameraSendRef.current
    if (send) void send(cameraPayload(cameraOn, companionSetup))
  }, [cameraOn, companionSetup])

  // #96 — screen-share controller. Owns the `screen-share` announce channel,
  // the capability gate that keeps a pre-1.9 peer from being handed a second
  // stream it can never clear, and the classification of incoming streams. The
  // stream binding effect above reaches it through `screenShareRef`, matching
  // the emitAuditRef / aiAlertDispatcherRef pattern.
  useEffect(() => {
    if (!room) return
    const controller = startScreenShareController({
      room,
      onPeerSharingChange: (peerId, sharing) => {
        if (sharing) return
        // Also fires on peer-leave, so this is the single place a peer's screen
        // tile is retired.
        setPeerScreenStreams((cur) => {
          if (!(peerId in cur)) return cur
          const next = { ...cur }
          delete next[peerId]
          return next
        })
      },
    })
    screenShareRef.current = controller
    return () => {
      screenShareRef.current = null
      controller.teardown()
      // The controller unpublishes; stopping the tracks (and with them the OS
      // screen-recording indicator) belongs to whoever owns the MediaStream,
      // which is this component.
      const stream = screenStreamRef.current
      screenStreamRef.current = null
      if (stream) stopTracks(stream)
      setScreenStream(null)
      setPeerScreenStreams({})
      setExpandedVideo(null)
    }
  }, [room])

  // Hello + audit + pomodoro pipeline. Deps are the stable string slices of
  // identity — display-name edits do not tear the controller down, because
  // hello payloads are one-shot per peer and capture display_name at
  // effect-mount time from the singleton identity store.
  useEffect(() => {
    if (!room || !myEdPubkeyHex || !myXPubkeyHex || !sessionTopic || !startedAt)
      return
    let stopped = false
    const myDisplayName =
      useIdentityStore.getState().identity?.display_name ?? ''
    const sign = signWithKeyring
    const provisionalAuthorityHellos = provisionalAuthorityHellosRef.current
    // A verified hello can precede the authority roster that admits its
    // transport. Retain only its signed join, without creating peer history.
    const pendingJoinedAudits = new Map<string, AuditEvent>()
    const isCurrent = () => {
      const session = useSessionStore.getState()
      return (
        !stopped &&
        !leaveRequestedRef.current &&
        session.status === 'active' &&
        session.room === room &&
        session.startedAt === startedAt
      )
    }
    const promoteProvisionalHellos = () => {
      const session = useSessionStore.getState()
      if (!isCurrent()) return
      for (const [peerId, hello] of provisionalAuthorityHellos) {
        if (!session.peers[peerId]) continue
        provisionalAuthorityHellos.delete(peerId)
        setPeerHello(peerId, hello)
        const joined = pendingJoinedAudits.get(peerId)
        pendingJoinedAudits.delete(peerId)
        if (
          joined &&
          verifyIncomingAuditEvent(
            joined,
            useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null
          )
        ) {
          useAuditStore.getState().append(joined)
        }
      }
    }
    // A hello action cannot unregister its receiver in Trystero, so scope
    // this promotion to the exact room object and release it with the effect.
    const stopHelloPromotionWatch = useSessionStore.subscribe(() => {
      promoteProvisionalHellos()
    })

    const helloHandle = startHelloProtocol({
      room,
      myEdPubkeyHex,
      myDisplayName,
      selfJoinedAt: startedAt,
      sign,
      onOurHelloSentToPeer: (peerId, signal) => {
        void (async () => {
          const event = await joinedEventPromise
          if (!event || signal.aborted || !isCurrent()) return
          await sendJoined(event, peerId)
        })().catch((err: unknown) => {
          log.error('audit_join.failed', { err })
        })
      },
      onPeerHello: (peerId, hello) => {
        const session = useSessionStore.getState()
        if (stopped || session.room !== room) return
        // Cache every verified hello outside durable session history. A
        // roster/onPeerJoin may arrive later; an unadmitted transport never
        // gets promoted and is discarded at teardown.
        provisionalAuthorityHellos.set(peerId, hello)
        // Keep the signed inviter's identity provisional until the lifecycle
        // authenticates its authority roster and actually admits this
        // transport. A full-room rejection must not create peer history,
        // presence, mark-studied data, or consume the pending invite.
        if (
          session.expectedAuthorityEdPubkeyHex?.toLowerCase() ===
          hello.ed_pubkey_hex.toLowerCase()
        ) {
          session.authenticateAuthority?.(peerId, hello.ed_pubkey_hex)
        }
        promoteProvisionalHellos()
      },
      onPeerLeave: (peerId) => {
        // The session store's peerLeft handler drops the binding via
        // `peers` map mutation. A provisional hello belongs to exactly one
        // transport incarnation, so never let a recycled peer ID inherit it.
        // Action receivers can outlive a torn-down Trystero room; an old
        // callback must not erase a same-ID hello cached by the current room.
        if (stopped || useSessionStore.getState().room !== room) return
        provisionalAuthorityHellos.delete(peerId)
        pendingJoinedAudits.delete(peerId)
      },
    })

    const auditAction = room.makeAction<AuditEvent>(AUDIT_ACTION)

    // V2-P6 splits the audit emit into two halves so the ai_warning path
    // (local-only, never broadcast) can share the build+sign+append
    // pipeline without an `if (!shouldBroadcast)` branch deep in the
    // dispatcher. `emitAudit` is `appendLocalAudit` + broadcast.
    // Both helpers accept an optional `options.now` so callers that need
    // the audit-event `ts` to align with a sibling artifact (V2-P6's
    // dispatcher pairs an `ai_alert` audit row with a signed alert-channel
    // payload that must share the same `ts`) can pin the timestamp.
    // Default is `Date.now` via `buildAuditEvent`.
    const appendLocalAudit = async (
      kind: AuditEventKind,
      detail: AuditEventDetail = {},
      options?: AuditOptions
    ) => {
      if (options?.signal?.aborted) return
      const event = await buildAuditEvent({
        sessionTopic,
        myEdPubkeyHex,
        kind,
        detail,
        sign,
        now: options?.now,
      })
      // Signing can outlive SessionView. Never append a previous session's
      // event into the next session's freshly reset audit store.
      if (options?.signal?.aborted) return
      useAuditStore.getState().append(event)
    }
    appendLocalAuditRef.current = appendLocalAudit

    const emitAudit = async (
      kind: AuditEventKind,
      detail: AuditEventDetail = {},
      options?: AuditOptions
    ) => {
      if (options?.signal?.aborted) return
      const event = await buildAuditEvent({
        sessionTopic,
        myEdPubkeyHex,
        kind,
        detail,
        sign,
        now: options?.now,
      })
      if (options?.signal?.aborted) return
      // Append local first so the panel reflects our own actions
      // immediately, even if broadcast fails.
      useAuditStore.getState().append(event)
      // A signal cannot retract a data-channel send already in flight, but
      // it prevents a completed old sign from starting one after teardown.
      if (options?.signal?.aborted) return
      try {
        await auditAction.send(event)
      } catch (err) {
        log.error('audit_broadcast.failed', {
          auditKind: kind,
          localAppendSucceeded: true,
          err,
        })
      }
    }
    emitAuditRef.current = emitAudit
    const announceLeave = (signal: AbortSignal) =>
      emitAudit('left', {}, { signal })
    useSessionStore.setState((current) =>
      current.room === room && current.startedAt === startedAt
        ? { announceLeave }
        : current
    )

    auditAction.receive((data, peerId) => {
      if (!isCurrent()) return
      const expectedEd =
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null
      const verified = verifyIncomingAuditEvent(
        data,
        expectedEd ??
          provisionalAuthorityHellos.get(peerId)?.ed_pubkey_hex ??
          null
      )
      if (!verified) return
      // Drop a (signed, valid) event addressed to a different session —
      // mirrors the ai-alert path's replay guard (aiAlerts.ts). (I8)
      if (verified.session_topic !== sessionTopic) return
      if (!expectedEd) {
        if (
          verified.kind === 'joined' &&
          (pendingJoinedAudits.has(peerId) ||
            pendingJoinedAudits.size < MAX_REMOTE_PEERS + 1)
        ) {
          pendingJoinedAudits.set(peerId, verified)
        }
        return
      }
      useAuditStore.getState().append(verified)
    })

    // #47 B6 — quiet text notes on the same signed-channel trust wiring as
    // audit events: authenticate against the hello binding, drop cross-
    // session payloads, never persist.
    const noteAction = room.makeAction<NotePayload>(NOTE_ACTION)
    noteAction.receive((data, peerId) => {
      if (stopped || useSessionStore.getState().room !== room) return
      const expectedEd =
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null
      const verified = verifyIncomingNote(data, expectedEd, sessionTopic)
      if (!verified) return
      useNotesStore.getState().append({
        fromEdPubkeyHex: verified.from_ed_pubkey,
        mine: false,
        text: verified.text,
        ts: verified.ts,
      })
      if (verified.from_ed_pubkey !== myEdPubkeyHex) {
        const name =
          useSessionStore.getState().peers[peerId]?.displayName ??
          peerLabel(peerId)
        notifyCurrentMirror({
          title: strings.notifications.sessionMessage.title,
          body: strings.notifications.sessionMessage.body(name, verified.text),
          onlyWhenHidden: true,
        })
      }
    })
    const imageAction = room.makeAction<Uint8Array>(IMAGE_ACTION)
    imageAction.receive((data, peerId, metadata) => {
      const expectedEd =
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null
      const verified = verifyIncomingImage(
        data,
        metadata,
        expectedEd,
        sessionTopic
      )
      if (!verified) return
      void appendVerifiedIncomingImage(verified, {
        isStopped: () => stopped || useSessionStore.getState().room !== room,
        append: (image) => {
          useNotesStore.getState().appendImage(image)
          if (image.fromEdPubkeyHex !== myEdPubkeyHex) {
            const name =
              useSessionStore.getState().peers[peerId]?.displayName ??
              peerLabel(peerId)
            notifyCurrentMirror({
              title: strings.notifications.image.title,
              body: strings.notifications.image.body(name),
              onlyWhenHidden: true,
            })
          }
        },
      })
    })

    sendNoteRef.current = async (text: string) => {
      // I129 — signing must not publish into a later session after teardown.
      const payload = await buildNotePayload({
        sessionTopic,
        myEdPubkeyHex,
        text,
        sign,
      })
      if (stopped || useSessionStore.getState().room !== room) return
      if (payload.text.length === 0) return
      // Append local first so the sender sees their note even if the
      // broadcast fails (matches emitAudit's ordering).
      useNotesStore.getState().append({
        fromEdPubkeyHex: myEdPubkeyHex,
        mine: true,
        text: payload.text,
        ts: payload.ts,
      })
      try {
        await noteAction.send(payload)
      } catch (err) {
        // The length, never the text: a session note is the user's own
        // private writing.
        log.error('note_broadcast.failed', {
          textLength: payload.text.length,
          err,
        })
        throw err
      }
    }
    sendImageRef.current = async (file: File) => {
      // I129 — image inspection and signing outlive gestures, so guard each await.
      validateOutgoingImage(file)
      if (!isImageMimeType(file.type)) {
        throw new SessionImageError('unsupported_type')
      }
      const blob = file.slice(0, file.size, file.type)
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const dimensions = await readImageDimensions(blob)
      if (stopped || useSessionStore.getState().room !== room) return
      const payload = await buildImagePayload({
        sessionTopic,
        myEdPubkeyHex,
        bytes,
        filename: file.name,
        mimeType: file.type,
        width: dimensions.width,
        height: dimensions.height,
        sign,
      })
      if (stopped || useSessionStore.getState().room !== room) return
      await imageAction.send(
        payload.bytes,
        undefined,
        payload.metadata as ImageMetadata
      )
      if (stopped || useSessionStore.getState().room !== room) return
      const localBlob = new Blob([payload.bytes.slice()], {
        type: payload.metadata.mime_type,
      })
      const inspection = inspectImageBytes(
        payload.bytes,
        payload.metadata.mime_type
      )
      if (!inspection) throw new SessionImageError('invalid_image')
      useNotesStore.getState().appendImage({
        fromEdPubkeyHex: myEdPubkeyHex,
        mine: true,
        blob: localBlob,
        filename: payload.metadata.filename,
        mimeType: payload.metadata.mime_type,
        width: payload.metadata.width,
        height: payload.metadata.height,
        frameCount: inspection.frameCount,
        ts: payload.metadata.ts,
      })
    }

    const dispatcher = startAiAlertDispatcher({
      room,
      sessionTopic,
      myEdPubkeyHex,
      sign,
      resolveSenderEdPubkey: (peerId) =>
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null,
      appendLocalAudit,
      emitAudit,
    })
    aiAlertDispatcherRef.current = dispatcher

    const controller = startPomodoroController({
      room,
      myEdPubkeyHex,
      selfJoinedAt: startedAt,
      getAllPeerOrdering: () => collectOrdering(myEdPubkeyHex, startedAt),
      resolveSenderEdPubkey: (peerId) =>
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null,
      onSnapshot: (snapshot) => usePomodoroStore.getState().apply(snapshot),
      onPomodoroStart: (preset) => {
        void emitAudit('pomodoro_start', { preset })
      },
      onPomodoroEnd: () => {
        void emitAudit('pomodoro_end', {})
      },
    })
    pomodoroStartRef.current = controller.start
    pomodoroStopRef.current = controller.stop

    // Sign once per stint. A broadcast while alone reaches nobody; every
    // later transport receives this exact event after its targeted hello.
    const sendJoined = async (event: AuditEvent, peerId?: string) => {
      try {
        await auditAction.send(event, peerId)
      } catch (err) {
        log.error('audit_broadcast.failed', {
          auditKind: 'joined',
          localAppendSucceeded: true,
          err,
        })
      }
    }
    const joinedEventPromise = (async () => {
      try {
        await helloHandle.ourHelloSent
      } catch {
        // Hello broadcast failures are best-effort; we still emit "joined"
        // locally so the session-log panel reflects our presence.
      }
      if (!isCurrent()) return null
      const event = await buildAuditEvent({
        sessionTopic,
        myEdPubkeyHex,
        kind: 'joined',
        detail: {},
        sign,
      })
      if (!isCurrent()) return null
      useAuditStore.getState().append(event)
      return event
    })()
    void (async () => {
      const event = await joinedEventPromise
      if (!event || !isCurrent()) return
      void sendJoined(event)
      // V2-P9 — the only producer of `topic_set` (kind+label wired in V2-P7,
      // no producer until now). Fires once per local stint, only when AI is on
      // (the required topic prompt only runs in that case), right after
      // `joined` so the report's topic timeline anchors correctly. Reads the
      // current topic after the hello await: #418 retains the logical starting
      // topic separately, and a live topic change may have happened meanwhile.
      if (
        getAiPlatformSupported() &&
        useSettingsStore.getState().values.aiFeaturesEnabled
      ) {
        const topic = useSessionStore.getState().declaredStudyTopic
        void emitAudit('topic_set', { topic })
      }
    })().catch((err: unknown) => {
      log.error('audit_join.failed', { err })
    })

    return () => {
      stopped = true
      pendingJoinedAudits.clear()
      provisionalAuthorityHellos.clear()
      stopHelloPromotionWatch()
      controller.teardown()
      helloHandle.teardown()
      dispatcher.teardown()
      useSessionStore.setState((current) =>
        current.announceLeave === announceLeave
          ? { announceLeave: null }
          : current
      )
      emitAuditRef.current = null
      appendLocalAuditRef.current = null
      pomodoroStartRef.current = null
      pomodoroStopRef.current = null
      aiAlertDispatcherRef.current = null
      sendNoteRef.current = null
      sendImageRef.current = null
    }
  }, [
    room,
    myEdPubkeyHex,
    myXPubkeyHex,
    sessionTopic,
    startedAt,
    setPeerHello,
    expectedAuthorityEdPubkeyHex,
  ])

  // V2-P5 focus-score reset: fires exactly once per session start, keyed on
  // startedAt rather than the sample-loop effect's deps. Without this split,
  // an in-session AI-features toggle flap or activeModelId change would
  // wipe the user's current score. V2-P6 also resets the alerts-UI store
  // here so stale self-warnings / alerted-peer entries don't bleed into the
  // next session. V2-P7 added the break store reset; V2-P8 adds audit +
  // pomodoro to cover the invite-while-on-report path (user clicks an
  // invite from the post-session report → new session begins without
  // ever firing the Report's Close handler).
  useEffect(() => {
    if (status !== 'active' || !startedAt) return
    resetFocusForSessionStart(isRejoin)
    useAlertsUiStore.getState().reset()
    useBreakStore.getState().reset(startedAt)
    useAuditStore.getState().reset()
    usePomodoroStore.getState().reset()
    // #47 B6 — notes are session-scoped; a new session starts with a clean
    // feed (ephemeral by design, PLAN §6).
    useNotesStore.getState().reset()
    // S2 — clear any PTT state stranded by a dropped Released event from a
    // PRIOR session so this session's first audio track never comes up live.
    usePttStore.getState().reset()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot per-session reset of the AI-runtime latch, keyed on startedAt alongside the store resets above; idempotent on re-run
    setAiRuntimeStatus('active')
    return () => {
      cancelActiveBreakTimer((handle) => window.clearTimeout(handle as number))
    }
  }, [status, startedAt, isRejoin])

  // I83 — AI on, session live, but no model to run: say so ONCE per session.
  //
  // The loop effect below returns early in this state, which means
  // `startSampleLoop` never runs and its `onStartFail('no_active_model')`
  // toast — the one surface that names this problem — can never fire. Issue
  // #92 is what that silence looks like from the outside: a full session, an
  // unscored report, and nothing anywhere saying AI sat out.
  //
  // Two distinct causes, two messages: `'ready'` with no model means the user
  // never picked one, while `'error'` means models.json itself couldn't be read
  // — nothing is wrong with their choice and the advice differs. `'loading'`
  // stays silent so a mid-hydration null never accuses a correctly configured
  // install. Keyed on startedAt so a loading → error → ready sequence still
  // toasts at most once per session rather than on every model/camera flap.
  const noModelNoticeShownFor = useRef<number | null>(null)
  useEffect(() => {
    if (status !== 'active' || !startedAt) return
    if (!aiFeaturesEnabled || activeModelId) return
    if (modelStatus !== 'ready' && modelStatus !== 'error') return
    if (noModelNoticeShownFor.current === startedAt) return
    noModelNoticeShownFor.current = startedAt
    toast.error(
      modelStatus === 'error'
        ? strings.session.errors.modelListUnreadable
        : strings.session.errors.pickModel,
      aiSettingsToastAction()
    )
  }, [status, startedAt, aiFeaturesEnabled, modelStatus, activeModelId])

  useEffect(() => {
    if (
      status !== 'active' ||
      !mirror.takeover ||
      !aiFeaturesEnabled ||
      !activeModelId
    )
      return
    const engine = startMirrorAiRuntime({
      modelId: activeModelId,
      onStartFail: (reason, detail) => {
        setAiRuntimeStatus('error')
        if (reason === 'model_unavailable') {
          toast.error(
            detail ?? strings.session.errors.pickModel,
            aiSettingsToastAction()
          )
        } else if (reason === 'model_files_missing') {
          toast.error(
            strings.session.errors.modelFilesMissing,
            aiSettingsToastAction()
          )
        } else if (detail === ERR_ENGINE_NOT_INSTALLED) {
          toast.error(
            strings.session.errors.engineNotInstalled,
            aiSettingsToastAction()
          )
        } else {
          toast.error(
            detail
              ? strings.session.errors.aiFailedToStartDetail(detail)
              : strings.session.errors.aiFailedToStart
          )
        }
      },
    })
    mirrorAiReadyRef.current = engine.ready
    return () => {
      if (mirrorAiReadyRef.current === engine.ready)
        mirrorAiReadyRef.current = null
      void engine.stop()
    }
  }, [status, sessionTopic, mirror.takeover, aiFeaturesEnabled, activeModelId])

  // V2-P5 AI sample loop: starts when AI features are on, an active model
  // exists, the session is running, and the local camera track is up.
  // Stops on any of those flipping. Topic defaults to "Studying" — V2-P9
  // replaces this with the user's required session-start input.
  useEffect(() => {
    if (getModelUnavailableReason(activeModelId)) discardPendingScreenStream()
    if (status !== 'active') return
    if (!aiFeaturesEnabled) return
    if (!activeModelId) return
    if (!localStream) return
    if (mirror.takeover && !mirror.screen) return
    // Don't relaunch into a denied state — the overlay's retry clears this.
    if (captureDenied && !mirror.takeover) return
    // I102 — the session this loop belongs to, captured once at construction.
    // `onScoreEvents` deliberately runs for a sample that resolved after
    // teardown, so reading the live store from inside it filed that check into
    // whatever session had begun since — with a timestamp inside the new
    // session's window, which is what let it blend in.
    const loopSessionTopic = useSessionStore.getState().sessionTopic
    // A new loop instance has reported nothing yet, so it must not inherit the
    // previous one's stall. `onSamplesResumed` is loop-local and fires only
    // when THAT loop had reported a stall, so without this the chip stays
    // "AI paused" forever after the user follows the stall toast's advice and
    // switches to a lighter model (which is what re-runs this effect).
    aiStalledRef.current = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the AI-runtime latch for a freshly constructed loop; idempotent on re-run
    setAiRuntimeStatus('active')
    let cancelled = false
    let handle: SampleLoopHandle | null = startSampleLoop({
      getTopic: () => useSessionStore.getState().declaredStudyTopic,
      modelId: activeModelId,
      stopSidecarOnStop: !mirror.takeover,
      acquireScreenStream:
        mirror.takeover && mirror.screen
          ? async () => mirror.screen!.clone()
          : undefined,
      countDisplays: mirror.takeover ? async () => 1 : undefined,
      getFaceTrack: () => localStreamRef.current?.getVideoTracks()[0] ?? null,
      // S3 — pause the loop while the camera is off so it never analyzes a
      // black frame; resume is seamless (no skipped ticks, loop state intact).
      // Also paused during a synced pomodoro rest phase: the app just told
      // everyone to take a break (rest notification + chime), so scoring
      // rest-window browsing as off-task contradicted its own timer. Same
      // honest semantics as camera-off — no skipped tally, no streak reset,
      // focused-time % unaffected by the rest window. A peer parking the
      // shared timer in rest to dodge scoring is friends-only-accepted
      // (PLAN §4 principle 5 — you can already disable your own AI).
      isPaused: () =>
        leaveRequestedRef.current ||
        !cameraOnRef.current ||
        usePomodoroStore.getState().phase.startsWith('rest'),
      onScoreEvents: async (events, verdict, context) => {
        // #236: record every resolved check — on-task ones included — in the
        // session's local observation journal, which the post-session write-up
        // narrates. Deliberately before the dispatcher gate below and never
        // awaited: an alert dispatcher that is missing or a teardown that has
        // already aborted must not cost the account of what happened.
        void recordSampleObservation({
          sessionId: loopSessionTopic,
          verdict,
          topic: context.topic,
          atMs: context.atMs,
        })
        // V2-P6: route every sample's emitted events through the alert
        // dispatcher (warnings → local-only badge + ai_warning audit;
        // alerts → ai_alert audit + signed broadcast + tile highlight).
        // The dispatcher is owned by the hello/audit/pomodoro effect; the
        // ref pattern matches `emitAuditRef` / `pomodoroStartRef`.
        const dispatcher = aiAlertDispatcherRef.current
        if (!dispatcher || context.signal.aborted) return
        await dispatcher.handleScoreEvents(events, context.signal)
        // The sample loop may have timed out or been torn down while the
        // dispatcher awaited storage/P2P work. Do not let that old completion
        // mutate current-session feedback after a newer sample or session end.
        if (context.signal.aborted) return
        // A2 — an uncertain sample never carries a wire severity and never
        // clears the self-warning badge: a flaky response shouldn't cancel a
        // pending warning. Only a confident judgment drives handleSeverity.
        if (!isUncertainVerdict(verdict)) {
          dispatcher.handleSeverity(verdict.severity)
        }
      },
      onStartFail: (reason, detail) => {
        if (cancelled || mirror.takeover || mirrorTakeoverRef.current) return
        if (reason === 'no_active_model') {
          // #47 B2 — the copy names "Settings → AI"; the action takes the
          // user there without leaving the session.
          toast.error(strings.session.errors.pickModel, aiSettingsToastAction())
        } else if (reason === 'model_unavailable') {
          toast.error(
            detail ?? strings.session.errors.pickModel,
            aiSettingsToastAction()
          )
        } else if (reason === 'model_files_missing') {
          toast.error(
            strings.session.errors.modelFilesMissing,
            aiSettingsToastAction()
          )
        } else if (detail === ERR_ENGINE_NOT_INSTALLED) {
          // I73 — a setup state (auto-install off, engine absent), not a
          // failure worth a raw backend string.
          toast.error(
            strings.session.errors.engineNotInstalled,
            aiSettingsToastAction()
          )
        } else {
          toast.error(
            detail
              ? strings.session.errors.aiFailedToStartDetail(detail)
              : strings.session.errors.aiFailedToStart
          )
        }
      },
      onCaptureDenied: () => {
        if (cancelled || mirror.takeover !== mirrorTakeoverRef.current) return
        if (mirror.takeover) {
          setAiRuntimeStatus((current) =>
            current === 'error' ? current : 'paused'
          )
          return
        }
        // Latched dead: surface the actionable overlay (retry re-grants +
        // resumes) rather than a dead-end toast.
        setCaptureDenied(true)
        setCaptureOverlayOpen(true)
        setAiRuntimeStatus('error')
      },
      onCaptureError: (err, fatal) => {
        if (cancelled || mirror.takeover !== mirrorTakeoverRef.current) return
        if (mirror.takeover) {
          if (fatal)
            setAiRuntimeStatus((current) =>
              current === 'error' ? current : 'paused'
            )
          return
        }
        toast.error(strings.session.errors.aiCaptureError(err.message))
        // A transient tick-time capture error (fatal === false) leaves the
        // loop running — it may recover on the next tick, so the chip
        // shouldn't flip to a dead-end "error" state. A boot()-time failure
        // (fatal === true) really did stop the sidecar; without this the
        // chip kept reading "active" while AI was silently dead underneath.
        if (fatal) setAiRuntimeStatus('error')
      },
      onSidecarErrored: (lastError) => {
        toast.error(
          lastError
            ? strings.session.errors.aiCrashedDetail(lastError)
            : strings.session.errors.aiCrashed,
          aiSettingsToastAction()
        )
        setAiRuntimeStatus('error')
      },
      onBatteryPause: (info) => {
        toast.warning(strings.session.errors.aiPausedForBattery(info.percent))
        setAiRuntimeStatus('paused')
      },
      onBatteryResume: () => {
        toast.success(strings.session.errors.aiResumed)
        // Leaving the battery pause only proves the battery recovered. If AI
        // was already stalled when the pause began, it still is.
        if (!aiStalledRef.current) setAiRuntimeStatus('active')
      },
      onThermalBackoff: () => {
        // A6 — one-shot per session; the loop fires this at most once.
        toast(strings.session.errors.aiSlowedDown)
      },
      // I82 — the loop went long enough without a single reading that the
      // session would otherwise end with an unexplained "No focus score".
      // Three surfaces, because one was never enough: the chip stops
      // claiming "AI watching", a toast names the blocker while the session
      // is still live and fixable, and a local-only audit row puts it in the
      // session log — which is what the post-session report reads.
      onSamplesStalled: (reason) => {
        aiStalledRef.current = true
        // An engine that has produced nothing for two minutes is an error,
        // not a pause — the same reading onStartFail / onCaptureError(fatal)
        // / onSidecarErrored already give. The input-absent reasons
        // (camera_missing, screen_lost, capture_failing) genuinely are a
        // pause: nothing is broken, there is just nothing to look at.
        setAiRuntimeStatus(
          AI_ENGINE_BLOCK_REASONS.has(reason) ? 'error' : 'paused'
        )
        toast.warning(
          AI_NO_READING_TOAST[reason],
          AI_ENGINE_BLOCK_REASONS.has(reason)
            ? aiSettingsToastAction()
            : undefined
        )
        void appendLocalAuditRef
          .current?.('ai_stalled', {
            reason,
            reasoning: AI_NO_READING_LOG[reason],
          })
          .catch((err: unknown) => {
            log.error('audit.ai_stalled_append_failed', { reason, err })
          })
      },
      onSamplesResumed: ({ reason, unavailableForMs }) => {
        aiStalledRef.current = false
        setAiRuntimeStatus('active')
        toast.success(strings.session.errors.aiReadingsResumed)
        void appendLocalAuditRef
          .current?.('ai_resumed', {
            reason,
            unavailable_ms: Math.round(unavailableForMs),
          })
          .catch((err: unknown) => {
            log.error('audit.ai_resumed_append_failed', { reason, err })
          })
      },
    })
    return () => {
      cancelled = true
      const local = handle
      handle = null
      void local?.stop()
    }
  }, [
    status,
    aiFeaturesEnabled,
    activeModelId,
    localStream,
    captureDenied,
    sessionTopic,
    mirror.takeover,
    mirror.screen,
  ])

  // V2-P9 gesture fix safety net — a gesture handler (TopicGateModal submit,
  // fired BEFORE this component even mounts, the AiCategory toggle, or
  // handleCaptureRetry above) may pre-acquire a long-lived screen stream
  // that the effect above never ends up consuming (e.g. the camera never
  // comes up, so `localStream` never satisfies the effect's guard). Without
  // this, that stream — and the OS recording indicator it lights — would
  // stay alive for no reason until the app quits. Bounding the leak to "at
  // most this SessionView's lifetime" is enough. Deliberately NOT also
  // discarding on mount: a pre-acquire from the TopicGateModal submit that
  // started this very session landed in the stash before SessionView
  // mounted at all, and boot() (the effect above) hasn't had a chance to
  // consume it yet — clearing here too would just race and defeat it.
  useEffect(() => {
    return () => discardPendingScreenStream()
  }, [])

  // V2-P7 — listen for cross-window events from the Ctrl+] AI dialog. The
  // dialog runs in a separate Tauri WebviewWindow (label = AI_DIALOG_
  // WINDOW_LABEL) and never touches the main window's stores directly. The
  // protocol is:
  //   - context-request → main replies with the current session snapshot
  //     (declared topic, active model id, recent audit kinds). Mirrors
  //     work the AI agent needs to build its chat-completion request.
  //   - topic-change    → main updates declaredStudyTopic + emits the
  //     broadcast `topic_change` audit row. Then re-emits context so the
  //     dialog's next submit uses the fresh value.
  //   - break-request   → main runs the rule layer in features/session/
  //     break.ts, emits the break_request (LOCAL-only) audit row, then
  //     either break_approved or break_denied (both broadcast). Replies
  //     to the dialog with the verdict; the dialog renders it.
  useEffect(() => {
    if (status !== 'active' || !room || !sessionTopic || !startedAt) return
    let cancelled = false
    // Break requests share a module FIFO so rapid dialog submits serialize.
    // Bind this effect instance to an abort signal so an old request cannot
    // acquire that FIFO after this session has ended or been replaced.
    const breakRequestsAbortController = new AbortController()
    const unlistens: Array<() => void> = []

    const buildContextSnapshot = (): AiDialogContextPayload => {
      const auditEvents = useAuditStore.getState().events
      const recentAuditKinds = auditEvents
        .slice(-8)
        .map((e) => e.kind)
        .reverse()
      return {
        sessionKey: sessionTopic.slice(0, 8),
        declaredTopic: useSessionStore.getState().declaredStudyTopic,
        modelId: useModelStore.getState().activeModelId ?? '',
        recentAuditKinds,
      }
    }

    // Register a listener with cancellation-safety: if the effect already
    // tore down by the time `listen()` resolves, we MUST call the returned
    // unlisten ourselves — pushing it into `unlistens` after the cleanup
    // ran would leak the subscription.
    const registerListener = async <T,>(
      eventName: string,
      handler: (payload: T) => void
    ): Promise<void> => {
      const off = await listen<T>(eventName, (event) => {
        if (cancelled) return
        handler(event.payload)
      })
      if (cancelled) {
        off()
        return
      }
      unlistens.push(off)
    }

    const emitToDialog = (event: string, payload: unknown): void => {
      if (cancelled || breakRequestsAbortController.signal.aborted) return
      // The dialog window may have been closed between request and
      // response; emitTo rejects in that case. Swallow the rejection so
      // it doesn't surface as an unhandled promise rejection.
      void emitTo(AI_DIALOG_WINDOW_LABEL, event, payload).catch((err) => {
        // The dialog closing between request and response is the normal
        // case, so this is debug rather than a warning nobody can act on.
        dialogLog.debug('emit.failed', { event, err })
      })
    }

    // #406: every topic source must refresh the already-open dialog, including
    // companion controls. Keep this subscription scoped to this exact stint.
    const stopTopicUpdates = useSessionStore.subscribe((next, previous) => {
      if (
        next.status === 'active' &&
        next.room === room &&
        next.sessionTopic === sessionTopic &&
        next.startedAt === startedAt &&
        next.declaredStudyTopic !== previous.declaredStudyTopic
      ) {
        emitToDialog(AI_DIALOG_CONTEXT, buildContextSnapshot())
      }
    })

    void (async () => {
      await registerListener(AI_DIALOG_CONTEXT_REQUEST, () => {
        emitToDialog(AI_DIALOG_CONTEXT, buildContextSnapshot())
      })

      await registerListener<AiDialogTopicChangePayload>(
        AI_DIALOG_TOPIC_CHANGE,
        (payload) => {
          const next = payload?.new_topic?.trim()
          if (!next) return
          const previous = useSessionStore.getState().declaredStudyTopic
          if (next === previous) return
          useSessionStore.getState().setDeclaredStudyTopic(next)
          const emit = emitAuditRef.current
          if (emit) {
            void emit('topic_change', {
              previous_topic: previous,
              new_topic: next,
            }).catch((err) => {
              dialogLog.error('topic_change_audit.failed', {
                previousTopicLength: previous.length,
                newTopicLength: next.length,
                err,
              })
            })
          }
        }
      )

      await registerListener<AiDialogBreakRequestPayload>(
        AI_DIALOG_BREAK_REQUEST,
        (payload) => {
          if (!payload?.nonce) return
          const emit = emitAuditRef.current
          const append = appendLocalAuditRef.current
          if (!emit || !append) {
            emitToDialog(AI_DIALOG_BREAK_RESPONSE, {
              nonce: payload.nonce,
              verdict: 'denied',
              reason: strings.ai.dialog.sessionNotReady,
            } satisfies BreakResponsePayload)
            return
          }
          void requestBreak(
            {
              requestedDurationSec: payload.requested_duration_sec,
              aiRecommendation: payload.ai_recommendation,
              aiReasoning: payload.ai_reasoning,
              now: Date.now(),
            },
            {
              appendLocalAudit: append,
              emitAudit: emit,
              startApprovedBreak: ({ durationSec, startedAt: at }) =>
                useBreakStore
                  .getState()
                  .startApprovedBreak({ durationSec, startedAt: at }),
              endBreak: (endedAt) => useBreakStore.getState().endBreak(endedAt),
              setTimeout: (handler, ms) => window.setTimeout(handler, ms),
              clearTimeout: (handle) => window.clearTimeout(handle as number),
              snapshot: snapshotBreakState,
              now: () => Date.now(),
              signal: breakRequestsAbortController.signal,
            }
          )
            .then((verdict) => {
              if (breakRequestsAbortController.signal.aborted) return
              const response: BreakResponsePayload =
                verdict.verdict === 'approved'
                  ? {
                      nonce: payload.nonce,
                      verdict: 'approved',
                      reason: verdict.reason,
                      duration_sec: verdict.durationSec,
                    }
                  : {
                      nonce: payload.nonce,
                      verdict: 'denied',
                      reason: verdict.reason,
                    }
              emitToDialog(AI_DIALOG_BREAK_RESPONSE, response)
            })
            .catch((err) => {
              if (breakRequestsAbortController.signal.aborted) return
              dialogLog.error('break_flow.failed', {
                fallbackVerdict: 'denied',
                err,
              })
              emitToDialog(AI_DIALOG_BREAK_RESPONSE, {
                nonce: payload.nonce,
                verdict: 'denied',
                reason:
                  err instanceof Error
                    ? err.message
                    : strings.ai.dialog.unexpectedError,
              } satisfies BreakResponsePayload)
            })
        }
      )
    })()

    return () => {
      cancelled = true
      stopTopicUpdates()
      breakRequestsAbortController.abort()
      for (const off of unlistens) off()
    }
  }, [status, room, sessionTopic, startedAt])

  const handleLeave = useCallback(() => {
    if (!sessionLeave || leaveRequestedRef.current) return
    leaveRequestedRef.current = true
    usePttStore.getState().reset()
    useSessionStore.getState().setPendingEndReason('user')
    void (async () => {
      try {
        await sessionLeave()
      } catch (err) {
        // buildLeaveHandler normally absorbs recoverable room/IPC failures and
        // still completes teardown. If an error escapes before teardown is
        // committed, release this attempt's first-writer claim before making
        // the control retryable. A competing peer-forced reason is preserved.
        const currentSession = useSessionStore.getState()
        if (currentSession.leave === sessionLeave) {
          currentSession.clearPendingEndReason('user')
        }
        leaveRequestedRef.current = false
        const message =
          err instanceof Error
            ? err.message
            : strings.session.errors.leaveFailedFallback
        toast.error(message)
      }
    })()
  }, [sessionLeave])

  // ESC-to-leave during an active session. We don't trigger on 'ended'
  // because the splash teardown is already in flight. Native-DOM listener
  // (not a Radix Dialog) so it works regardless of whether a popover is
  // open — the audit panel + footer are the focus owners 99% of the time.
  // Leaving is irreversible, so a single Esc only arms: a second Esc inside
  // ESC_LEAVE_WINDOW_MS leaves; otherwise it re-arms.
  useEffect(() => {
    if (status !== 'active') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // #47 B2 — any open modal (Radix dialogs) or the settings overlay
      // (role=dialog, intentionally not aria-modal so the custom-chrome
      // TitleBar stays AT-reachable) owns Esc. Arming leave-on-Esc
      // underneath one risks an invisible second-Esc ending the session
      // for everyone.
      if (
        e.defaultPrevented ||
        document.querySelector('[aria-modal="true"], [data-settings-overlay]')
      ) {
        escLeaveArmedAtRef.current = null
        toast.dismiss('esc-leave-hint')
        return
      }
      // Avoid stealing ESC from input fields (none today, but the AI dialog
      // window in V2-P7 might mount inside this same view).
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) {
        return
      }
      e.preventDefault()
      const now = Date.now()
      if (
        shouldLeaveOnEsc(escLeaveArmedAtRef.current, now, ESC_LEAVE_WINDOW_MS)
      ) {
        escLeaveArmedAtRef.current = null
        toast.dismiss('esc-leave-hint')
        handleLeave()
        return
      }
      escLeaveArmedAtRef.current = now
      toast(strings.session.escLeaveHint, {
        id: 'esc-leave-hint',
        duration: ESC_LEAVE_WINDOW_MS,
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [status, handleLeave])

  const handleSwapAudioDevice = useCallback(
    async (nextDeviceId: string) => {
      const stream = localStreamRef.current
      if (
        !stream ||
        audioSwapAbortRef.current ||
        audioSwapping ||
        mirrorTakeoverRef.current ||
        useSessionStore.getState().room !== room ||
        useSessionStore.getState().status !== 'active'
      )
        return
      const controller = new AbortController()
      const senderOperations = audioSenderOperationsRef.current
      audioSwapAbortRef.current = controller
      const isCurrent = () =>
        audioSwapAbortRef.current === controller &&
        !controller.signal.aborted &&
        !mirrorTakeoverRef.current &&
        !leaveRequestedRef.current &&
        localStreamRef.current === stream &&
        useSessionStore.getState().room === room &&
        useSessionStore.getState().status === 'active'
      setAudioSwapping(true)
      try {
        const newTrack = await swapAudioInput(
          nextDeviceId,
          {
            getUserMedia: (constraints) =>
              navigator.mediaDevices.getUserMedia(constraints),
            room,
            localStream: stream,
            signal: controller.signal,
            isCurrent,
            onReplaceTrack: (operation) => {
              senderOperations.add(operation)
              void operation.then(
                () => senderOperations.delete(operation),
                () => senderOperations.delete(operation)
              )
            },
          },
          () => isMicActive(usePttStore.getState())
        )
        if (!newTrack) return
        if (!isCurrent()) {
          newTrack.enabled = false
          newTrack.stop()
          return
        }
        // #47 A3 — re-attach the I42 device-loss recovery to the swapped-in
        // track: the acquire effect's 'ended' listeners only cover tracks
        // present at acquisition, so without this the exact churn the swap
        // exists for (USB/Bluetooth headset unplugged mid-session) fails
        // silently — no banner, peers keep a dead sender, PTT toggles a dead
        // track. Same live-stream guard as the acquire-time handler; after
        // teardown localStreamRef is null so a late 'ended' no-ops.
        newTrack.addEventListener('ended', () => {
          if (localStreamRef.current !== stream) return
          setMediaErrorName('NotReadableError')
        })
        setActiveAudioDeviceId(nextDeviceId)
        // #47 B4 — an explicit pick persists across sessions (the OS-default
        // id surfaced at acquisition deliberately does not).
        void useSettingsStore.getState().setAudioInputDeviceId(nextDeviceId)
      } catch (err) {
        if (!isCurrent()) return
        const message =
          err instanceof Error
            ? err.message
            : strings.session.errors.switchMicFailedFallback
        toast.error(message)
      } finally {
        if (audioSwapAbortRef.current === controller) {
          audioSwapAbortRef.current = null
          setAudioSwapping(false)
        }
      }
    },
    [audioSwapping, room]
  )

  const handleToggleCamera = useCallback(() => {
    setCameraOn((on) => !on)
  }, [])

  // #96 — stop sharing. Reached from the footer toggle, from the OS-level "Stop
  // sharing" control (the track's 'ended' event), and from session teardown.
  const stopScreenShare = useCallback(() => {
    screenRequestGenerationRef.current += 1
    const stream = screenStreamRef.current
    screenStreamRef.current = null
    setScreenStream(null)
    setExpandedVideo((cur) =>
      cur?.kind === 'screen' && cur.id === LOCAL_SCREEN_KEY ? null : cur
    )
    screenShareRef.current?.unpublish()
    if (stream) stopTracks(stream)
  }, [])

  useEffect(() => {
    if (!mirror.takeover) return
    let cancelled = false
    let stream: MediaStream | null = null
    queueMicrotask(() => {
      if (cancelled) return
      stopScreenShare()
      const source = mirror.screen
      if (!mirrorSharing || !source) return
      stream = source.clone()
      screenStreamRef.current = stream
      setScreenStream(stream)
      screenShareRef.current?.publish(stream)
    })
    return () => {
      cancelled = true
      if (stream && screenStreamRef.current === stream) stopScreenShare()
    }
  }, [mirror.takeover, mirror.screen, mirrorSharing, stopScreenShare])

  useEffect(() => {
    if (!mirror.takeover) return
    discardPendingScreenStream()
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      setCaptureDenied(false)
      setCaptureOverlayOpen(false)
    })
    return () => {
      cancelled = true
    }
  }, [mirror.takeover])

  const handleToggleScreenShare = useCallback(() => {
    if (mirror.takeover) {
      setMirrorSharing((current) => !current)
      return
    }
    if (screenStreamRef.current) {
      stopScreenShare()
      toast(strings.session.screenShare.stoppedToast)
      return
    }
    const controller = screenShareRef.current
    if (!controller) return
    const generation = ++screenRequestGenerationRef.current
    const isCurrentRequest = () =>
      generation === screenRequestGenerationRef.current &&
      !mirrorTakeoverRef.current &&
      screenShareRef.current === controller
    // getDisplayMedia has to run inside the live user activation of this click
    // on both WebView2 and WKWebView (the V2-P9 gesture constraint), so it is
    // called here with nothing awaited in front of it.
    void requestScreenShareStream()
      .then((stream) => {
        if (!isCurrentRequest()) {
          stopTracks(stream)
          return
        }
        // The OS "Stop sharing" affordance ends the track without telling us
        // anything else; without this the tile would freeze and peers would
        // keep a dead sender.
        for (const track of stream.getTracks()) {
          track.addEventListener('ended', () => {
            if (screenStreamRef.current !== stream) return
            stopScreenShare()
          })
        }
        screenStreamRef.current = stream
        setScreenStream(stream)
        controller.publish(stream)
        toast.success(strings.session.screenShare.startedToast)
      })
      .catch((err: unknown) => {
        if (!isCurrentRequest()) return
        if (err instanceof EntireScreenShareRequiredError) {
          toast.error(
            err.displaySurface === undefined
              ? strings.session.screenShare.entireScreenUnverifiedToast
              : strings.session.screenShare.entireScreenRequiredToast
          )
          return
        }
        // Dismissing the picker and a system-level screen-recording block both
        // reject with NotAllowedError and cannot be told apart, so the copy
        // covers either and this stays a neutral toast rather than an error.
        const name =
          typeof err === 'object' && err !== null && 'name' in err
            ? String((err as { name: unknown }).name)
            : ''
        if (mediaErrorKind(name) !== 'denied') {
          toast.error(strings.session.screenShare.failedToast)
          return
        }
        toast(
          strings.session.screenShare.blockedToast,
          isMacLikePlatform()
            ? {
                action: {
                  label: strings.session.screenShare.openSettingsCta,
                  onClick: () => {
                    void invoke('system_open_screen_capture_settings').catch(
                      () => {}
                    )
                  },
                },
              }
            : undefined
        )
      })
  }, [stopScreenShare, mirror.takeover])

  const handleSelectOutputDevice = useCallback((deviceId: string) => {
    setActiveOutputDeviceId(deviceId)
    // #47 B4 — headset users shouldn't re-pick every session.
    void useSettingsStore.getState().setAudioOutputDeviceId(deviceId)
  }, [])

  // #47 B4 — persist per-friend volume keyed by the signed-hello ed_pubkey
  // binding (peerIds are per-session). Trailing debounce so a slider drag
  // doesn't write settings.json per tick; the in-memory value updates
  // immediately.
  const volumePersistTimersRef = useRef<Record<string, number>>({})
  const handlePeerVolumeChange = useCallback(
    (peerId: string, volume: number) => {
      setPeerVolumes((cur) => ({ ...cur, [peerId]: volume }))
      const edPubkeyHex =
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null
      if (!edPubkeyHex) return
      const timers = volumePersistTimersRef.current
      clearTimeout(timers[edPubkeyHex])
      timers[edPubkeyHex] = setTimeout(() => {
        void useSettingsStore.getState().setPeerVolume(edPubkeyHex, volume)
      }, 500) as unknown as number
    },
    []
  )

  // #47 B6 — panel callbacks. Send goes through the effect-owned wire ref;
  // names resolve exactly like the audit panel's (self label for mine,
  // cumulative seenPeerNames for peers so a departed peer keeps their name).
  const handleSendNote = useCallback((text: string) => {
    void sendNoteRef
      .current?.(text)
      .catch(() => toast.error(strings.mirror.messageSendFailed))
  }, [])
  const handleSendImage = useCallback((file: File) => {
    void sendImageRef.current?.(file).catch((error: unknown) => {
      const copy = strings.session.images
      if (error instanceof SessionImageError) {
        const message =
          error.code === 'unsupported_type'
            ? copy.unsupportedType
            : error.code === 'too_large'
              ? copy.tooLarge
              : copy.invalidImage
        toast.error(message)
        return
      }
      toast.error(copy.sendFailed)
    })
  }, [])
  const resolveNoteName = useCallback(
    (note: SessionNote | SessionImage) => {
      if (note.mine) {
        return (
          useIdentityStore.getState().identity?.display_name?.trim() ||
          strings.session.selfFallback
        )
      }
      return (
        seenPeerNames[note.fromEdPubkeyHex] ??
        strings.session.peerFallback(note.fromEdPubkeyHex)
      )
    },
    [seenPeerNames]
  )

  const handleStartPomodoro = useCallback((args: PomodoroStartArgs) => {
    pomodoroStartRef.current?.(args)
  }, [])
  const handleStopPomodoro = useCallback(() => {
    pomodoroStopRef.current?.()
  }, [])

  // Native global shortcuts remain the fastest path on macOS/Windows/X11.
  // Wayland intentionally prevents an X11 client from grabbing keys while a
  // native client owns focus, so every session also exposes this press/release
  // control. Pointer capture guarantees a release even when the pointer moves
  // off the button; blur/cancel/lost-capture are independent stuck-mic guards.
  // #226 — the button has two press triggers and five release triggers, and a
  // hold that ended on `blur` or a lost pointer capture looks identical to a
  // normal release from the store alone. Naming the trigger is the whole
  // answer to "why did my hold end".
  const pressHoldToTalk = useCallback((trigger: string) => {
    const before = usePttStore.getState()
    pttLog.debug('button.intent', {
      action: 'press',
      trigger,
      storeActiveBefore: before.active,
      awaitingReleaseBefore: before.awaitingRelease,
      heldSourcesBefore: before.heldSources,
    })
    withPttButtonMutation(() => usePttStore.getState().press('session-button'))
  }, [])
  const releaseHoldToTalk = useCallback((trigger: string) => {
    const before = usePttStore.getState()
    pttLog.debug('button.intent', {
      action: 'release',
      trigger,
      storeActiveBefore: before.active,
      awaitingReleaseBefore: before.awaitingRelease,
      heldSourcesBefore: before.heldSources,
    })
    withPttButtonMutation(() =>
      usePttStore.getState().release('session-button')
    )
  }, [])

  // "Try again" — clear the error and bump the nonce so the acquisition
  // effect (keyed on [room, mediaRetryNonce]) re-runs getUserMedia.
  // I83 — a camera/mic retry re-acquires `localStream`, which is in the
  // sample-loop effect's deps, so the loop tears down and boot()s again. That
  // second boot() reaches getDisplayMedia with an empty gesture stash and, on
  // WebView2, is refused outright — recovering the camera would silently cost
  // the user AI for the rest of the session. This click is a real gesture;
  // spend it on a screen pre-acquire too, under the same AI-is-actually-running
  // condition the loop effect uses.
  const handleMediaRetry = useCallback(() => {
    if (mirror.takeover) return
    if (
      aiFeaturesEnabled &&
      activeModelId &&
      !getModelUnavailableReason(activeModelId) &&
      !captureDenied
    ) {
      void preacquireScreenStream()
    }
    setMediaErrorName(null)
    setMediaRetryNonce((n) => n + 1)
  }, [aiFeaturesEnabled, activeModelId, captureDenied, mirror.takeover])

  // Only offered for the permission-denied case. Jumps to the OS camera
  // privacy pane via the same Rust opener the onboarding step uses. macOS is
  // the only target with a stable deep link, matching PermissionsStep.
  const handleOpenMediaSettings = useCallback(() => {
    void (async () => {
      try {
        await invoke('system_open_camera_settings')
      } catch {
        toast.error(strings.onboarding.permissions.openSettingsErrorFallback)
      }
    })()
  }, [])

  // V2-P5 carry-forward: re-grant + resume after a mid-session screen-capture
  // denial. The overlay closes itself before calling this; on success we
  // reset the focus score (the dead loop's last samples shouldn't count) and
  // clear the latch, which is in the sample-loop effect deps so it remounts.
  //
  // V2-P9 gesture fix — this click is the gesture: pre-acquire (stash for
  // boot() to consume) rather than seed-and-release-then-let-boot()-
  // reacquire, which would be a second getDisplayMedia() call with no
  // gesture left to satisfy it. Whatever the outcome (grant or another
  // denial), the effect re-run below drives boot() to consume it, and
  // boot()'s existing onCaptureDenied/onCaptureError handling takes it from
  // there — no need to duplicate that branching here.
  const handleCaptureRetry = useCallback(() => {
    if (
      mirror.takeover ||
      !getAiPlatformSupported() ||
      !aiFeaturesEnabled ||
      !activeModelId ||
      getModelUnavailableReason(activeModelId)
    )
      return
    void preacquireScreenStream()
    useFocusStore.getState().reset()
    setCaptureDenied(false)
    setAiRuntimeStatus('active')
  }, [mirror.takeover, aiFeaturesEnabled, activeModelId])

  const auditEntries = useMemo(
    () => mapAuditEntries(auditEvents, identity, peers, seenPeerNames),
    [auditEvents, identity, peers, seenPeerNames]
  )

  const myEdPubkey = identity?.ed_pubkey_hex ?? null
  // Per-tile state computation. Always defer to the VideoTile fallback
  // (`stream ? 'online' : 'offline'`) when there's no positive UI signal
  // — passing 'focused' while the stream is still null (or AI off) would
  // claim an "on task" verdict that doesn't exist yet. Order matches the
  // V2-P5 spec: alerted > warning > focused, with focused only when AI
  // is on AND we have a stream.
  const selfTileState: FocusState | undefined = !localStream
    ? undefined
    : myEdPubkey && myEdPubkey in alertedPeers
      ? 'alerted'
      : selfWarning
        ? 'warning'
        : aiFeaturesEnabled
          ? 'focused'
          : undefined
  const selfAlertReasoning = myEdPubkey
    ? (alertedPeers[myEdPubkey]?.reasoning ?? undefined)
    : undefined

  // The off-check wins over the runtime status so a stale 'error'/'paused'
  // from a prior loop never lies once AI is disabled, the model is cleared,
  // or the camera track drops. Otherwise the runtime state (set by the
  // sample-loop callbacks) is the truth for the running loop.
  //
  // I83 — the decision moved to `deriveAiChipStatus` (pure, unit-tested) to add
  // the 'unconfigured' case: AI on with no model used to read "AI off", which is
  // the one reading that sends a user to the wrong setting.
  const aiChipInputs = {
    aiFeaturesEnabled,
    activeModelId,
    modelStatus,
    hasLocalStream: Boolean(localStream),
    runtimeStatus: getModelUnavailableReason(activeModelId)
      ? ('error' as const)
      : aiRuntimeStatus,
  }
  const aiChipStatus: AiStatus = mirror.takeover
    ? deriveMirrorAiChipStatus({
        ...aiChipInputs,
        hasScreen: mirror.screen !== null,
        cameraOn,
      })
    : deriveAiChipStatus(aiChipInputs)

  const mirrorAbortRef = useRef<AbortController | null>(null)
  const mirrorAiPendingRef = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    mirrorAbortRef.current = controller
    mirrorAiPendingRef.current = false
    return () => {
      controller.abort()
      if (mirrorAbortRef.current === controller) mirrorAbortRef.current = null
    }
  }, [room, activeModelId, aiFeaturesEnabled, mirror.takeover])

  useEffect(() => {
    mirrorControlRef.current = (control) => {
      if (useSessionStore.getState().room !== room || status !== 'active')
        return false
      if (
        leaveRequestedRef.current &&
        !(
          (control.type === 'ptt' && !control.active) ||
          (control.type === 'microphone' && control.muted)
        )
      )
        return false
      setMirrorControlError(null)
      let ownsAiRequest = false
      const requestController = mirrorAbortRef.current
      const run = async () => {
        switch (control.type) {
          case 'ptt':
            if (control.active)
              usePttStore.getState().press('browser-companion')
            else usePttStore.getState().release('browser-companion')
            return
          case 'microphone': {
            const generation = mirror.config?.generation
            if (!control.muted && !generation) return
            mirrorMicrophoneGenerationRef.current = control.muted
              ? null
              : (generation ?? null)
            const state = usePttStore.getState()
            if (state.hotMic === control.muted) state.toggleHotMic()
            return
          }
          case 'camera':
            setCameraOn(control.on)
            return
          case 'screen_sharing':
            setMirrorSharing(control.sharing)
            return
          case 'note':
            await sendNoteRef.current?.(control.text)
            return
          case 'direct_message':
            await mirrorChatControlsRef.current?.sendDirectMessage(
              control.recipient,
              control.text
            )
            return
          case 'ai_message':
            await mirrorChatControlsRef.current?.sendAi(control.text)
            return
          case 'image': {
            const bytes = base64ToBytes(control.data)
            if (bytes.byteLength > 5 * 1024 * 1024) return
            await sendImageRef.current?.(
              new File([bytes], control.filename, { type: control.mimeType })
            )
            return
          }
          case 'pomodoro_start':
            pomodoroStartRef.current?.(control.args)
            return
          case 'pomodoro_stop':
            pomodoroStopRef.current?.()
            return
          case 'dismiss_warning':
            clearSelfWarning()
            return
          case 'dismiss_error':
            return
          case 'leave':
            handleLeave()
            return
          case 'invite': {
            if (!isHost) return false
            const friend = friends.find(
              (candidate) =>
                candidate.ed_pubkey_hex.toLowerCase() === control.edPubkeyHex
            )
            if (!friend || !onInviteFriend || !(await onInviteFriend(friend)))
              throw new Error(strings.mirror.inviteFailed)
            return true
          }
          case 'ai_enabled':
            if (control.enabled) {
              const modelState = useModelStore.getState()
              const readiness = getAiEnableReadiness(modelState)
              if (
                readiness !== 'ready' &&
                !(readiness === 'unbenchmarked' && control.consent)
              )
                return
            }
            await useSettingsStore
              .getState()
              .setAiFeaturesEnabled(control.enabled)
            return
          case 'topic': {
            const previous = useSessionStore.getState().declaredStudyTopic
            if (previous === control.topic) return
            useSessionStore.getState().setDeclaredStudyTopic(control.topic)
            await emitAuditRef.current?.('topic_change', {
              previous_topic: previous,
              new_topic: control.topic,
            })
            return
          }
          case 'break':
          case 'ai_action': {
            const signal = mirrorAbortRef.current?.signal
            if (!signal || signal.aborted || mirrorAiPendingRef.current) return
            const model = useModelStore.getState().activeModelId
            if (
              control.type === 'ai_action' &&
              (!model || !aiFeaturesEnabled || getModelUnavailableReason(model))
            )
              return
            mirrorAiPendingRef.current = true
            ownsAiRequest = true
            setMirrorAiAction({ pending: true, text: '', tone: 'neutral' })
            if (control.type === 'ai_action') {
              const ready = mirrorAiReadyRef.current
              if (!ready || !(await ready))
                throw new AiAgentError(
                  'sidecar_unavailable',
                  strings.session.chat.aiUnavailable
                )
              if (signal.aborted) return
            }
            const reply =
              control.type === 'ai_action'
                ? await handleUserText({
                    text: control.text,
                    declaredTopic:
                      useSessionStore.getState().declaredStudyTopic,
                    modelId: model!,
                    recentAuditKinds: useAuditStore
                      .getState()
                      .events.slice(-8)
                      .map((event) => event.kind),
                    signal,
                  })
                : null
            if (signal.aborted) return
            if (reply?.intent === 'topic_change') {
              const previous = useSessionStore.getState().declaredStudyTopic
              useSessionStore
                .getState()
                .setDeclaredStudyTopic(reply.payload.new_topic)
              await emitAuditRef.current?.(
                'topic_change',
                {
                  previous_topic: previous,
                  new_topic: reply.payload.new_topic,
                },
                { signal }
              )
            }
            if (control.type === 'break' || reply?.intent === 'break_request') {
              const append = appendLocalAuditRef.current
              const emit = emitAuditRef.current
              if (!append || !emit) return
              const verdict = await requestBreak(
                {
                  requestedDurationSec:
                    control.type === 'break'
                      ? control.durationSec
                      : reply!.intent === 'break_request'
                        ? reply!.payload.duration_sec
                        : 300,
                  aiRecommendation:
                    reply?.intent === 'break_request'
                      ? reply.payload.recommendation
                      : 'approve',
                  aiReasoning:
                    reply?.intent === 'break_request'
                      ? reply.payload.reasoning
                      : '',
                  now: Date.now(),
                },
                {
                  appendLocalAudit: append,
                  emitAudit: emit,
                  startApprovedBreak: (args) =>
                    useBreakStore.getState().startApprovedBreak(args),
                  endBreak: (at) => useBreakStore.getState().endBreak(at),
                  setTimeout: (handler, ms) => window.setTimeout(handler, ms),
                  clearTimeout: (handle) =>
                    window.clearTimeout(handle as number),
                  snapshot: snapshotBreakState,
                  now: Date.now,
                  signal,
                }
              )
              if (!signal.aborted) {
                setMirrorAiAction({
                  pending: false,
                  text: verdict.reason,
                  tone: verdict.verdict === 'approved' ? 'approved' : 'denied',
                })
                notifyCurrentMirror({
                  title: strings.notifications.aiReply.title,
                  body: strings.notifications.aiReply.body(verdict.reason),
                  onlyWhenHidden: true,
                })
              }
              return
            }
            if (!signal.aborted) {
              setMirrorAiAction({
                pending: false,
                text: reply?.reply_text ?? '',
                tone: 'neutral',
              })
              if (reply?.reply_text)
                notifyCurrentMirror({
                  title: strings.notifications.aiReply.title,
                  body: strings.notifications.aiReply.body(reply.reply_text),
                  onlyWhenHidden: true,
                })
            }
            return
          }
        }
      }
      return run()
        .catch((error: unknown) => {
          if (
            mirrorAbortRef.current !== requestController ||
            requestController?.signal.aborted
          )
            return false
          if (!ownsAiRequest) {
            setMirrorControlError(
              control.type === 'image'
                ? strings.mirror.imageSendFailed
                : control.type === 'note' || control.type === 'direct_message'
                  ? strings.mirror.messageSendFailed
                  : control.type === 'invite'
                    ? strings.mirror.inviteFailed
                    : strings.mirror.controlFailed
            )
            return false
          }
          setMirrorAiAction({
            pending: false,
            text:
              error instanceof AiAgentError &&
              error.code === 'sidecar_unavailable'
                ? strings.session.chat.aiUnavailable
                : strings.session.chat.aiFailed,
            tone: 'denied',
          })
          return false
        })
        .finally(() => {
          if (ownsAiRequest && mirrorAbortRef.current === requestController) {
            mirrorAiPendingRef.current = false
            if (!requestController?.signal.aborted)
              setMirrorAiAction((current) =>
                current?.pending ? { ...current, pending: false } : current
              )
          }
        })
    }
  }, [
    aiFeaturesEnabled,
    clearSelfWarning,
    friends,
    handleLeave,
    isHost,
    mirror.config?.generation,
    onInviteFriend,
    room,
    status,
  ])

  const mirrorImageCacheRef = useRef(new Map<string, Promise<MirrorImage>>())
  const mirrorPublishRevisionRef = useRef(0)
  const [mirrorElapsedMs, setMirrorElapsedMs] = useState(0)
  useEffect(() => {
    if (!mirror.config) return
    const update = () => {
      setMirrorElapsedMs(
        startedAt === null
          ? 0
          : Math.max(
              0,
              Math.min(
                Date.now() - startedAt,
                startedAtMono === null
                  ? Infinity
                  : performance.now() - startedAtMono
              )
            )
      )
    }
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [startedAt, startedAtMono, mirror.config])

  const publishMirrorSnapshot = mirror.publish
  const setMirrorStreams = mirror.setStreams
  useEffect(() => {
    if (!mirror.config || !sessionTopic || !identity || startedAt === null) {
      mirrorPublishRevisionRef.current += 1
      return
    }
    const revision = ++mirrorPublishRevisionRef.current
    const mirrorSessionId = mirror.config.generation
    const cache = mirrorImageCacheRef.current
    const ids = new Set(sessionImages.map((image) => image.id))
    for (const key of cache.keys()) if (!ids.has(key)) cache.delete(key)
    const images = sessionImages.map((image) => {
      let pending = cache.get(image.id)
      if (!pending) {
        pending = blobToBase64(image.blob).then((data) => ({
          id: image.id,
          fromEdPubkeyHex: image.fromEdPubkeyHex,
          mine: image.mine,
          filename: image.filename,
          mimeType: image.mimeType,
          width: image.width,
          height: image.height,
          frameCount: image.frameCount,
          ts: image.ts,
          data,
        }))
        cache.set(image.id, pending)
      }
      return pending
    })
    const snapshotPeers = Object.values(peers)
    const tiles: MirrorSessionSnapshot['tiles'] = [
      {
        key: 'self:camera',
        peerId: null,
        name: identity.display_name || strings.session.selfFallback,
        local: true,
        variant: 'camera',
        state: selfTileState,
        ptt: pttActive,
        cameraOff: !cameraOn,
        alertReasoning: selfAlertReasoning,
      },
    ]
    if (screenStream)
      tiles.push({
        key: 'self:screen',
        peerId: null,
        name: strings.session.screenShare.selfTileName,
        local: true,
        variant: 'screen',
        ptt: false,
        cameraOff: false,
      })
    for (const peer of snapshotPeers) {
      const stream = remoteStreams[peer.peerId]
      const alert = peer.edPubkeyHex
        ? alertedPeers[peer.edPubkeyHex]
        : undefined
      tiles.push({
        key: `${peer.peerId}:camera`,
        peerId: peer.peerId,
        name: peer.displayName ?? peerLabel(peer.peerId),
        local: false,
        variant: 'camera',
        ptt: peerPtt[peer.peerId] ?? false,
        cameraOff: peerCameraOff[peer.peerId] ?? false,
        companionSetup: peerCompanionSetup[peer.peerId] ?? false,
        state: peer.reconnecting
          ? 'reconnecting'
          : stream && alert
            ? 'alerted'
            : connectionFocusState(peerConnState[peer.peerId], stream),
        alertReasoning: alert?.reasoning,
      })
      if (peerScreenStreams[peer.peerId])
        tiles.push({
          key: `${peer.peerId}:screen`,
          peerId: peer.peerId,
          name: strings.session.screenShare.peerTileName(
            peer.displayName ?? peerLabel(peer.peerId)
          ),
          local: false,
          variant: 'screen',
          ptt: false,
          cameraOff: false,
        })
    }
    const broadcasterName = pomodoroSnapshot.iAmBroadcaster
      ? strings.session.broadcasterSelf
      : (snapshotPeers.find(
          (peer) => peer.edPubkeyHex === pomodoroSnapshot.broadcasterEdPubkey
        )?.displayName ?? null)
    void Promise.all(images)
      .then((imageSnapshots) => {
        if (
          revision !== mirrorPublishRevisionRef.current ||
          useSessionStore.getState().room !== room
        )
          return
        publishMirrorSnapshot({
          version: 1,
          countdowns: {
            pomodoroMs:
              pomodoroSnapshot.endsAtMono === null
                ? null
                : Math.max(0, pomodoroSnapshot.endsAtMono - performance.now()),
            breakMs:
              !onBreak || useBreakStore.getState().breakEndsAtMono === null
                ? null
                : Math.max(
                    0,
                    useBreakStore.getState().breakEndsAtMono! -
                      performance.now()
                  ),
          },
          sessionId: mirrorSessionId,
          status: status === 'active' ? 'active' : 'ended',
          self: {
            edPubkeyHex: identity.ed_pubkey_hex,
            displayName: identity.display_name,
          },
          startedAt,
          elapsedMs: mirrorElapsedMs,
          declaredTopic: useSessionStore.getState().declaredStudyTopic,
          aiEnabled: aiFeaturesEnabled,
          aiAvailable:
            aiFeaturesEnabled &&
            activeModelId !== null &&
            !getModelUnavailableReason(activeModelId),
          aiEnableNeedsConsent:
            getAiEnableReadiness(useModelStore.getState()) === 'unbenchmarked',
          aiStatus: aiChipStatus,
          aiAction: mirrorAiAction,
          controlError: mirrorControlError,
          peers,
          names: seenPeerNames,
          tiles,
          hadAnyPeer,
          cameraOn,
          pttActive,
          pttFriendsAccelerator,
          screenSharing: mirror.takeover
            ? mirrorSharing
            : screenStream !== null,
          audit: auditEntries,
          notes: [...sessionNotes],
          images: imageSnapshots,
          chat: activeMirrorChat(mirrorChat, peers),
          pomodoro: {
            phase: pomodoroSnapshot.phase,
            preset: pomodoroSnapshot.preset,
            endsAt: pomodoroSnapshot.endsAt,
            iAmBroadcaster: pomodoroSnapshot.iAmBroadcaster,
            broadcasterName,
          },
          warning: selfWarning ? { reasoning: selfWarning.reasoning } : null,
          breakEndsAt: onBreak ? breakEndsAt : null,
          canInvite: isHost && onInviteFriend !== undefined,
          sessionFull: snapshotPeers.length >= MAX_REMOTE_PEERS,
          friends,
          onlineFriends: friends
            .filter(
              (friend) => presence && isOnline(presence, friend.ed_pubkey_hex)
            )
            .map((friend) => friend.ed_pubkey_hex),
        })
      })
      .catch(() => log.warn('mirror.snapshot_image_failed'))
    const streams: Record<string, MediaStream> = {}
    for (const [key, stream] of Object.entries(remoteStreams))
      streams[`${key}:camera`] = stream
    for (const [key, stream] of Object.entries(peerScreenStreams))
      streams[`${key}:screen`] = stream
    setMirrorStreams(streams)
  }, [
    sessionTopic,
    status,
    room,
    identity,
    startedAt,
    peers,
    seenPeerNames,
    selfTileState,
    pttActive,
    pttFriendsAccelerator,
    cameraOn,
    selfAlertReasoning,
    screenStream,
    remoteStreams,
    peerScreenStreams,
    alertedPeers,
    peerPtt,
    peerCameraOff,
    peerCompanionSetup,
    peerConnState,
    aiFeaturesEnabled,
    activeModelId,
    aiChipStatus,
    mirror.takeover,
    mirror.screen,
    mirrorSharing,
    mirrorAiAction,
    mirrorControlError,
    auditEntries,
    sessionNotes,
    sessionImages,
    mirrorChat,
    pomodoroSnapshot,
    selfWarning,
    onBreak,
    breakEndsAt,
    hadAnyPeer,
    isHost,
    onInviteFriend,
    friends,
    presence,
    publishMirrorSnapshot,
    setMirrorStreams,
    mirrorElapsedMs,
    mirror.config,
  ])

  if (!room) return null

  const peerEntries = Object.values(peers)
  // #47 A2 — the invite affordance renders only for the host (a guest's
  // invite would throw InviteWhileGuestError) and only when Home injected
  // presence + a sender. Friends already in the session are filtered by
  // their signed-hello ed_pubkey binding; the picker shows the full-session
  // notice once the live remote-peer count hits the host-enforced cap.
  const canInvite = isHost && onInviteFriend !== undefined
  const inSessionEdPubkeys = new Set(
    peerEntries.flatMap((p) => (p.edPubkeyHex ? [p.edPubkeyHex] : []))
  )
  const sessionFull = peerEntries.length >= MAX_REMOTE_PEERS
  const presenceCheck = (edPubkeyHex: string) =>
    presence !== undefined && isOnline(presence, edPubkeyHex)
  const youName = identity?.display_name?.trim() || strings.session.selfFallback
  const sessionTitle =
    declaredStudyTopic === DEFAULT_DECLARED_STUDY_TOPIC
      ? strings.app.sessionSrHeading
      : declaredStudyTopic
  // Radix keeps the dialog mounted through its close animation, so this still
  // renders for a frame after the key clears — hence the null branch, without
  // which the title would flip to a mangled peer label on the way out.
  const expandedVideoPeerName = expandedVideo
    ? (peerEntries.find((p) => p.peerId === expandedVideo.id)?.displayName ??
      peerLabel(expandedVideo.id))
    : ''
  const expandedVideoName =
    expandedVideo === null
      ? ''
      : expandedVideo.kind === 'camera'
        ? expandedVideoPeerName
        : expandedVideo.id === LOCAL_SCREEN_KEY
          ? strings.session.screenShare.selfTileName
          : strings.session.screenShare.peerTileName(expandedVideoPeerName)
  const broadcasterName = pomodoroSnapshot.iAmBroadcaster
    ? strings.session.broadcasterSelf
    : pomodoroSnapshot.broadcasterEdPubkey
      ? (peerEntries.find(
          (p) => p.edPubkeyHex === pomodoroSnapshot.broadcasterEdPubkey
        )?.displayName ?? null)
      : null

  return (
    <main
      // #95 — `h-full`, not `min-h-full`: the session view is a fixed cockpit,
      // not a document that scrolls. Pinning it to the window is what leaves
      // the video column a definite height to hand VideoGrid, which sizes the
      // tiles to fill it. The grid scrolls internally if the tiles ever can't.
      className="flex h-full flex-col bg-bg-base text-text-secondary"
      aria-label={strings.session.mainAriaLabel}
    >
      {/* V3-P7 — Visually-hidden top-level heading so SR users have a clean
          one-h1-per-route anchor. The bar shows the topic when there is one,
          which is a value and not the page title. */}
      <h1 className="sr-only">{strings.app.sessionSrHeading}</h1>
      {/* The header, the footer and the side panel are one bar around the
          video (DESIGN-SYSTEM.md §8.3): the same fill, and no frames or lines
          of their own. */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-6 bg-bg-side px-5">
        <span
          className="truncate text-xl font-bold tracking-tight text-text-primary"
          title={sessionTitle}
        >
          {sessionTitle}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {onOpenSettings ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenSettings()}
              aria-haspopup="dialog"
              aria-label={strings.settings.openAriaLabel}
            >
              <Settings2Icon /> {strings.session.header.settings}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMirrorOpen(true)}
            aria-haspopup="dialog"
            aria-label={strings.mirror.open}
          >
            <LaptopIcon /> {strings.mirror.open}
          </Button>
          {canInvite ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setInviteOpen(true)}
              aria-haspopup="dialog"
              aria-label={strings.session.invite.ctaAriaLabel}
            >
              <UserPlusIcon /> {strings.session.invite.cta}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={handleLeave}
            aria-keyshortcuts="Escape"
            className="ml-2"
          >
            {strings.session.leaveCta}
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col p-5">
          {mediaErrorName !== null ? (
            <MediaErrorBanner
              className="shrink-0"
              errorName={mediaErrorName}
              onRetry={handleMediaRetry}
              onOpenSettings={
                mediaErrorKind(mediaErrorName) === 'denied' &&
                isMacLikePlatform()
                  ? handleOpenMediaSettings
                  : undefined
              }
            />
          ) : null}
          <VideoGrid className="min-h-0 flex-1">
            <VideoTile
              key="local"
              name={youName}
              stream={localStream}
              ptt={pttActive}
              isLocal
              cameraOff={!cameraOn}
              state={selfTileState}
              alertReasoning={selfAlertReasoning}
            />
            {screenStream ? (
              <VideoTile
                key="local-screen"
                name={strings.session.screenShare.selfTileName}
                stream={screenStream}
                variant="screen"
                isLocal
                onExpand={() =>
                  setExpandedVideo({ kind: 'screen', id: LOCAL_SCREEN_KEY })
                }
              />
            ) : null}
            {peerEntries.length === 0 ? (
              <WaitingTile
                key="waiting"
                variant={hadAnyPeer ? 'solo' : 'invite'}
              />
            ) : null}
            {peerEntries.flatMap((peer) => {
              const peerStream = remoteStreams[peer.peerId] ?? null
              const peerAlert = peer.edPubkeyHex
                ? alertedPeers[peer.edPubkeyHex]
                : undefined
              // Peer state precedence: an off-task alert (broadcast over the
              // always-wired data channel, regardless of OUR aiFeaturesEnabled)
              // wins while the peer's media is up. Otherwise F4 surfaces the
              // WebRTC transport state — 'connecting' while ICE is mid-
              // handshake or after a transient 'disconnected', 'failed' only on
              // a terminally dead connection — so a peer with no tracks yet no
              // longer reads as a frozen offline tile.
              // #264 takes precedence over both: while the lifecycle holds a
              // dropped peer's place there is no transport left to report on,
              // and the tile must say so rather than read as a plain offline
              // friend who walked away.
              const peerState: FocusState | undefined = peer.reconnecting
                ? 'reconnecting'
                : peerStream && peerAlert
                  ? 'alerted'
                  : connectionFocusState(peerConnState[peer.peerId], peerStream)
              const peerName = peer.displayName ?? peerLabel(peer.peerId)
              // #96 — an array (not a fragment) so VideoGrid's Children.count
              // still sees one entry per tile and picks the right column count.
              const tiles = [
                <VideoTile
                  key={peer.peerId}
                  name={peerName}
                  stream={peerStream}
                  onExpand={() =>
                    setExpandedVideo({ kind: 'camera', id: peer.peerId })
                  }
                  mutePlayback={mirror.takeover}
                  ptt={peerPtt[peer.peerId] ?? false}
                  cameraOff={peerCameraOff[peer.peerId] ?? false}
                  companionSetup={peerCompanionSetup[peer.peerId] ?? false}
                  state={peerState}
                  alertReasoning={peerAlert?.reasoning}
                  sinkId={activeOutputDeviceId ?? undefined}
                  volume={
                    peerVolumes[peer.peerId] ??
                    (peer.edPubkeyHex
                      ? persistedPeerVolumes[peer.edPubkeyHex]
                      : undefined) ??
                    DEFAULT_PEER_VOLUME
                  }
                  onVolumeChange={(v) => handlePeerVolumeChange(peer.peerId, v)}
                />,
              ]
              const peerScreen = peerScreenStreams[peer.peerId]
              if (peerScreen) {
                tiles.push(
                  <VideoTile
                    key={`${peer.peerId}-screen`}
                    name={strings.session.screenShare.peerTileName(peerName)}
                    stream={peerScreen}
                    variant="screen"
                    onExpand={() =>
                      setExpandedVideo({ kind: 'screen', id: peer.peerId })
                    }
                  />
                )
              }
              return tiles
            })}
          </VideoGrid>
        </div>
        <div
          className="flex min-h-0 shrink-0 flex-col bg-bg-side"
          style={{ width: tokens.sizes.auditPanelWidth }}
        >
          <AuditLogPanel
            events={auditEntries}
            className="h-auto min-h-0 flex-1"
          />
          {/* The two pop-ups sit in the layout, not over it, so they never
              cover a tile, the chat or the footer. Only the log gives way. */}
          {selfWarning && !onBreak ? (
            <SelfWarningBadge
              reasoning={selfWarning.reasoning}
              onDismiss={clearSelfWarning}
              className="relative inset-auto mx-3 my-2 w-auto"
            />
          ) : null}
          {onBreak ? (
            <BreakCountdownBadge
              endsAt={breakEndsAt}
              className="relative inset-auto mx-3 my-2 w-auto"
            />
          ) : null}
          <SessionNotesPanel
            notes={sessionNotes}
            images={sessionImages}
            resolveName={resolveNoteName}
            onSend={handleSendNote}
            onSendImage={handleSendImage}
            onOpenImage={(image) => setOpenSessionImageId(image.id)}
            bridge={mirrorChatBridge}
          />
        </div>
      </div>
      <SessionImageViewer
        image={openSessionImage}
        onOpenChange={(open) => {
          if (!open) setOpenSessionImageId(null)
        }}
        resolveName={resolveNoteName}
      />
      <footer className="flex h-14 shrink-0 items-center justify-between gap-3 bg-bg-side px-5 text-sm whitespace-nowrap">
        <div className="flex min-w-0 items-center gap-1.5">
          {showLinuxHoldFallback ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={pttHeld}
              aria-label={strings.session.holdToTalkAriaLabel}
              data-ptt-hold={String(pttHeld)}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return
                event.currentTarget.setPointerCapture(event.pointerId)
                pressHoldToTalk('pointerdown')
              }}
              onPointerUp={(event) => {
                if (!event.isPrimary || event.button !== 0) return
                releaseHoldToTalk('pointerup')
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId)
                }
              }}
              onPointerCancel={() => releaseHoldToTalk('pointercancel')}
              onLostPointerCapture={() =>
                releaseHoldToTalk('lostpointercapture')
              }
              onKeyDown={(event) => {
                if (
                  !event.repeat &&
                  (event.key === ' ' || event.key === 'Enter')
                ) {
                  pressHoldToTalk('keydown')
                }
              }}
              onKeyUp={(event) => {
                if (event.key === ' ' || event.key === 'Enter') {
                  releaseHoldToTalk('keyup')
                }
              }}
              onBlur={() => releaseHoldToTalk('blur')}
            >
              {pttHeld ? <MicIcon /> : <MicOffIcon />}
              {pttHeld
                ? strings.session.talkingCta
                : strings.session.holdToTalkCta}
            </Button>
          ) : (
            // The one part of the bar with no fixed length: a rebound shortcut
            // can be four keys long, so it gives way before a control does.
            <span className="mr-1.5 flex min-w-0 items-center gap-1.5 overflow-hidden text-xs">
              {strings.session.footerHoldBefore}
              <Kbd>{pttFriendsLabel}</Kbd>
              {strings.session.footerHoldAfter}
            </span>
          )}
          <MicToggleButton
            enabled={hotMic}
            onToggle={() => {
              if (!mirrorTakeoverRef.current && !leaveRequestedRef.current)
                usePttStore.getState().toggleHotMic()
            }}
            shortcutLabel={micToggleLabel}
            disabled={mirror.takeover}
          />
          <span role="status" className="sr-only">
            {hotMic
              ? strings.session.mic.enabled
              : strings.session.mic.disabled}
          </span>
          <AudioDevicePicker
            compact
            currentDeviceId={activeAudioDeviceId}
            onSelect={handleSwapAudioDevice}
            swapping={audioSwapping}
          />
          <AudioOutputPicker
            compact
            currentDeviceId={activeOutputDeviceId}
            onSelect={handleSelectOutputDevice}
          />
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={handleToggleCamera}
            aria-pressed={cameraOn}
            aria-label={strings.session.camera.toggleAriaLabel}
          >
            {cameraOn ? <VideoIcon /> : <VideoOffIcon />}
          </Button>
          {/* #96 — the stop side carries a visible label as well as the icon:
              sharing your screen is the one control here whose "on" state you
              want to be able to find and undo at a glance. */}
          <Button
            type="button"
            variant="outline"
            size={screenStream ? 'sm' : 'icon-sm'}
            onClick={handleToggleScreenShare}
            aria-pressed={screenStream !== null}
            // Only the icon-only (not sharing) state needs a label. While
            // sharing, the visible "Stop sharing" text IS the accessible name —
            // an aria-label would override it and leave the two disagreeing
            // (WCAG 2.5.3 Label in Name).
            aria-label={
              screenStream
                ? undefined
                : strings.session.screenShare.toggleAriaLabel
            }
          >
            {screenStream ? (
              <>
                <ScreenShareOffIcon />
                {strings.session.screenShare.stopCta}
              </>
            ) : (
              <ScreenShareIcon />
            )}
          </Button>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {onOpenSettings ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="px-1.5"
              onClick={() => onOpenSettings('ai')}
              aria-label={strings.session.aiStatus.openSettingsAriaLabel(
                strings.session.aiStatus[aiChipStatus]
              )}
            >
              <AiStatusChip status={aiChipStatus} />
            </Button>
          ) : (
            <AiStatusChip status={aiChipStatus} />
          )}
          <ElapsedTime startedAt={startedAt} startedAtMono={startedAtMono} />
          <SessionTimer
            phase={pomodoroSnapshot.phase}
            preset={pomodoroSnapshot.preset}
            endsAt={pomodoroSnapshot.endsAt}
            iAmBroadcaster={pomodoroSnapshot.iAmBroadcaster}
            broadcasterName={broadcasterName}
            onStart={handleStartPomodoro}
            onStop={handleStopPomodoro}
          />
        </div>
      </footer>
      <Dialog open={mirrorOpen} onOpenChange={setMirrorOpen}>
        <DialogContent
          className="max-h-[90vh] overflow-y-auto px-5"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>{strings.mirror.title}</DialogTitle>
          </DialogHeader>
          <MirrorHostPanel
            config={mirror.config}
            starting={mirror.starting}
            connected={mirror.connected}
            takeover={mirror.takeover}
            diagnostic={mirror.diagnostic}
            onStart={mirror.start}
            onStop={mirror.stop}
          />
        </DialogContent>
      </Dialog>
      <ScreenCapturePermissionOverlay
        open={captureOverlayOpen && !mirror.takeover}
        onOpenChange={setCaptureOverlayOpen}
        onRetry={handleCaptureRetry}
      />
      <ScreenShareViewer
        open={expandedVideoStream !== null}
        onOpenChange={(next) => {
          if (!next) setExpandedVideo(null)
        }}
        name={expandedVideoName}
        stream={expandedVideoStream}
      />
      {canInvite ? (
        <SessionInviteDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          friends={friends}
          isOnline={presenceCheck}
          inSessionEdPubkeys={inSessionEdPubkeys}
          full={sessionFull}
          onInvite={onInviteFriend}
        />
      ) : null}
    </main>
  )
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    try {
      track.stop()
    } catch {
      // already-stopped tracks throw on some platforms; ignore.
    }
  }
}

function peerLabel(peerId: string): string {
  return strings.session.peerFallback(peerId)
}

function collectOrdering(
  myEdPubkeyHex: string,
  selfJoinedAt: number
): PeerOrderingEntry[] {
  const peers = useSessionStore.getState().peers
  const out: PeerOrderingEntry[] = [
    { ed_pubkey_hex: myEdPubkeyHex, joined_at: selfJoinedAt },
  ]
  for (const p of Object.values(peers)) {
    if (p.edPubkeyHex && p.joinedAt != null) {
      out.push({ ed_pubkey_hex: p.edPubkeyHex, joined_at: p.joinedAt })
    }
  }
  return out
}

function mapAuditEntries(
  events: ReadonlyArray<{
    seq: number
    who: string
    kind: AuditEventKind
    ts: number
    detail: AuditEventDetail
  }>,
  identity: { ed_pubkey_hex: string; display_name: string } | null,
  peers: Record<
    string,
    { edPubkeyHex: string | null; displayName: string | null }
  >,
  seenPeerNames: Record<string, string>
): AuditLogEntry[] {
  // Build a one-shot ed_pubkey → name map. Resolution order (last write
  // wins): cumulative seen names (so a departed peer's past rows keep their
  // name) < the local user's own identity < live peer bindings (a fresh
  // name still wins over a stale cached one).
  const byEdPubkey = new Map<string, string>()
  for (const [ed, name] of Object.entries(seenPeerNames)) {
    byEdPubkey.set(ed, name)
  }
  if (identity) {
    byEdPubkey.set(identity.ed_pubkey_hex, identity.display_name)
  }
  for (const p of Object.values(peers)) {
    if (p.edPubkeyHex && p.displayName) {
      byEdPubkey.set(p.edPubkeyHex, p.displayName)
    }
  }
  return events.map((e) => ({
    seq: e.seq,
    name: byEdPubkey.get(e.who) ?? strings.session.peerFallback(e.who),
    description: strings.audit.kindLabels[e.kind],
    ts: e.ts,
    hoverDetail: hoverDetailFor(e.kind, e.detail),
    iconKind: e.kind,
  }))
}

// Maps each audit kind to the detail field that should surface on hover.
// V2-P6 covered ai_warning / ai_alert via `detail.reasoning`; V2-P8
// extends the same pattern to the V2-P7 break + topic kinds so the user
// sees the "why" / "what changed" without paying for a permanent slot in
// the row. Unknown / detail-less kinds return undefined and the row
// renders without a title attribute.
function hoverDetailFor(
  kind: AuditEventKind,
  detail: AuditEventDetail
): string | undefined {
  switch (kind) {
    // I82 — `ai_stalled` reuses the same `detail.reasoning` slot, carrying the
    // short "why AI couldn't read" phrase rather than a model judgment.
    case 'ai_warning':
    case 'ai_alert':
    case 'ai_stalled': {
      const reasoning = detail?.reasoning
      return typeof reasoning === 'string' && reasoning.length > 0
        ? reasoning
        : undefined
    }
    case 'topic_change': {
      const prev = detail?.previous_topic
      const next = detail?.new_topic
      if (typeof prev === 'string' && typeof next === 'string') {
        return `${prev} → ${next}`
      }
      return undefined
    }
    case 'topic_set': {
      const topic = detail?.topic
      return typeof topic === 'string' && topic.length > 0 ? topic : undefined
    }
    case 'break_request': {
      const requested = detail?.requested_duration_sec
      const aiReason = detail?.ai_reasoning
      const parts: string[] = []
      if (typeof requested === 'number' && Number.isFinite(requested)) {
        const minutes = Math.max(0, Math.round(requested / 60))
        parts.push(`requested ${minutes} min`)
      }
      if (typeof aiReason === 'string' && aiReason.length > 0) {
        parts.push(aiReason)
      }
      return parts.length > 0 ? parts.join(' · ') : undefined
    }
    case 'break_approved':
    case 'break_denied': {
      const reason = detail?.reason
      return typeof reason === 'string' && reason.length > 0
        ? reason
        : undefined
    }
    default:
      return undefined
  }
}

function useElapsed(
  startedAt: number | null,
  startedAtMono: number | null
): string {
  const [tick, setTick] = useState(() => ({
    wall: Date.now(),
    mono: performance.now(),
  }))
  useEffect(() => {
    const handle = setInterval(
      () => setTick({ wall: Date.now(), mono: performance.now() }),
      1000
    )
    return () => clearInterval(handle)
  }, [])
  if (!startedAt) return '00:00'
  // Same min(wall, monotonic) rule the persisted total uses (see
  // buildLeaveHandler), so the footer and the report row agree after the
  // machine has been asleep instead of the footer reading 612:34 on wake.
  const wallMs = tick.wall - startedAt
  const elapsedMs =
    startedAtMono === null
      ? wallMs
      : Math.min(wallMs, tick.mono - startedAtMono)
  const seconds = Math.max(0, Math.floor(elapsedMs / 1000))
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// Leaf that owns the 1-second elapsed tick so the whole-session clock updates
// in the footer without re-rendering SessionView — mirrors SessionTimer's
// useRemainingMs isolation. The `tick` state lives here, not in SessionView's
// render body, so the interval only reconciles this one span.
function ElapsedTime({
  startedAt,
  startedAtMono,
}: {
  startedAt: number | null
  startedAtMono: number | null
}) {
  const elapsed = useElapsed(startedAt, startedAtMono)
  return (
    <span
      role="img"
      className="flex items-baseline gap-1.5 text-xs text-text-muted"
      aria-label={strings.session.elapsed.ariaLabel(elapsed)}
    >
      <span aria-hidden="true">{strings.session.elapsed.label}</span>
      <span
        className="text-base leading-none font-bold text-text-primary tabular-nums"
        aria-hidden="true"
      >
        {elapsed}
      </span>
    </span>
  )
}
