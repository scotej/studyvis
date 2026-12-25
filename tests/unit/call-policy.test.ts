import { describe, expect, test } from 'vitest'

import {
  CAMERA_CAPTURE,
  cameraConstraints,
  cameraEngine,
  cameraLimits,
  SCREEN_MAX_SIZE,
  screenCodecOrder,
  screenLimits,
} from '@/features/call/callPolicy'

describe('what a call sends', () => {
  test('Chromium crops the camera to a tile; WebKit uses a size cameras have', () => {
    for (const { width, height } of Object.values(CAMERA_CAPTURE.chromium)) {
      expect(width / height).toBeCloseTo(16 / 9)
    }
    for (const { width, height } of Object.values(CAMERA_CAPTURE.webkit)) {
      expect(width / height).toBeCloseTo(4 / 3)
    }
  })

  test.each([
    [
      'chromium',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Safari/537.36 Edg/160.0.0.0',
    ],
    [
      'webkit',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
    ],
    [
      'webkit',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15',
    ],
  ])('%s is recognised', (engine, userAgent) => {
    expect(cameraEngine(userAgent)).toBe(engine)
  })

  test('size and frame rate are always asked for together', () => {
    // WebKit drops its frame rate default once a size is named.
    expect(Object.keys(cameraConstraints('tile', 'webkit')).sort()).toEqual([
      'frameRate',
      'height',
      'width',
    ])
  })

  test('each extra viewer lowers what every viewer gets', () => {
    const faces = [1, 2, 3].map((n) => cameraLimits('tile', n).maxBitrate)
    const screens = [1, 2, 3].map((n) => screenLimits(n, {}).maxBitrate)
    for (const rates of [faces, screens]) {
      expect(rates).toEqual([...rates].sort((a, b) => b - a))
      expect(new Set(rates).size).toBe(3)
    }
  })

  test('nobody yet and more than the room holds still give a limit', () => {
    expect(cameraLimits('tile', 0)).toEqual(cameraLimits('tile', 1))
    expect(cameraLimits('tile', 9)).toEqual(cameraLimits('tile', 3))
  })

  test('a capture that ignored the size cap is scaled down to it', () => {
    expect(screenLimits(1, SCREEN_MAX_SIZE).scaleResolutionDownBy).toBe(1)
    expect(
      screenLimits(1, { width: 1280, height: 720 }).scaleResolutionDownBy
    ).toBe(1)
    expect(
      screenLimits(1, { width: 5120, height: 2880 }).scaleResolutionDownBy
    ).toBeCloseTo(5120 / 1920)
    expect(
      screenLimits(1, { width: 1440, height: 2560 }).scaleResolutionDownBy
    ).toBeCloseTo(2560 / 1200)
  })

  test('H.264 goes first and no codec is lost', () => {
    const codecs = [
      'video/VP8',
      'video/rtx',
      'video/H264',
      'video/VP9',
      'video/h264',
    ].map((mimeType) => ({ mimeType }))
    const ordered = screenCodecOrder(codecs)
    expect(ordered.map((codec) => codec.mimeType)).toEqual([
      'video/H264',
      'video/h264',
      'video/VP8',
      'video/rtx',
      'video/VP9',
    ])
    // The browser compares the objects it handed out.
    expect(new Set(ordered)).toEqual(new Set(codecs))
  })
})
