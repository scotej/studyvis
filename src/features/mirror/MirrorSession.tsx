import { mirrorCountdownDeadlines } from './sessionBridge'
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  BotIcon,
  BellIcon,
  MicIcon,
  MicOffIcon,
  ScreenShareIcon,
  ScreenShareOffIcon,
  Settings2Icon,
  UserPlusIcon,
  VideoIcon,
  VideoOffIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { AiResponseBubble } from '@/components/AiResponseBubble'
import { AiStatusChip } from '@/components/AiStatusChip'
import { AiTextBox } from '@/components/AiTextBox'
import { AudioDevicePicker } from '@/components/AudioDevicePicker'
import { AudioOutputPicker } from '@/components/AudioOutputPicker'
import { AuditLogPanel } from '@/components/AuditLogPanel'
import { BreakCountdownBadge } from '@/components/BreakCountdownBadge'
import { moveCursor } from '@/components/cursor'
import { CursorScope } from '@/components/CursorScope'
import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import { MediaErrorBanner } from '@/components/MediaErrorBanner'
import { ScreenShareViewer } from '@/components/ScreenShareViewer'
import { SelfWarningBadge } from '@/components/SelfWarningBadge'
import { SessionTimer } from '@/components/SessionTimer'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Sprite } from '@/components/Sprite'
import { VideoGrid } from '@/components/VideoGrid'
import { VideoTile } from '@/components/VideoTile'
import { WaitingTile } from '@/components/WaitingTile'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Kbd } from '@/components/ui/kbd'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import type { SpriteName } from '@/design/sprites'
import { tokens } from '@/design/tokens'
import { SessionImageViewer } from '@/features/session/SessionImageViewer'
import { SessionInviteDialog } from '@/features/session/SessionInviteDialog'
import { SessionNotesPanel } from '@/features/session/SessionNotesPanel'
import { ReportView } from '@/features/session/Report'
import type { SessionImage, SessionNote } from '@/features/session/notesStore'
import { validateOutgoingImage } from '@/features/session/images'
import { strings } from '@/strings'
import { parseAccelerator, comboToInlineDisplay } from '@/lib/keybindings'
import { cn, isMacLikePlatform } from '@/lib/utils'
import {
  createBrowserTalk,
  installBrowserTalkShortcut,
  type BrowserTalkState,
} from './browserTalk'
import {
  browserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from './browserNotifications'
import type { BrowserConnection } from './browserConnection'
import { readMirrorReport } from './reportValidation'
import {
  base64ToBytes,
  blobToBase64,
  readMirrorSnapshot,
  type MirrorControl,
} from './sessionBridge'

export type MirrorSessionProps = { connection: BrowserConnection }

function pairingErrorCopy(error: string | null): string {
  const copy = strings.mirror
  switch (error) {
    case 'rate_limited':
      return copy.pairRateLimited
    case 'in_use':
      return copy.pairInUse
    case 'session_moved':
      return copy.sessionMoved
    default:
      return copy.pairFailed
  }
}

// The companion is mostly used by touch, so every button in its bars is at
// least 40px in both directions, including the ones other components bring.
const TOUCH_TARGETS = '[&_button]:min-h-10 [&_button]:min-w-10'

// Pop-ups keep a margin on a phone, where the primitive's own width would run
// to both edges of the screen.
const POPUP_WIDTH = 'max-w-[calc(100%-2rem)] sm:max-w-lg'

// The one dialogue box of the companion: what is going on, and the control that
// answers it.
function CompanionPrompt({
  sprite,
  className,
  ...body
}: {
  sprite: SpriteName
  className?: string
} & PromptBodyProps) {
  return (
    <DialogueBox sprite={sprite} className={className}>
      <PromptBody {...body} />
    </DialogueBox>
  )
}

type PromptBodyProps = { text: ReactNode; children?: ReactNode }

// The control sits beside the words, or under them on a phone.
function PromptBody({ text, children }: PromptBodyProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 md:flex-row md:items-center md:gap-5">
      <div role="status" className="min-w-0 flex-1">
        {text}
      </div>
      {children}
    </div>
  )
}

// The picture of a pop-up, beside its words.
function PopupPicture({ sprite }: { sprite: SpriteName }) {
  return (
    <span className="pixel-notch flex size-20 shrink-0 items-center justify-center bg-bg-sunk [--step:3px] sm:size-24">
      <Sprite name={sprite} size="lg" />
    </span>
  )
}

const monotonicNow = () => performance.now()
const frozenNow = () => 0

