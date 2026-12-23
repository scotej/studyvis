import { useEffect, useRef } from 'react'
import {
  MaximizeIcon,
  MonitorIcon,
  TriangleAlertIcon,
  Volume2Icon,
} from 'lucide-react'

import { Sprite } from '@/components/Sprite'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { SpriteName } from '@/design/sprites'
import { cn } from '@/lib/utils'
import { strings } from '@/strings'

import { FocusIndicator, type FocusState } from './FocusIndicator'
import { PttIndicator } from './PttIndicator'

// #96 — a screen tile carries someone's shared display rather than their face.
// It is the same tile shape (so the grid stays one rhythm) with the
// person-specific affordances dropped: no focus verdict, no PTT, no volume, and
// `object-contain` because cropping a screen loses the part being pointed at.
export type VideoTileVariant = 'camera' | 'screen'

export type VideoTileProps = {
  name: string
  stream: MediaStream | null
  variant?: VideoTileVariant
  // Opens the full-size viewer for a remote camera or a shared screen.
  onExpand?: () => void
  state?: FocusState
  ptt?: boolean
  isLocal?: boolean
  mutePlayback?: boolean
  // V2-P6 — when the tile is in `alerted` state, the off-task user's
  // reasoning text is shown across the top of the tile. Visible to all
  // peers (the carryover spec: "the off-task user's tile shows the
  // reasoning text inline"). Ignored when `state !== 'alerted'`.
  alertReasoning?: string
  // S3 — explicit "camera off" presentation. For the local tile this reflects
  // the user's own toggle; for a peer tile it reflects the peer's broadcast
  // camera state. We render a calm placeholder (a picture and a caption)
  // instead of the frozen last frame a disabled MediaStreamTrack leaves behind.
  cameraOff?: boolean
  // #515 — the person is pairing or reconnecting a browser companion. Shown in
  // place of the camera-off placeholder so friends know the camera is coming.
  companionSetup?: boolean
  // S4 — audio output routing. Applied via HTMLMediaElement.setSinkId when the
  // engine supports it (macOS WKWebView does NOT — we feature-detect and the
  // picker that feeds this is hidden there, so an unset/unsupported sinkId is
  // a harmless no-op). Ignored on the local tile, which is always muted.
  sinkId?: string
  // S4 — per-tile playback volume in [0, 1], local-only (never broadcast).
  // Renders an accessible slider on the name plate of non-local tiles.
  volume?: number
  onVolumeChange?: (volume: number) => void
  className?: string
}

