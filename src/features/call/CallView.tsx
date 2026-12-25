import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import { UserPlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

import { AudioDevicePicker } from '@/components/AudioDevicePicker'
import { AudioOutputPicker } from '@/components/AudioOutputPicker'
import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { VideoGrid } from '@/components/VideoGrid'
import { isOnline, type PresenceMap } from '@/features/friends/presence'
import { MAX_REMOTE_PEERS } from '@/features/session/lifecycle'
import { SessionInviteDialog } from '@/features/session/SessionInviteDialog'
import type { Friend } from '@/lib/db/friends'
import { cn } from '@/lib/utils'
import { useFriendsStore } from '@/stores/friendsStore'
import { useIdentityStore } from '@/stores/identityStore'
import { isMicActive, usePttStore } from '@/stores/pttStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

import { CallBar } from './CallBar'
import type { CallMedia } from './callMedia'
import { CallStage, OwnScreenStage, type CallStageProps } from './CallStage'
import { NEW_CALL_PEER, useCallStore, type CallControls } from './callStore'
import { CallTile } from './CallTile'
import { deviceErrorCopy } from './deviceErrorCopy'
import { useCallShortcuts } from './shortcuts'
import { useMediaStream } from './useMediaStream'

export type CallViewProps = {
  presence: PresenceMap
  onInviteFriend: (friend: Friend) => Promise<boolean>
}

// One friend large with you beside them, everyone in a grid, or a shared screen
// with everyone beside it; under it, a bar of controls (DESIGN-SYSTEM.md §8.6).
// Each friend's tile listens to that friend alone, so nothing here re-renders
// while people talk.
export function CallView(props: CallViewProps) {
  const controls = useCallStore((state) => state.controls)
  if (!controls) return null
  return <Call {...props} controls={controls} />
}

function Call({
  controls,
  presence,
  onInviteFriend,
}: CallViewProps & { controls: CallControls }) {
  const peerIds = useSessionStore(
    useShallow((state) => Object.keys(state.peers))
  )
  const isHost = useSessionStore((state) => state.isHost)
  const presenters = useCallStore((state) => state.presenters)
  const presenting = useCallStore((state) => state.presenting)
  const [chosen, setChosen] = useState<string | null>(null)
  const [fullScreen, setFullScreen] = useState(false)
  const presentRef = useRef<HTMLButtonElement>(null)
  const [adding, setAdding] = useState(false)
  useCallShortcuts(controls.toggleMic, controls.toggleCamera)
  useDeviceErrors(controls.media)

  // The newest screen, until someone picks another one from the rail.
  const onStage =
    chosen && presenters.includes(chosen)
      ? chosen
      : (presenters[presenters.length - 1] ?? null)

  const you = <OwnTile key="you" media={controls.media} />
  const friends = peerIds.map((peerId) => (
    <PeerTile key={peerId} peerId={peerId} />
  ))
  const addPeople = isHost ? () => setAdding(true) : undefined
  const full = fullScreen && onStage !== null

  return (
    <main
      aria-label={strings.call.srHeading}
      className="flex h-full flex-col bg-bg-base text-text-secondary"
    >
      <h1 className="sr-only">{strings.call.srHeading}</h1>
      <PresenterStatus peerId={onStage} />
      {onStage || presenting ? (
        <div className="flex min-h-0 flex-1 gap-4 p-4">
          {onStage ? (
            <PeerStage
              key={onStage}
              peerId={onStage}
              full={full}
              onFullChange={(next) => {
                setFullScreen(next)
                // Someone else starting to present must not end it.
                if (next) setChosen(onStage)
              }}
              note={presenting ? strings.call.alsoPresenting : undefined}
            />
          ) : (
            <OwnScreenStage
              onStop={() => {
                controls.togglePresenting()
                presentRef.current?.focus()
              }}
            />
          )}
          <Rail inert={full}>
            {presenters.length > 1
              ? presenters.map((peerId) => (
                  <ScreenChoice
                    key={peerId}
                    peerId={peerId}
                    shown={peerId === onStage}
                    onShow={() => setChosen(peerId)}
                  />
                ))
              : null}
            {you}
            {friends}
          </Rail>
        </div>
      ) : friends.length === 1 ? (
        <div className="flex min-h-0 flex-1 gap-4 p-4">
          <div className="min-h-0 min-w-0 flex-1">
            <VideoGrid ariaLabel={strings.call.gridAriaLabel}>
              {friends}
            </VideoGrid>
          </div>
          <Rail className="justify-end">{you}</Rail>
        </div>
      ) : (
        <div className="min-h-0 flex-1 p-4">
          <VideoGrid ariaLabel={strings.call.gridAriaLabel}>
            {you}
            {friends.length > 0 ? (
              friends
            ) : (
              <AloneTile onAddPeople={addPeople} />
            )}
          </VideoGrid>
        </div>
      )}
      {/* Under a full screen the bar is out of sight, so out of reach too. */}
      <div inert={full} className="contents">
        <Controls
          controls={controls}
          presenting={presenting}
          presentRef={presentRef}
          // Alone, the empty tile asks for this already.
          onAddPeople={friends.length > 0 || presenting ? addPeople : undefined}
        />
      </div>
      {peerIds.map((peerId) => (
        <PeerVoice key={peerId} peerId={peerId} />
      ))}
      {adding ? (
        <AddPeople
          presence={presence}
          onInviteFriend={onInviteFriend}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </main>
  )
}

// The narrow column beside a shared screen or a single friend.
function Rail({
  className,
  inert,
  children,
}: {
  className?: string
  inert?: boolean
  children: ReactNode
}) {
  return (
    <div
      data-testid="call-rail"
      inert={inert}
      className={cn(
        'flex w-52 shrink-0 flex-col gap-3 overflow-y-auto',
        className
      )}
    >
      {children}
    </div>
  )
}

function useMicOn(media: CallMedia): boolean {
  const live = usePttStore(isMicActive)
  const ready = useStore(media.state, (state) => state.mic === 'ready')
  return live && ready
}

const OwnTile = memo(function OwnTile({ media }: { media: CallMedia }) {
  const cameraOn = useStore(media.state, (state) => state.cameraOn)
  const preview = useStore(media.state, (state) => state.preview)
  const micOn = useMicOn(media)
  const myName = useIdentityStore((state) => state.identity?.display_name)
  return (
    <CallTile
      name={strings.call.you}
      avatarName={myName}
      stream={preview}
      cameraOff={!cameraOn}
      mirrored
      micOn={micOn}
      status={
        cameraOn && !preview ? strings.call.lobby.cameraStarting : undefined
      }
    />
  )
})

function usePeerName(peerId: string): string {
  return useSessionStore(
    (state) =>
      state.peers[peerId]?.displayName || strings.session.peerFallback(peerId)
  )
}

const PeerTile = memo(function PeerTile({ peerId }: { peerId: string }) {
  const name = usePeerName(peerId)
  const reconnecting = useSessionStore(
    (state) => state.peers[peerId]?.reconnecting ?? false
  )
  const peer = useCallStore((state) => state.peers[peerId]) ?? NEW_CALL_PEER
  const status = reconnecting
    ? strings.session.focusStates.reconnecting
    : !peer.stream && !peer.cameraOff
      ? strings.session.focusStates.connecting
      : undefined
  return (
    <CallTile
      name={name}
      stream={peer.stream}
      cameraOff={peer.cameraOff}
      micOn={peer.micOn}
      speaking={peer.speaking}
      status={status}
    />
  )
})

function PeerStage({
  peerId,
  ...props
}: { peerId: string } & Omit<CallStageProps, 'name' | 'stream'>) {
  const name = usePeerName(peerId)
  const screen = useCallStore((state) => state.peers[peerId]?.screen ?? null)
  return screen ? <CallStage name={name} stream={screen} {...props} /> : null
}

// Says who started presenting to someone who can't see the layout change.
function PresenterStatus({ peerId }: { peerId: string | null }) {
  const name = usePeerName(peerId ?? '')
  return (
    <span role="status" className="sr-only">
      {peerId ? strings.call.isPresenting(name) : null}
    </span>
  )
}

// With two or more screens, one button for each. None of them is drawn twice.
function ScreenChoice({
  peerId,
  shown,
  onShow,
}: {
  peerId: string
  shown: boolean
  onShow: () => void
}) {
  const name = usePeerName(peerId)
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={shown}
      onClick={onShow}
      className="shrink-0"
    >
      <span className="truncate">{strings.call.showScreen(name)}</span>
    </Button>
  )
}

// Sound has its own element, so a voice never cuts out when its tile moves
// between the grid and the rail.
const PeerVoice = memo(function PeerVoice({ peerId }: { peerId: string }) {
  const stream = useCallStore((state) => state.peers[peerId]?.stream ?? null)
  const speaker = useSettingsStore((state) => state.values.audioOutputDeviceId)
  const bindStream = useMediaStream(stream)
  const bind = useCallback(
    (element: HTMLAudioElement | null) => {
      if (!element) return
      // Missing in WebKit, where the system chooses the speaker.
      if (speaker && typeof element.setSinkId === 'function') {
        element.setSinkId(speaker).catch(() => {
          // It was unplugged. The system default plays instead.
        })
      }
      return bindStream(element)
    },
    [bindStream, speaker]
  )
  return <audio ref={bind} autoPlay data-testid="call-voice" />
})

function AloneTile({ onAddPeople }: { onAddPeople?: () => void }) {
  const hadCompany = useSessionStore((state) => state.hadAnyPeer)
  const copy = strings.call
  const [title, body] = onAddPeople
    ? [copy.aloneTitle, copy.aloneHost]
    : hadCompany
      ? [copy.leftTitle, copy.leftBody]
      : [copy.joiningTitle, copy.joiningBody]
  return (
    <div
      data-testid="call-alone"
      className="flex aspect-video flex-col items-center justify-center gap-2 bg-bg-sunk px-6 text-center"
    >
      <Sprite name="friends" size="lg" />
      <p className="text-base font-semibold text-text-primary">{title}</p>
      <p className="max-w-[40ch] text-xs text-balance text-text-muted">
        {body}
      </p>
      {onAddPeople ? (
        <Button size="sm" onClick={onAddPeople} className="mt-1">
          <UserPlusIcon /> {strings.call.addPeople}
        </Button>
      ) : null}
    </div>
  )
}

function Controls({
  controls,
  presenting,
  presentRef,
  onAddPeople,
}: {
  controls: CallControls
  presenting: boolean
  presentRef: Ref<HTMLButtonElement>
  onAddPeople?: () => void
}) {
  const { media } = controls
  const cameraOn = useStore(media.state, (state) => state.cameraOn)
  const micDeviceId = useStore(media.state, (state) => state.micDeviceId)
  const micOn = useMicOn(media)
  const speaker = useSettingsStore((state) => state.values.audioOutputDeviceId)
  const [swapping, setSwapping] = useState(false)

  const swapMic = async (deviceId: string) => {
    setSwapping(true)
    try {
      await media.swapMic(deviceId)
      void useSettingsStore.getState().setAudioInputDeviceId(deviceId)
    } catch {
      toast.error(strings.session.errors.switchMicFailedFallback)
    } finally {
      setSwapping(false)
    }
  }

  return (
    <>
      <span role="status" className="sr-only">
        {micOn ? strings.call.micStatus.on : strings.call.micStatus.off}
      </span>
      <CallBar
        presentRef={presentRef}
        micOn={micOn}
        cameraOn={cameraOn}
        presenting={presenting}
        onToggleMic={controls.toggleMic}
        onToggleCamera={controls.toggleCamera}
        onTogglePresenting={controls.togglePresenting}
        onLeave={() => void controls.leave()}
        onAddPeople={onAddPeople}
        devices={
          <>
            <AudioDevicePicker
              compact
              currentDeviceId={micDeviceId}
              onSelect={swapMic}
              swapping={swapping}
            />
            <AudioOutputPicker
              compact
              currentDeviceId={speaker}
              onSelect={(deviceId) =>
                void useSettingsStore
                  .getState()
                  .setAudioOutputDeviceId(deviceId)
              }
            />
          </>
        }
      />
    </>
  )
}

const INVITE_COPY = strings.call.invite

function AddPeople({
  presence,
  onInviteFriend,
  onClose,
}: CallViewProps & { onClose: () => void }) {
  const friends = useFriendsStore((state) => state.friends)
  const peers = useSessionStore((state) => state.peers)
  const inCall = useMemo(
    () =>
      new Set(
        Object.values(peers).flatMap((peer) =>
          peer.edPubkeyHex ? [peer.edPubkeyHex] : []
        )
      ),
    [peers]
  )
  return (
    <SessionInviteDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      friends={friends}
      isOnline={(edPubkeyHex) => isOnline(presence, edPubkeyHex)}
      inSessionEdPubkeys={inCall}
      full={Object.keys(peers).length >= MAX_REMOTE_PEERS}
      onInvite={onInviteFriend}
      copy={INVITE_COPY}
    />
  )
}

function useDeviceErrors(media: CallMedia): void {
  useEffect(
    () =>
      media.state.subscribe((state, previous) => {
        const cameraError =
          state.cameraError === previous.cameraError ? null : state.cameraError
        const micError =
          state.micError === previous.micError ? null : state.micError
        const copy = deviceErrorCopy({ cameraError, micError })
        if (copy) toast.error(copy.title, { description: copy.body })
      }),
    [media]
  )
}