export function MirrorSession({ connection }: MirrorSessionProps) {
  const state = useSyncExternalStore(connection.subscribe, connection.getState)
  const snapshot = useMemo(
    () => readMirrorSnapshot(state.snapshot),
    [state.snapshot]
  )
  const countdowns = snapshot
    ? mirrorCountdownDeadlines(snapshot, state.snapshotReceivedAtMono)
    : null
  const countdownNow = countdowns
    ? countdowns.live
      ? monotonicNow
      : frozenNow
    : undefined
  const report = useMemo(() => readMirrorReport(state.report), [state.report])
  const hasReport = report !== null
  const connected =
    state.status === 'connected' && snapshot?.status === 'active'
  const [password, setPassword] = useState('')
  const [pairing, setPairing] = useState(false)
  const [camera, setCamera] = useState<MediaStream | null>(null)
  const [screen, setScreen] = useState<MediaStream | null>(null)
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [cameraBusy, setCameraBusy] = useState(false)
  const [screenBusy, setScreenBusy] = useState(false)
  const [audioDevice, setAudioDevice] = useState<string | null>(null)
  const [outputDevice, setOutputDevice] = useState<string | null>(null)
  const [volumes, setVolumes] = useState<Record<string, number>>({})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [aiConsentOpen, setAiConsentOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiText, setAiText] = useState('')
  const [topicDraft, setTopicDraft] = useState('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const inviteGenerationRef = useRef(0)
  const [expandedScreen, setExpandedScreen] = useState<string | null>(null)
  const [imageId, setImageId] = useState<string | null>(null)
  const [images, setImages] = useState<SessionImage[]>([])
  const [talking, setTalking] = useState(false)
  const [holdActive, setHoldActive] = useState(false)
  const [microphoneOpen, setMicrophoneOpen] = useState(false)
  const [notificationPermission, setNotificationPermission] = useState(
    browserNotificationPermission
  )
  const [notificationHelp, setNotificationHelp] = useState<string | null>(null)
  const [awake, setAwake] = useState(false)
  const capturesRef = useRef({ camera, screen })
  useEffect(() => {
    capturesRef.current = { camera, screen }
  }, [camera, screen])
  const talkRef = useRef(false)
  const imageCacheRef = useRef(
    new Map<string, { data: string; image: SessionImage }>()
  )
  const wakeRef = useRef<WakeLockSentinel | null>(null)
  const wakeRequestRef = useRef(0)
  const mediaScopeRef = useRef(0)
  const cameraRequestRef = useRef(0)
  const screenRequestRef = useRef(0)
  const copy = strings.mirror
  const pairingError = pairingErrorCopy(state.error)
  const control = useCallback(
    (action: MirrorControl) => connection.sendControl(action),
    [connection]
  )
  const handleTalkChange = useCallback(
    (next: BrowserTalkState) => {
      talkRef.current = next.active
      for (const track of capturesRef.current.camera?.getAudioTracks() ?? [])
        track.enabled = next.active
      setTalking(next.active)
      setHoldActive(next.held)
      setMicrophoneOpen(next.microphoneOpen)
      control({ type: 'ptt', active: next.held })
      control({ type: 'microphone', muted: !next.microphoneOpen })
    },
    [control]
  )
  const talk = useMemo(
    // eslint-disable-next-line react-hooks/refs -- the factory stores this event callback without invoking it during render
    () => createBrowserTalk(handleTalkChange),
    [handleTalkChange]
  )
  const platform = isMacLikePlatform() ? 'mac' : 'other'
  const shortcut = snapshot?.pttFriendsAccelerator
  useEffect(() => {
    const combo = shortcut ? parseAccelerator(shortcut) : null
    if (!combo) return
    return installBrowserTalkShortcut({
      target: window,
      document,
      talk,
      combo,
      platform,
      enabled: () =>
        connected &&
        Boolean(
          capturesRef.current.camera
            ?.getAudioTracks()
            .some((track) => track.readyState === 'live')
        ),
    })
  }, [talk, shortcut, platform, connected])
  useEffect(() => {
    if (!connected) return
    const sessionId = snapshot?.sessionId
    return () => {
      // #515 — a reconnect keeps explicit Keep mic on; a hold never survives.
      const latest = connection.getState()
      if (
        latest.resuming &&
        latest.report === null &&
        readMirrorSnapshot(latest.snapshot)?.sessionId === sessionId
      )
        talk.blur()
      else talk.reset()
    }
  }, [talk, connected, snapshot?.sessionId, hasReport, connection])
  useEffect(() => {
    let previous = connection.getState()
    const id = (snapshot: unknown) =>
      snapshot && typeof snapshot === 'object' && 'sessionId' in snapshot
        ? snapshot.sessionId
        : null
    const off = connection.subscribe((next) => {
      if (
        next.status !== previous.status ||
        id(next.snapshot) !== id(previous.snapshot) ||
        next.report !== previous.report
      )
        mediaScopeRef.current += 1
      previous = next
    })
    return () => {
      off()
      mediaScopeRef.current += 1
    }
  }, [connection])
  const currentSession = (epoch: number, sessionId: string) => {
    const latest = connection.getState()
    const latestSnapshot = readMirrorSnapshot(latest.snapshot)
    return (
      epoch === mediaScopeRef.current &&
      latest.status === 'connected' &&
      latest.report === null &&
      latestSnapshot?.sessionId === sessionId &&
      latestSnapshot.status === 'active'
    )
  }

  useEffect(() => {
    const cache = imageCacheRef.current
    const next: SessionImage[] = []
    for (const item of snapshot?.images ?? []) {
      let existing = cache.get(item.id)
      if (!existing || existing.data !== item.data) {
        if (existing) URL.revokeObjectURL(existing.image.objectUrl)
        const bytes = base64ToBytes(item.data)
        const blob = new Blob([bytes], { type: item.mimeType })
        const image: SessionImage = {
          ...item,
          blob,
          objectUrl: URL.createObjectURL(blob),
        }
        existing = { data: item.data, image }
        cache.set(item.id, existing)
      }
      next.push(existing.image)
    }
    const keep = new Set(next.map((image) => image.id))
    for (const [id, cached] of cache) {
      if (keep.has(id)) continue
      URL.revokeObjectURL(cached.image.objectUrl)
      cache.delete(id)
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- materialize browser-owned object URLs from the host's image snapshot
    setImages(next)
  }, [snapshot?.images])

  useEffect(
    () => () => {
      for (const cached of imageCacheRef.current.values())
        URL.revokeObjectURL(cached.image.objectUrl)
      imageCacheRef.current.clear()
      wakeRequestRef.current += 1
      void wakeRef.current?.release().catch(() => {})
      wakeRef.current = null
    },
    []
  )

  const stopTalking = useCallback(() => {
    talk.release()
  }, [talk])
  const startTalking = () => {
    if (
      !connected ||
      !camera?.getAudioTracks().some((track) => track.readyState === 'live')
    )
      return
    talk.press()
  }
  useEffect(() => {
    window.addEventListener('blur', talk.blur)
    window.addEventListener('pagehide', talk.reset)
    const hidden = () => {
      if (document.visibilityState === 'hidden') talk.blur()
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('blur', talk.blur)
      window.removeEventListener('pagehide', talk.reset)
      document.removeEventListener('visibilitychange', hidden)
      talk.reset()
    }
  }, [talk])
  useEffect(() => {
    if (state.status === 'connected' || state.resuming) return
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      talk.reset()
      cameraRequestRef.current += 1
      screenRequestRef.current += 1
      setCameraBusy(false)
      setScreenBusy(false)
      setCamera(null)
      setScreen(null)
    })
    return () => {
      cancelled = true
    }
  }, [state.status, state.resuming, talk])
  // The connection releases held capture on grace expiry or a new session.
  const heldCaptures = state.captures
  useEffect(() => {
    if (!heldCaptures) return
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      const current = capturesRef.current
      if (current.camera && heldCaptures.camera !== current.camera) {
        setCamera(null)
        talk.reset()
      }
      if (current.screen && heldCaptures.screen !== current.screen)
        setScreen(null)
    })
    return () => {
      cancelled = true
    }
  }, [heldCaptures, talk])
  const resumeRef = useRef<{ sessionId: string; sharing: boolean } | null>(null)
  useEffect(() => {
    if (state.resuming && snapshot && !resumeRef.current)
      resumeRef.current = {
        sessionId: snapshot.sessionId,
        sharing: snapshot.screenSharing,
      }
    else if (!state.resuming && state.status !== 'connected')
      resumeRef.current = null
  }, [state.resuming, state.status, snapshot])
  useEffect(() => {
    if (!connected || !snapshot) return
    const resume = resumeRef.current
    resumeRef.current = null
    if (!resume || resume.sessionId !== snapshot.sessionId) return
    // The desktop muted and stopped sharing when the link dropped; restore
    // the state this page still holds for the same session.
    const talkState = talk.getState()
    control({ type: 'microphone', muted: !talkState.microphoneOpen })
    if (resume.sharing && capturesRef.current.screen)
      control({ type: 'screen_sharing', sharing: true })
  }, [connected, snapshot, talk, control])
  useEffect(() => {
    for (const track of camera?.getVideoTracks() ?? [])
      track.enabled = snapshot?.cameraOn ?? true
  }, [camera, snapshot?.cameraOn])
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      setAiOpen(false)
      setSettingsOpen(false)
      setNotificationsOpen(false)
      setAiConsentOpen(false)
      setAiText('')
      setTopicDraft('')
      setInviteOpen(false)
      setInviteError(null)
      setExpandedScreen(null)
      setImageId(null)
    })
    return () => {
      cancelled = true
    }
  }, [snapshot?.sessionId, hasReport])
  useEffect(() => {
    const release = () => {
      wakeRequestRef.current += 1
      const held = wakeRef.current
      wakeRef.current = null
      void held?.release().catch(() => {})
      setAwake(false)
    }
    if (connected && !report) return release
    release()
  }, [connected, report, snapshot?.sessionId])

  const acquireCamera = (deviceId = audioDevice) => {
    if (!connected || !snapshot) return
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      setMediaError('NotSupportedError')
      return
    }
    // I129 — permission dialogs can resolve after a disconnect or a new pairing.
    const epoch = mediaScopeRef.current
    const sessionId = snapshot.sessionId
    const request = ++cameraRequestRef.current
    setCameraBusy(true)
    void navigator.mediaDevices
      .getUserMedia({
        video: true,
        audio: deviceId ? { deviceId: { ideal: deviceId } } : true,
      })
      .then((stream) => {
        if (
          request !== cameraRequestRef.current ||
          !currentSession(epoch, sessionId)
        ) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        for (const track of stream.getAudioTracks())
          track.enabled = talkRef.current
        for (const track of stream.getVideoTracks())
          track.enabled =
            readMirrorSnapshot(connection.getState().snapshot)?.cameraOn ?? true
        for (const track of stream.getTracks())
          track.addEventListener(
            'ended',
            () => {
              if (capturesRef.current.camera !== stream) return
              setMediaError('NotReadableError')
              setCamera(null)
              talk.reset()
            },
            { once: true }
          )
        connection.setCapture('camera', stream)
        setCamera(stream)
        setAudioDevice(
          stream.getAudioTracks()[0]?.getSettings().deviceId ?? null
        )
        setMediaError(null)
      })
      .catch((error: unknown) => {
        if (
          request !== cameraRequestRef.current ||
          !currentSession(epoch, sessionId)
        )
          return
        setMediaError(
          error && typeof error === 'object' && 'name' in error
            ? String(error.name)
            : 'NotReadableError'
        )
      })
      .finally(() => {
        if (request === cameraRequestRef.current) setCameraBusy(false)
      })
  }
  const acquireScreen = (sharing: boolean) => {
    if (
      !connected ||
      typeof navigator.mediaDevices?.getDisplayMedia !== 'function'
    ) {
      toast(copy.screenUnavailable)
      return
    }
    const epoch = mediaScopeRef.current
    const sessionId = snapshot!.sessionId
    const request = ++screenRequestRef.current
    setScreenBusy(true)
    void navigator.mediaDevices
      .getDisplayMedia({ video: { frameRate: { max: 15 } }, audio: false })
      .then((stream) => {
        if (
          request !== screenRequestRef.current ||
          !currentSession(epoch, sessionId)
        ) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        for (const track of stream.getTracks())
          track.addEventListener(
            'ended',
            () => {
              if (capturesRef.current.screen !== stream) return
              setScreen(null)
              control({ type: 'screen_sharing', sharing: false })
            },
            { once: true }
          )
        connection.setCapture('screen', stream)
        setScreen(stream)
        if (sharing) control({ type: 'screen_sharing', sharing: true })
      })
      .catch(() => {
        if (
          request === screenRequestRef.current &&
          currentSession(epoch, sessionId)
        )
          toast(copy.screenFailed)
      })
      .finally(() => {
        if (request === screenRequestRef.current) setScreenBusy(false)
      })
  }
  const stopScreen = () => {
    screenRequestRef.current += 1
    setScreenBusy(false)
    control({ type: 'screen_sharing', sharing: false })
    connection.setCapture('screen', null)
    setScreen(null)
  }
  const enableAudio = () => {
    for (const video of document.querySelectorAll('video'))
      void video.play().catch(() => {})
  }
  const pair = async () => {
    setPairing(true)
    try {
      await connection.pair(password)
      setPassword('')
    } catch {
      const error = connection.getState().error
      toast.error(pairingErrorCopy(error))
    } finally {
      setPairing(false)
    }
  }
  const notifications = async () => {
    const result = await requestBrowserNotificationPermission()
    setNotificationPermission(result)
    if (result !== 'granted') {
      setNotificationHelp(
        result === 'denied'
          ? copy.notificationsDenied
          : result === 'default'
            ? copy.notificationsPending
            : copy.notificationsUnavailable
      )
      return
    }
    const shown = await showBrowserNotification({
      title: strings.app.name,
      body: copy.notificationsTestBody,
    })
    setNotificationHelp(
      shown ? copy.notificationsEnabled : copy.notificationsFailed
    )
  }
  const toggleAwake = async (next: boolean) => {
    const request = ++wakeRequestRef.current
    if (!next) {
      void wakeRef.current?.release().catch(() => {})
      wakeRef.current = null
      setAwake(false)
      return
    }
    if (!connected || !snapshot) return
    const epoch = mediaScopeRef.current
    const sessionId = snapshot.sessionId
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (
        request !== wakeRequestRef.current ||
        !currentSession(epoch, sessionId)
      ) {
        await lock.release()
        return
      }
      wakeRef.current = lock
      setAwake(true)
      lock.addEventListener('release', () => {
        if (wakeRef.current !== lock) return
        wakeRef.current = null
        setAwake(false)
      })
    } catch {
      if (
        request === wakeRequestRef.current &&
        currentSession(epoch, sessionId)
      )
        toast(copy.awakeUnavailable)
    }
  }
  const resolveName = (item: SessionNote | SessionImage) =>
    item.mine
      ? snapshot?.self.displayName || strings.session.selfFallback
      : (snapshot?.names[item.fromEdPubkeyHex] ??
        strings.session.peerFallback(item.fromEdPubkeyHex))
  const openImage = images.find((image) => image.id === imageId) ?? null
  const tileStream = (key: string) =>
    key === 'self:camera'
      ? camera
      : key === 'self:screen'
        ? screen
        : (state.streams[key] ?? null)
  const expandedTile = snapshot?.tiles.find(
    (tile) => tile.key === expandedScreen
  )
  const expandedStream = expandedScreen ? tileStream(expandedScreen) : null
  const online = new Set(snapshot?.onlineFriends ?? [])
  const submitPairing = (event: FormEvent) => {
    event.preventDefault()
    void pair()
  }
  const passwordField = (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <Label htmlFor="mirror-browser-password">{copy.password}</Label>
      {/* text-base: a phone zooms the page into any field with smaller text. */}
      <Input
        id="mirror-browser-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete="one-time-code"
        maxLength={64}
        className="h-11 font-mono text-base"
      />
    </div>
  )
  const connectDisabled = pairing || password.trim().length === 0
  const pairingAlert = state.error ? (
    <p role="alert" className="text-sm text-status-alerted">
      {pairingError}
    </p>
  ) : null
  const pairingForm = (
    <form className="flex w-full items-end gap-3" onSubmit={submitPairing}>
      {passwordField}
      <Button size="lg" disabled={connectDisabled}>
        {copy.pair}
      </Button>
    </form>
  )

  if (report)
    return (
      <ReportView
        data={report}
        onClose={() => connection.disconnect()}
        autoFocusClose
        topContent={
          state.status !== 'connected' || state.reportCached === false ? (
            // A bar across the page, not a dialogue box: the report has its own.
            <div className="bg-bg-side px-4 py-4 sm:px-8">
              <div
                className="mx-auto flex w-full items-center gap-5"
                style={{ maxWidth: tokens.sizes.pageMaxWidth }}
              >
                <Sprite name="companion" size="md" className="max-sm:hidden" />
                <PromptBody
                  text={
                    <>
                      {state.status !== 'connected' ? (
                        <DialogueText text={copy.savedReport} />
                      ) : null}
                      {state.reportCached === false ? (
                        <p className="mt-0.5 text-sm">{copy.reportNotCached}</p>
                      ) : null}
                    </>
                  }
                >
                  {state.status !== 'connected' ? (
                    <div className="flex shrink-0 flex-col gap-2 md:w-72">
                      {pairingForm}
                      {pairingAlert}
                    </div>
                  ) : null}
                </PromptBody>
              </div>
            </div>
          ) : undefined
        }
      />
    )

  if (!snapshot)
    return (
      <main className="flex min-h-full items-center justify-center bg-bg-base p-4 text-text-secondary">
        <form
          onSubmit={submitPairing}
          className="pixel-box flex w-full max-w-xl flex-col gap-5 p-2 sm:p-4"
        >
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            {copy.pairing}
          </h1>
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
            <span className="pixel-notch flex h-32 shrink-0 items-center justify-center bg-bg-sunk [--step:3px] sm:size-40">
              <Sprite name="companion" size="xl" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-4">
              <p className="text-sm">{copy.pairingHelp}</p>
              {passwordField}
              {state.status === 'connecting' ? (
                <Skeleton className="h-4 w-full bg-bg-selection" />
              ) : null}
              {pairingAlert}
              {state.snapshot && !snapshot ? (
                <p role="alert" className="text-sm text-status-alerted">
                  {copy.invalidSnapshot}
                </p>
              ) : null}
            </div>
          </div>
          <Button
            size="lg"
            disabled={connectDisabled}
            className="sm:min-w-36 sm:self-end"
          >
            {copy.pair}
          </Button>
        </form>
      </main>
    )

  const ended = snapshot.status === 'ended'
  const offlineDetail = [
    copy.disconnectedDetail,
    snapshot.offlineImagesOmitted ? copy.offlineImages : null,
  ]
    .filter(Boolean)
    .join(' ')
  // Whatever the companion needs from the person next. Under the video, where
  // the Settings and Home pages have their box too; above it on a phone, where
  // the page scrolls.
  const prompt = !connected ? (
    state.resuming && !ended ? (
      <CompanionPrompt
        sprite="screen"
        className="shrink-0 lg:order-last"
        text={
          <DialogueText
            text={copy.reconnecting}
            detail={copy.reconnectingDetail}
          />
        }
      >
        {pairingAlert}
      </CompanionPrompt>
    ) : (
      <CompanionPrompt
        sprite={ended ? 'door' : 'screen'}
        className="shrink-0 lg:order-last"
        text={
          ended ? (
            <DialogueText text={copy.ended} />
          ) : (
            <DialogueText text={copy.disconnected} detail={offlineDetail} />
          )
        }
      >
        <div className="flex shrink-0 flex-col gap-2 md:w-72">
          {pairingForm}
          {pairingAlert}
        </div>
      </CompanionPrompt>
    )
  ) : !camera ? (
    <CompanionPrompt
      sprite="camera"
      className="shrink-0 lg:order-last"
      text={<DialogueText text={copy.mediaHelp} />}
    >
      <Button
        size="lg"
        disabled={cameraBusy}
        onClick={() => acquireCamera()}
        className="shrink-0 px-4 text-sm"
      >
        {copy.enableMedia}
      </Button>
    </CompanionPrompt>
  ) : null
  const talkCombo = shortcut ? parseAccelerator(shortcut) : null

  return (
    <main
      className="flex h-full flex-col bg-bg-base text-text-secondary"
      aria-label={strings.session.mainAriaLabel}
    >
      <h1 className="sr-only">{strings.app.sessionSrHeading}</h1>
      <header
        className={cn(
          'flex min-h-14 shrink-0 items-center gap-3 bg-bg-side px-3',
          TOUCH_TARGETS
        )}
      >
        <Sprite name="companion" className="max-sm:hidden" />
        <div className="min-w-0 flex-1">
          {snapshot.declaredTopic ? (
            <p className="truncate text-base leading-tight font-bold tracking-tight text-text-primary sm:text-lg">
              {snapshot.declaredTopic}
            </p>
          ) : null}
          <p
            className={cn(
              'truncate',
              snapshot.declaredTopic
                ? 'text-xs text-text-muted'
                : 'text-base font-bold text-text-primary'
            )}
          >
            {copy.title}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={copy.notifications}
            title={copy.notifications}
            onClick={() => {
              setNotificationHelp(null)
              setNotificationsOpen(true)
            }}
          >
            <BellIcon />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={strings.settings.openAriaLabel}
            onClick={() => {
              setTopicDraft(snapshot.declaredTopic)
              setSettingsOpen(true)
            }}
          >
            <Settings2Icon />
            <span className="max-lg:hidden">
              {strings.session.header.settings}
            </span>
          </Button>
          {snapshot.canInvite ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={!connected}
              onClick={() => {
                inviteGenerationRef.current += 1
                setInviteError(null)
                setInviteOpen(true)
              }}
            >
              <UserPlusIcon />
              <span className="max-sm:sr-only">
                {strings.session.invite.cta}
              </span>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            disabled={!connected}
            onClick={() => control({ type: 'leave' })}
            className="ml-1"
          >
            {strings.session.leaveCta}
          </Button>
        </div>
      </header>
      {snapshot.controlError ? (
        <div
          role="alert"
          className={cn(
            'flex shrink-0 items-center justify-between gap-3 bg-bg-danger px-3 py-2 text-sm text-status-alerted',
            TOUCH_TARGETS
          )}
        >
          <p>{snapshot.controlError}</p>
          <Button
            variant="outline"
            size="sm"
            disabled={!connected}
            onClick={() => control({ type: 'dismiss_error' })}
          >
            {copy.dismissError}
          </Button>
        </div>
      ) : null}
      {/* Side by side on a laptop. On a phone or a tablet the rail stacks under
          the video, and this whole part scrolls when the two don't fit. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="flex min-w-0 flex-1 shrink-0 flex-col gap-3 p-3 lg:min-h-0 lg:shrink">
          {mediaError ? (
            <MediaErrorBanner
              errorName={mediaError}
              onRetry={() => acquireCamera()}
            />
          ) : null}
          {prompt}
          {/* The grid sizes its tiles to the slot it measures, so the slot takes
              its height from the page and never from the tiles inside it. */}
          <div className="relative min-h-56 flex-1 lg:min-h-0">
            <VideoGrid className="absolute inset-0 h-auto">
              {snapshot.tiles.map((tile) => (
                <VideoTile
                  key={tile.key}
                  name={tile.name}
                  stream={tileStream(tile.key)}
                  variant={tile.variant}
                  isLocal={tile.local}
                  state={tile.state}
                  ptt={tile.local ? talking : tile.ptt}
                  cameraOff={tile.cameraOff}
                  companionSetup={tile.companionSetup}
                  alertReasoning={tile.alertReasoning}
                  sinkId={outputDevice ?? undefined}
                  volume={
                    tile.local || tile.variant === 'screen'
                      ? undefined
                      : (volumes[tile.key] ?? 1)
                  }
                  onVolumeChange={
                    tile.local
                      ? undefined
                      : (volume) =>
                          setVolumes((current) => ({
                            ...current,
                            [tile.key]: volume,
                          }))
                  }
                  onExpand={
                    tile.variant === 'screen'
                      ? () => setExpandedScreen(tile.key)
                      : undefined
                  }
                />
              ))}
              {Object.keys(snapshot.peers).length === 0 ? (
                <WaitingTile
                  variant={snapshot.hadAnyPeer ? 'solo' : 'invite'}
                />
              ) : null}
            </VideoGrid>
          </div>
        </div>
        <aside className="flex h-80 shrink-0 flex-col bg-bg-side lg:h-auto lg:min-h-0 lg:w-80">
          {/* min-w-full: the log carries the desktop rail's fixed width, which
              leaves a gap beside it once the rail runs across the page. */}
          <AuditLogPanel
            events={snapshot.audit}
            className="h-auto min-h-0 min-w-full flex-1"
          />
          {snapshot.warning && !snapshot.breakEndsAt ? (
            <SelfWarningBadge
              reasoning={snapshot.warning.reasoning}
              onDismiss={() => control({ type: 'dismiss_warning' })}
              className="relative inset-auto mx-3 my-2 w-auto"
            />
          ) : null}
          {snapshot.breakEndsAt ? (
            <BreakCountdownBadge
              endsAt={countdowns ? countdowns.break : snapshot.breakEndsAt}
              now={countdownNow}
              className="relative inset-auto mx-3 my-2 w-auto"
            />
          ) : null}
          <SessionNotesPanel
            notes={snapshot.notes}
            images={images}
            resolveName={resolveName}
            onSend={(text) => control({ type: 'note', text })}
            onSendImage={(file) => {
              try {
                // I129 — file conversion belongs to the session that accepted the gesture.
                const epoch = mediaScopeRef.current
                const sessionId = snapshot.sessionId
                validateOutgoingImage(file)
                void blobToBase64(file)
                  .then((data) => {
                    if (!currentSession(epoch, sessionId)) return
                    control({
                      type: 'image',
                      filename: file.name,
                      mimeType: file.type,
                      data,
                    })
                  })
                  .catch(() => toast.error(strings.session.images.sendFailed))
              } catch {
                toast.error(strings.session.images.tooLarge)
              }
            }}
            onOpenImage={(image) => setImageId(image.id)}
            mirror={{
              sessionId: snapshot.sessionId,
              peers: snapshot.peers,
              aiAvailable: snapshot.aiAvailable,
              chat: snapshot.chat,
              disabled: !connected,
              controls: {
                sendDirectMessage: async (recipient, text) =>
                  control({ type: 'direct_message', recipient, text }),
                sendAi: async (text) => control({ type: 'ai_message', text }),
              },
            }}
          />
        </aside>
      </div>
      <footer
        className={cn(
          'flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-bg-side px-3 py-2.5 text-sm whitespace-nowrap lg:flex-nowrap',
          TOUCH_TARGETS
        )}
      >
        <fieldset
          disabled={!connected}
          className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2 max-sm:w-full"
        >
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={holdActive}
            aria-label={strings.session.holdToTalkAriaLabel}
            disabled={!camera}
            className="select-none max-sm:flex-1"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return
              event.currentTarget.setPointerCapture(event.pointerId)
              startTalking()
            }}
            onPointerUp={stopTalking}
            onPointerCancel={stopTalking}
            onLostPointerCapture={stopTalking}
            onBlur={stopTalking}
            onKeyDown={(event) => {
              if (
                !event.repeat &&
                (event.key === ' ' || event.key === 'Enter')
              ) {
                event.preventDefault()
                startTalking()
              }
            }}
            onKeyUp={(event) => {
              if (event.key === ' ' || event.key === 'Enter') stopTalking()
            }}
          >
            {holdActive ? <MicIcon /> : <MicOffIcon />}
            {holdActive
              ? strings.session.talkingCta
              : strings.session.holdToTalkCta}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-pressed={microphoneOpen}
            aria-label={
              microphoneOpen ? copy.muteMicrophone : copy.keepMicrophoneOn
            }
            title={microphoneOpen ? copy.muteMicrophone : copy.keepMicrophoneOn}
            disabled={!camera}
            onClick={() => talk.setMicrophoneOpen(!microphoneOpen)}
            className="max-sm:flex-1"
          >
            {microphoneOpen ? <MicIcon /> : <MicOffIcon />}
            <span>
              {microphoneOpen ? copy.muteMicrophone : copy.keepMicrophoneOn}
            </span>
          </Button>
          <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
            <AudioDevicePicker
              compact
              currentDeviceId={audioDevice}
              onSelect={(id) => {
                setAudioDevice(id)
                acquireCamera(id)
              }}
              swapping={cameraBusy}
            />
            <AudioOutputPicker
              compact
              currentDeviceId={outputDevice}
              onSelect={setOutputDevice}
            />
            <Button
              size="sm"
              variant="ghost"
              aria-label={strings.session.camera.toggleAriaLabel}
              aria-pressed={snapshot.cameraOn}
              onClick={() => {
                for (const track of camera?.getVideoTracks() ?? [])
                  track.enabled = !snapshot.cameraOn
                control({ type: 'camera', on: !snapshot.cameraOn })
              }}
            >
              {snapshot.cameraOn ? <VideoIcon /> : <VideoOffIcon />}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={
                snapshot.screenSharing
                  ? undefined
                  : strings.session.screenShare.toggleAriaLabel
              }
              aria-pressed={snapshot.screenSharing}
              disabled={
                screenBusy ||
                typeof navigator.mediaDevices?.getDisplayMedia !== 'function'
              }
              onClick={() => {
                if (snapshot.screenSharing)
                  control({ type: 'screen_sharing', sharing: false })
                else if (screen)
                  control({ type: 'screen_sharing', sharing: true })
                else acquireScreen(true)
              }}
            >
              {snapshot.screenSharing ? (
                <>
                  <ScreenShareOffIcon />
                  {strings.session.screenShare.stopCta}
                </>
              ) : (
                <ScreenShareIcon />
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={copy.aiAction}
              disabled={!snapshot.aiAvailable}
              onClick={() => setAiOpen(true)}
            >
              <BotIcon />
            </Button>
          </div>
        </fieldset>
        <div className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:justify-between">
          <AiStatusChip status={snapshot.aiStatus} />
          <span className="text-text-primary tabular-nums">
            {copy.elapsed(Math.floor(snapshot.elapsedMs / 60_000))}
          </span>
          <fieldset disabled={!connected}>
            <SessionTimer
              {...snapshot.pomodoro}
              endsAt={
                countdowns ? countdowns.pomodoro : snapshot.pomodoro.endsAt
              }
              now={countdownNow}
              onStart={(args) => control({ type: 'pomodoro_start', args })}
              onStop={() => control({ type: 'pomodoro_stop' })}
            />
          </fieldset>
        </div>
      </footer>
      <ScreenShareViewer
        open={expandedStream !== null}
        onOpenChange={(open) => {
          if (!open) setExpandedScreen(null)
        }}
        stream={expandedStream}
        name={expandedTile?.name ?? ''}
      />
      <SessionImageViewer
        image={openImage}
        onOpenChange={(open) => {
          if (!open) setImageId(null)
        }}
        resolveName={resolveName}
      />
      <SessionInviteDialog
        open={inviteOpen}
        onOpenChange={(open) => {
          inviteGenerationRef.current += 1
          setInviteOpen(open)
          setInviteError(null)
        }}
        error={inviteError}
        friends={snapshot.friends}
        isOnline={(key) => online.has(key)}
        inSessionEdPubkeys={
          new Set(
            Object.values(snapshot.peers).flatMap((peer) =>
              peer.edPubkeyHex ? [peer.edPubkeyHex] : []
            )
          )
        }
        full={snapshot.sessionFull}
        onInvite={async (friend) => {
          const epoch = mediaScopeRef.current
          const generation = inviteGenerationRef.current
          const sessionId = snapshot.sessionId
          setInviteError(null)
          const sent = await connection.requestControl({
            type: 'invite',
            edPubkeyHex: friend.ed_pubkey_hex,
          })
          if (
            !currentSession(epoch, sessionId) ||
            generation !== inviteGenerationRef.current
          )
            return false
          if (!sent) setInviteError(copy.inviteFailed)
          return sent
        }}
      />
      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent className={POPUP_WIDTH} aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{copy.aiAction}</DialogTitle>
          </DialogHeader>
          <AiTextBox
            value={aiText}
            onChange={setAiText}
            pending={snapshot.aiAction?.pending}
            onSubmit={() => {
              if (!connected || !aiText.trim()) return
              control({ type: 'ai_action', text: aiText.trim().slice(0, 500) })
              setAiText('')
            }}
          />
          {snapshot.aiAction?.text ? (
            <AiResponseBubble
              text={snapshot.aiAction.text}
              tone={snapshot.aiAction.tone}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}>
        <DialogContent className={POPUP_WIDTH} aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{copy.notificationsTitle}</DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-5">
            <PopupPicture sprite="notifications" />
            <p role="status" className="text-sm">
              {notificationHelp ??
                (notificationPermission === 'granted'
                  ? copy.notificationsReady
                  : notificationPermission === 'denied'
                    ? copy.notificationsDenied
                    : notificationPermission === 'unavailable'
                      ? copy.notificationsUnavailable
                      : copy.notificationsPending)}
            </p>
          </div>
          {notificationPermission !== 'unavailable' &&
          notificationPermission !== 'denied' ? (
            <DialogFooter>
              <Button className="min-h-10" onClick={() => void notifications()}>
                {notificationPermission === 'granted'
                  ? copy.notificationsTest
                  : copy.notifications}
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent
          // px-5 is the margin the gold cursor hangs in. The frame paints its own
          // fill, but as a border image, which a contrast audit can't see: the
          // plain background under it is there for that alone.
          className="max-h-[calc(100dvh-1rem)] max-w-[calc(100%-2rem)] gap-3 overflow-y-auto px-5 py-1 sm:max-w-2xl"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>{copy.controls}</DialogTitle>
          </DialogHeader>
          <CursorScope>
            <div
              onKeyDown={(event) => {
                if (moveCursor(event)) event.preventDefault()
              }}
              className={cn(
                'flex flex-col gap-3 [&_button]:min-h-10',
                '[&_[data-cursor-name]]:min-h-8'
              )}
            >
              <SettingsSection heading={copy.controlGroups.session} hideHeading>
                <SettingsRow
                  label={copy.topic}
                  className="max-sm:flex-col max-sm:items-stretch max-sm:gap-1"
                  control={
                    <form
                      className="flex items-center gap-2 sm:w-80"
                      onSubmit={(event) => {
                        event.preventDefault()
                        if (topicDraft.trim())
                          control({
                            type: 'topic',
                            topic: topicDraft.trim().slice(0, 120),
                          })
                      }}
                    >
                      <Input
                        id="mirror-topic"
                        aria-label={copy.topic}
                        value={topicDraft}
                        maxLength={120}
                        onChange={(event) => setTopicDraft(event.target.value)}
                        disabled={!connected}
                        className="h-10"
                      />
                      <Button
                        variant="secondary"
                        aria-label={copy.updateTopic}
                        disabled={!connected || topicDraft.trim().length === 0}
                      >
                        {copy.updateTopicShort}
                      </Button>
                    </form>
                  }
                />
                <SettingsRow
                  label={copy.audioRow}
                  note={copy.audioHelp}
                  control={
                    <Button
                      variant="secondary"
                      aria-label={copy.enableAudio}
                      onClick={enableAudio}
                    >
                      {copy.enableAudioShort}
                    </Button>
                  }
                />
                <SettingsRow
                  label={strings.session.holdToTalkCta}
                  note={copy.backgroundTalkHelp}
                  control={
                    talkCombo ? (
                      <Kbd>{comboToInlineDisplay(talkCombo, platform)}</Kbd>
                    ) : undefined
                  }
                />
              </SettingsSection>
              <SettingsSection heading={copy.controlGroups.ai}>
                <SettingsRow
                  label={copy.aiEnable}
                  note={copy.aiToggleHelp}
                  control={
                    <Switch
                      id="mirror-ai-enabled"
                      aria-label={copy.aiEnable}
                      checked={snapshot.aiEnabled}
                      disabled={!connected}
                      onCheckedChange={(enabled) => {
                        if (enabled && snapshot.aiEnableNeedsConsent)
                          setAiConsentOpen(true)
                        else control({ type: 'ai_enabled', enabled })
                      }}
                    />
                  }
                />
                {typeof navigator.mediaDevices?.getDisplayMedia ===
                'function' ? (
                  <SettingsRow
                    label={copy.screenRow}
                    note={copy.screenHelp}
                    control={
                      <Button
                        variant="secondary"
                        aria-label={
                          screen ? copy.screenStop : copy.screenCapture
                        }
                        disabled={!connected || screenBusy}
                        onClick={() =>
                          screen ? stopScreen() : acquireScreen(false)
                        }
                      >
                        {screen
                          ? copy.screenStopShort
                          : copy.screenCaptureShort}
                      </Button>
                    }
                  />
                ) : (
                  <SettingsRow
                    label={copy.screenRow}
                    note={copy.screenUnavailable}
                  />
                )}
              </SettingsSection>
              <SettingsSection heading={copy.controlGroups.device}>
                <SettingsRow
                  label={copy.keepAwake}
                  control={
                    <Switch
                      id="mirror-awake"
                      aria-label={copy.keepAwake}
                      checked={awake}
                      disabled={!connected}
                      onCheckedChange={(next) => void toggleAwake(next)}
                    />
                  }
                />
                <SettingsRow
                  label={copy.disconnectRow}
                  control={
                    <Button
                      variant="secondary"
                      aria-label={copy.disconnect}
                      onClick={() => {
                        talk.reset()
                        connection.disconnect()
                        setSettingsOpen(false)
                      }}
                    >
                      {copy.disconnectShort}
                    </Button>
                  }
                />
              </SettingsSection>
            </div>
          </CursorScope>
        </DialogContent>
      </Dialog>
      <Dialog open={aiConsentOpen} onOpenChange={setAiConsentOpen}>
        <DialogContent className={POPUP_WIDTH} aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>
              {strings.settings.ai.benchmarkWarning.title}
            </DialogTitle>
          </DialogHeader>
          <div className="flex gap-5">
            <PopupPicture sprite="ai" />
            <div className="flex flex-col gap-3 text-sm">
              <p>
                {strings.settings.ai.benchmarkWarning.description(
                  strings.settings.ai.benchmarkWarning.fallbackModelName,
                  5
                )}
              </p>
              <p>{strings.settings.ai.benchmarkWarning.recommendation}</p>
            </div>
          </div>
          <DialogFooter className="[&_button]:min-h-10">
            <Button variant="secondary" onClick={() => setAiConsentOpen(false)}>
              {strings.settings.ai.benchmarkWarning.keepOffCta}
            </Button>
            <Button
              disabled={!connected}
              onClick={() => {
                control({ type: 'ai_enabled', enabled: true, consent: true })
                setAiConsentOpen(false)
              }}
            >
              {strings.settings.ai.benchmarkWarning.enableAnywayCta}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
