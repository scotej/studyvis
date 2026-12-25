import { useEffect, useState } from 'react'
import { useStore } from 'zustand'

import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import { OnboardingStep } from '@/components/OnboardingStep'
import { useIdentityStore } from '@/stores/identityStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

import { CameraButton, MicButton } from './CallBar'
import { createCallMedia, type CallMedia } from './callMedia'
import { cameraEngine, isWebKitGtk } from './callPolicy'
import { CallTile } from './CallTile'
import { deviceErrorCopy } from './deviceErrorCopy'
import { useCallShortcuts } from './shortcuts'
import { watchHidden } from './watchHidden'

export type CallLobbyIntent =
  | { kind: 'new' }
  | { kind: 'call'; name: string }
  | { kind: 'join'; name: string }

export type CallLobbyProps = {
  intent: CallLobbyIntent
  // Takes over the open camera and microphone. Resolves to false when the call
  // didn't start, and the lobby keeps them.
  onStart: (media: CallMedia, micOn: boolean) => Promise<boolean>
  onBack: () => void
}

// The step before a call: see yourself, choose what is on, then go in. The
// devices open here, so the call starts with them running.
export function CallLobby({ intent, onStart, onBack }: CallLobbyProps) {
  const [media] = useState(() =>
    createCallMedia({
      getUserMedia: (constraints) =>
        navigator.mediaDevices.getUserMedia(constraints),
      micDeviceId: useSettingsStore.getState().values.audioInputDeviceId,
      engine: cameraEngine(navigator.userAgent),
    })
  )
  useEffect(() => {
    void media.open(true)
    // Closing the window only hides it in the tray. Nothing is running yet, so
    // the camera light must not stay on behind it.
    let cameraWas = true
    const stopWatching = watchHidden((hidden) => {
      if (media.inCall()) return
      if (hidden) {
        cameraWas = media.state.getState().cameraOn
        media.close()
      } else {
        void media.open(cameraWas)
      }
    })
    return () => {
      stopWatching()
      if (!media.inCall()) media.close()
    }
  }, [media])

  const { cameraOn, preview, mic, cameraError, micError } = useStore(
    media.state
  )
  const myName = useIdentityStore((state) => state.identity?.display_name)
  // The Linux build has no echo cancellation, so an open microphone next to
  // speakers would send everyone's voice back to them.
  const [micOn, setMicOn] = useState(() => !isWebKitGtk(navigator.userAgent))
  const [starting, setStarting] = useState(false)

  const [toggles] = useState(() => ({
    mic: () => {
      if (media.state.getState().mic !== 'failed') {
        setMicOn((on) => !on)
        return
      }
      // It was blocked or missing. Pressing the button asks for it again.
      setMicOn(true)
      void media.openMic()
    },
    camera: () => void media.setCamera(!media.state.getState().cameraOn),
  }))
  useCallShortcuts(toggles.mic, toggles.camera)

  const start = async () => {
    setStarting(true)
    if (!(await onStart(media, micOn))) setStarting(false)
  }

  const copy = strings.call.lobby
  const words = deviceErrorCopy({ cameraError, micError })
  const micShown = micOn && mic !== 'failed'
  return (
    <OnboardingStep
      ariaLabel={copy.ariaLabel}
      title={copy.title}
      dialogue={
        <DialogueBox sprite={words ? 'warning' : 'headphones'} live>
          {words ? (
            <DialogueText text={words.title} detail={words.body} />
          ) : (
            <IntentText intent={intent} cameraOn={cameraOn} micOn={micShown} />
          )}
        </DialogueBox>
      }
      secondaryAction={{ label: copy.backCta, onClick: onBack }}
      primaryAction={{
        label: starting
          ? copy.joining
          : intent.kind === 'join'
            ? copy.joinCta
            : copy.startCta,
        onClick: () => void start(),
        busy: starting,
      }}
    >
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
        <CallTile
          name={strings.call.you}
          avatarName={myName}
          stream={preview}
          cameraOff={!cameraOn}
          mirrored
          micOn={micShown}
          status={
            cameraOn
              ? preview
                ? undefined
                : copy.cameraStarting
              : copy.cameraOff
          }
          className="w-full"
        />
        <div className="flex items-center gap-2">
          <MicButton on={micShown} onToggle={toggles.mic} />
          <CameraButton on={cameraOn} onToggle={toggles.camera} />
        </div>
      </div>
    </OnboardingStep>
  )
}

function IntentText({
  intent,
  cameraOn,
  micOn,
}: {
  intent: CallLobbyIntent
  cameraOn: boolean
  micOn: boolean
}) {
  const copy = strings.call.lobby
  if (intent.kind === 'join') {
    return (
      <DialogueText
        text={copy.joinFriend(intent.name)}
        detail={
          copy.joinDetail[
            cameraOn && micOn
              ? 'both'
              : cameraOn
                ? 'camera'
                : micOn
                  ? 'mic'
                  : 'neither'
          ]
        }
      />
    )
  }
  if (intent.kind === 'call') {
    return (
      <DialogueText
        text={copy.callFriend(intent.name)}
        detail={copy.callFriendDetail}
      />
    )
  }
  return <DialogueText text={copy.newCall} detail={copy.newCallDetail} />
}
