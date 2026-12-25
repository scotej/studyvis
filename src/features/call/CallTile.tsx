import { AudioLinesIcon, MicOffIcon } from 'lucide-react'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import { useMediaStream } from './useMediaStream'

export type CallTileProps = {
  name: string
  // Whose initials to draw when `name` isn't one, as with "You".
  avatarName?: string
  // Drawn without sound. Voices play from their own elements, so a tile can
  // come and go as the layout changes.
  stream: MediaStream | null
  cameraOff?: boolean
  // Your own camera, the way a mirror shows you.
  mirrored?: boolean
  micOn: boolean
  speaking?: boolean
  // Why there is no picture, when it isn't just a camera that is off.
  status?: string
  className?: string
}

// One face. A plain rectangle on purpose: `pixel-notch` clips the video, which
// takes it off the browser's cheap path and about doubled the GPU work of a
// tile. The frame is the figure showing around the picture, not a layer on top
// of it (DESIGN-SYSTEM.md §8.6).
export function CallTile({
  name,
  avatarName = name,
  stream,
  cameraOff = false,
  mirrored = false,
  micOn,
  speaking = false,
  status,
  className,
}: CallTileProps) {
  const bindVideo = useMediaStream(stream)
  const showVideo = stream !== null && !cameraOff
  return (
    <figure
      data-testid="call-tile"
      data-camera-off={cameraOff ? 'true' : undefined}
      data-speaking={speaking ? 'true' : undefined}
      className={cn(
        'relative aspect-video overflow-hidden p-0.5',
        speaking ? 'bg-accent-default' : 'bg-border-subtle',
        className
      )}
    >
      {showVideo ? (
        <video
          ref={bindVideo}
          autoPlay
          playsInline
          muted
          className={cn(
            'size-full bg-bg-sunk object-cover',
            mirrored && '-scale-x-100'
          )}
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 bg-bg-sunk pb-4">
          <Avatar size="lg" aria-hidden="true">
            <AvatarFallback>
              {avatarName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {status ? (
            <span className="text-sm text-text-secondary">{status}</span>
          ) : (
            <span className="sr-only">
              {strings.session.camera.offTileLabel}
            </span>
          )}
        </div>
      )}
      <figcaption className="absolute bottom-0.5 left-0.5 flex h-7 max-w-full items-center gap-1.5 bg-bg-side px-2 text-xs font-medium text-text-primary">
        {micOn ? null : (
          <MicOffIcon
            role="img"
            aria-label={strings.call.micOff}
            className="size-3.5 shrink-0 text-text-secondary"
          />
        )}
        <span className="truncate" title={name}>
          {name}
        </span>
        {speaking ? (
          <AudioLinesIcon
            role="img"
            aria-label={strings.call.speaking}
            className="size-3.5 shrink-0 text-accent-value"
          />
        ) : null}
      </figcaption>
    </figure>
  )
}
