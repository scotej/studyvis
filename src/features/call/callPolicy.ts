// What a call captures and sends. Every viewer costs one more encode of each
// picture (the room is a mesh), so the limits follow how many are watching and
// how large the picture is drawn at the other end.

export type CameraSize = 'tile' | 'thumbnail'

export type CameraEngine = 'chromium' | 'webkit'

type Capture = { width: number; height: number }

// `thumbnail` is the rail beside a shared screen.
//
// A tile is 16:9, and Chromium crops a camera to that for almost nothing, which
// saves encoding the quarter of a 4:3 frame that a tile cuts off. WebKit has no
// such size to offer: it opens the camera at 1280x720 and shrinks every frame,
// at more than twice the cost of the plain 4:3 mode.
export const CAMERA_CAPTURE: Record<
  CameraEngine,
  Record<CameraSize, Capture>
> = {
  chromium: {
    tile: { width: 640, height: 360 },
    thumbnail: { width: 320, height: 180 },
  },
  webkit: {
    tile: { width: 640, height: 480 },
    thumbnail: { width: 320, height: 240 },
  },
}
const CAMERA_FRAME_RATE: Record<CameraSize, number> = {
  tile: 24,
  thumbnail: 15,
}

export function cameraEngine(userAgent: string): CameraEngine {
  return /Chrome\//.test(userAgent) ? 'chromium' : 'webkit'
}

// The runtime the Linux app ships. It has no echo cancellation and no H.264, and
// it renumbers payload types when a codec order is set.
export function isWebKitGtk(userAgent: string): boolean {
  return /Linux/.test(userAgent) && cameraEngine(userAgent) === 'webkit'
}

// Large enough to read, and bounds what a 4K or 5K desktop costs per viewer.
export const SCREEN_MAX_SIZE = { width: 1920, height: 1200 }

const SCREEN_FRAME_RATE = 15

// Per viewer, for one, two and three of them.
const CAMERA_BITRATE = [600_000, 450_000, 350_000] as const
const THUMBNAIL_BITRATE = 150_000
const SCREEN_BITRATE = [4_000_000, 2_500_000, 2_000_000] as const

export type SenderLimits = {
  maxBitrate: number
  maxFramerate: number
  scaleResolutionDownBy: number
  degradationPreference?: RTCDegradationPreference
}

function perViewer(rates: readonly number[], viewers: number): number {
  return rates[Math.min(Math.max(viewers, 1), rates.length) - 1]!
}

export function cameraConstraints(
  size: CameraSize,
  engine: CameraEngine
): MediaTrackConstraints {
  const { width, height } = CAMERA_CAPTURE[engine][size]
  // WebKit drops its own frame rate default as soon as a size is named, so all
  // three always go together.
  return {
    width: { ideal: width },
    height: { ideal: height },
    frameRate: { ideal: CAMERA_FRAME_RATE[size] },
  }
}

export function cameraLimits(size: CameraSize, viewers: number): SenderLimits {
  return {
    maxBitrate:
      size === 'thumbnail'
        ? THUMBNAIL_BITRATE
        : perViewer(CAMERA_BITRATE, viewers),
    maxFramerate: CAMERA_FRAME_RATE[size],
    scaleResolutionDownBy: 1,
  }
}

export function screenLimits(
  viewers: number,
  captured: { width?: number; height?: number }
): SenderLimits {
  return {
    maxBitrate: perViewer(SCREEN_BITRATE, viewers),
    maxFramerate: SCREEN_FRAME_RATE,
    // Normally 1, because the capture already fits. An engine that ignores the
    // capture limit is brought down to size here instead.
    scaleResolutionDownBy: Math.max(
      1,
      (captured.width ?? 0) / SCREEN_MAX_SIZE.width,
      (captured.height ?? 0) / SCREEN_MAX_SIZE.height
    ),
    // Text has to stay sharp, so frames give way first.
    degradationPreference: 'maintain-resolution',
  }
}

export function isH264(codec: { mimeType: string }): boolean {
  return codec.mimeType.toLowerCase() === 'video/h264'
}

// Chromium offers VP8 first, which has no hardware encoder and costs many times
// as much as H.264 for a full screen. Only the order changes: a friend whose
// build has no H.264 still finds a codec in the list.
export function screenCodecOrder<T extends { mimeType: string }>(
  codecs: readonly T[]
): T[] {
  return [...codecs.filter(isH264), ...codecs.filter((codec) => !isH264(codec))]
}