// One peer's video tile (DESIGN-SYSTEM.md §4 + §8.3). Local tiles are always
// muted at the <video> element level — your own audio plays through your
// speakers as the live mic, not echoed back from your <video>.
export function VideoTile({
  name,
  stream,
  variant = 'camera',
  onExpand,
  state,
  ptt = false,
  isLocal = false,
  mutePlayback = false,
  alertReasoning,
  cameraOff = false,
  companionSetup = false,
  sinkId,
  volume,
  onVolumeChange,
  className,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const isScreen = variant === 'screen'
  // Camera-off does NOT coerce the focus state to 'offline': that would mask a
  // broadcast off-task alert (and its reasoning) and the F4 connecting/failed
  // transport states on an otherwise-connected peer. The camera-off overlay
  // below is the sole carrier of the camera-off presentation; the indicator
  // keeps reporting the real state.
  const resolvedState: FocusState = state ?? (stream ? 'online' : 'offline')
  const isAlerted = resolvedState === 'alerted'
  const placeholder = cameraOff || companionSetup

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    if (el.srcObject !== stream) el.srcObject = stream
  }, [stream])

  // S4 — route playback to the chosen output device when supported. setSinkId
  // is absent in macOS WKWebView, so feature-detect rather than assume; a
  // missing/unsupported method degrades to the system default silently.
  useEffect(() => {
    const el = videoRef.current
    if (!el || isLocal || sinkId == null) return
    const withSink = el as HTMLVideoElement & {
      setSinkId?: (id: string) => Promise<void>
    }
    if (typeof withSink.setSinkId !== 'function') return
    void withSink.setSinkId(sinkId).catch(() => {
      // Device may have been unplugged between enumeration and apply; ignore.
    })
  }, [sinkId, isLocal, stream])

  useEffect(() => {
    const el = videoRef.current
    if (!el || isLocal || volume == null) return
    el.volume = Math.max(0, Math.min(1, volume))
  }, [volume, isLocal, stream])

  // With no picture to show, the tile says what it is waiting for instead.
  const empty = emptyTile(resolvedState, {
    companionSetup,
    cameraOff,
    waitingForVideo: stream === null && !isScreen,
    isLocal,
  })
  const reasoning = isAlerted ? alertReasoning : undefined
  // Words for a state the video would otherwise carry by its mark alone. The
  // indicator already has the same accessible name, so they are visual only.
  const stateCaption =
    !isScreen && !empty && !reasoning && CAPTIONED_STATES.has(resolvedState)
      ? stateLabel(resolvedState)
      : null

  return (
    <figure
      className={cn(
        'group pixel-notch relative flex aspect-video flex-col overflow-hidden bg-bg-sunk',
        className
      )}
      // #95 — a tile has no size of its own any more: VideoGrid measures its
      // slot and gives every tile a width, and `aspect-video` does the rest.
      // The old inline min/max height fought that — a min-height plus an aspect
      // ratio re-derives the WIDTH (180 → 320), so a tile the grid had sized at
      // 312 burst out of its slot and overflowed the row.
      data-testid="video-tile"
      data-state={resolvedState}
      data-variant={variant}
      data-camera-off={placeholder ? 'true' : undefined}
      data-companion-setup={companionSetup ? 'true' : undefined}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        // A screen tile never carries audio (the share is requested video-only)
        // and muting it defensively keeps a peer who publishes one anyway from
        // echoing against the live mic.
        muted={isLocal || isScreen || mutePlayback}
        className={cn(
          'h-full w-full',
          // Cropping a screen loses whatever the person is pointing at; letter-
          // boxing it inside the tile does not.
          isScreen ? 'object-contain' : 'object-cover',
          // Keep the element mounted (so the track stays bound) but hide the
          // frozen frame behind the camera-off placeholder.
          placeholder && 'invisible'
        )}
      />
      {empty ? (
        <div className="pointer-events-none absolute inset-0 @container bg-bg-sunk text-text-secondary">
          {/* On a phone there is only room for the words above the name. */}
          <div className="flex h-full flex-col items-center justify-center gap-2 px-2 pb-10 text-center">
            <Sprite
              name={empty.sprite}
              size="lg"
              className={cn(
                empty.label && '@max-3xs:hidden',
                empty.off && 'grayscale'
              )}
            />
            {empty.label ? (
              <span
                className="text-sm font-medium"
                aria-hidden={empty.labelIsState || undefined}
              >
                {empty.label}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      {reasoning ? (
        <div
          role="note"
          aria-label={strings.session.offTaskNoteAriaLabel}
          data-testid="alert-reasoning"
          className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 bg-bg-danger px-3.5 py-2 text-xs text-text-primary"
        >
          <TriangleAlertIcon
            aria-hidden="true"
            className="mt-px size-4 shrink-0 text-status-alerted"
          />
          <p className="line-clamp-2 min-w-0">
            <span className="font-semibold text-status-alerted">
              {strings.session.offTaskNoteLead}
            </span>{' '}
            {reasoning}
          </p>
        </div>
      ) : null}
      <figcaption className="absolute inset-x-0 bottom-0 @container bg-overlay-glass">
        <div className="flex min-h-10 items-center justify-between gap-3 px-3.5 py-1.5 @max-3xs:gap-2 @max-3xs:px-2.5">
          <div className="flex min-w-0 items-center gap-2">
            {isScreen ? (
              <MonitorIcon
                className="size-3.5 shrink-0 text-text-secondary"
                aria-hidden="true"
              />
            ) : (
              <FocusIndicator state={resolvedState} />
            )}
            <span
              className="truncate text-sm font-semibold text-text-primary"
              title={name}
            >
              {name}
            </span>
            {stateCaption ? (
              <span
                aria-hidden="true"
                className="shrink-0 text-xs text-text-secondary"
              >
                {stateCaption}
              </span>
            ) : null}
            {isScreen ? null : (
              <PttIndicator active={ptt} scope={isLocal ? 'self' : 'peer'} />
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isScreen && !isLocal && volume != null && onVolumeChange ? (
              <span className="flex items-center gap-2 text-text-secondary">
                <Volume2Icon
                  className="size-3.5 shrink-0 @max-3xs:hidden"
                  aria-hidden="true"
                />
                <Slider
                  aria-label={strings.session.output.volumeAriaLabel(name)}
                  value={[Math.round(volume * 100)]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(next) => {
                    const v = next[0]
                    if (typeof v === 'number') onVolumeChange(v / 100)
                  }}
                  className="w-16 @max-3xs:w-10"
                />
              </span>
            ) : null}
            {onExpand && stream && !placeholder && (isScreen || !isLocal) ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onExpand}
                aria-haspopup="dialog"
                aria-label={strings.session.screenShare.expandAriaLabel(name)}
                className="text-text-secondary"
              >
                <MaximizeIcon />
              </Button>
            ) : null}
          </div>
        </div>
      </figcaption>
      {/* The frame is an inset shadow, which the video would cover if it were
          drawn on the figure, so it has a layer of its own on top. */}
      <span
        aria-hidden="true"
        className={cn(
          'pixel-notch pointer-events-none absolute inset-0',
          isAlerted
            ? 'edge-status-alerted'
            : ptt && !isScreen
              ? 'edge-accent-default'
              : 'edge-border-default'
        )}
      />
    </figure>
  )
}

const CAPTIONED_STATES: ReadonlySet<FocusState> = new Set([
  'alerted',
  'warning',
  'on_break',
  'connecting',
  'reconnecting',
  'failed',
])

function stateLabel(state: FocusState): string {
  return strings.session.focusStates[state === 'on_break' ? 'onBreak' : state]
}

type EmptyTile = {
  sprite: SpriteName
  // Nothing is on its way, so the picture loses its color.
  off?: boolean
  label?: string
  // The label repeats the focus indicator's accessible name.
  labelIsState?: boolean
}

function emptyTile(
  state: FocusState,
  tile: {
    companionSetup: boolean
    cameraOff: boolean
    waitingForVideo: boolean
    isLocal: boolean
  }
): EmptyTile | null {
  if (tile.companionSetup)
    return {
      sprite: 'companion',
      label: strings.session.camera.companionTileLabel,
    }
  if (tile.cameraOff)
    return {
      sprite: 'camera',
      off: true,
      label: strings.session.camera.offTileLabel,
    }
  if (!tile.waitingForVideo) return null
  // Your own camera before it starts, or while the banner above the grid
  // explains why it can't. "Offline" would be wrong here.
  if (tile.isLocal) return { sprite: 'camera', off: true }
  return {
    sprite: 'network',
    off: state === 'failed' || state === 'offline',
    label: stateLabel(state),
    labelIsState: true,
  }
}
