import { type ReactNode, type Ref } from 'react'
import {
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  ScreenShareIcon,
  ScreenShareOffIcon,
  UserPlusIcon,
  VideoIcon,
  VideoOffIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { strings } from '@/strings'

import { CALL_SHORTCUTS, shortcutLabel } from './shortcuts'

export type CallBarProps = {
  micOn: boolean
  cameraOn: boolean
  presenting: boolean
  onToggleMic: () => void
  onToggleCamera: () => void
  onTogglePresenting: () => void
  onLeave: () => void
  // Only the person who started the call can add others.
  onAddPeople?: () => void
  // Device menus, on the left.
  devices?: ReactNode
  presentRef?: Ref<HTMLButtonElement>
}

// The controls stay in one place whatever is on the screen: nothing in the
// middle group changes size, so Leave never moves under the mouse.
export function CallBar({
  micOn,
  cameraOn,
  presenting,
  onToggleMic,
  onToggleCamera,
  onTogglePresenting,
  onLeave,
  onAddPeople,
  devices,
  presentRef,
}: CallBarProps) {
  const copy = strings.call
  return (
    <footer
      aria-label={copy.controlsAriaLabel}
      className="grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 bg-bg-side px-4"
    >
      <div className="flex min-w-0 items-center gap-1">{devices}</div>
      <div className="flex items-center gap-2">
        <MicButton on={micOn} onToggle={onToggleMic} />
        <CameraButton on={cameraOn} onToggle={onToggleCamera} />
        <Button
          ref={presentRef}
          variant="outline"
          size="icon-lg"
          aria-pressed={presenting}
          aria-label={copy.present}
          title={copy.present}
          onClick={onTogglePresenting}
        >
          {presenting ? (
            <ScreenShareOffIcon className="size-5" />
          ) : (
            <ScreenShareIcon className="size-5" />
          )}
        </Button>
        <Button
          variant="destructive"
          size="lg"
          onClick={onLeave}
          className="ml-4"
        >
          <PhoneOffIcon /> {copy.leaveCta}
        </Button>
      </div>
      <div className="flex min-w-0 items-center justify-end">
        {onAddPeople ? (
          <Button variant="ghost" onClick={onAddPeople} aria-haspopup="dialog">
            <UserPlusIcon /> {copy.addPeople}
          </Button>
        ) : null}
      </div>
    </footer>
  )
}

type ToggleProps = { on: boolean; onToggle: () => void }

export function MicButton({ on, onToggle }: ToggleProps) {
  return (
    <Button
      variant="outline"
      size="icon-lg"
      aria-pressed={on}
      aria-label={strings.call.mic}
      aria-keyshortcuts={CALL_SHORTCUTS.mic.aria}
      title={strings.call.withShortcut(
        strings.call.mic,
        shortcutLabel(CALL_SHORTCUTS.mic)
      )}
      onClick={onToggle}
    >
      {on ? <MicIcon className="size-5" /> : <MicOffIcon className="size-5" />}
    </Button>
  )
}

export function CameraButton({ on, onToggle }: ToggleProps) {
  return (
    <Button
      variant="outline"
      size="icon-lg"
      aria-pressed={on}
      aria-label={strings.call.camera}
      aria-keyshortcuts={CALL_SHORTCUTS.camera.aria}
      title={strings.call.withShortcut(
        strings.call.camera,
        shortcutLabel(CALL_SHORTCUTS.camera)
      )}
      onClick={onToggle}
    >
      {on ? (
        <VideoIcon className="size-5" />
      ) : (
        <VideoOffIcon className="size-5" />
      )}
    </Button>
  )
}
