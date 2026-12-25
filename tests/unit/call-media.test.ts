import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { createCallMedia, type CallMedia } from '@/features/call/callMedia'
import { deviceErrorCopy } from '@/features/call/deviceErrorCopy'

import { FakeStream, FakeTrack, settle } from './call-fakes'

type Request = {
  constraints: MediaStreamConstraints
  give: (...tracks: FakeTrack[]) => Promise<void>
  refuse: (name: string) => Promise<void>
}

let requests: Request[]
let media: CallMedia

beforeEach(() => {
  vi.stubGlobal('MediaStream', FakeStream)
  requests = []
  media = createCallMedia({
    micDeviceId: 'headset',
    engine: 'chromium',
    getUserMedia: (constraints) =>
      new Promise((resolve, reject) => {
        requests.push({
          constraints,
          give: (...tracks) => {
            resolve(new FakeStream(tracks) as unknown as MediaStream)
            return settle() as Promise<void>
          },
          refuse: (name) => {
            reject(new DOMException('no', name))
            return settle() as Promise<void>
          },
        })
      }),
  })
})
afterEach(() => vi.unstubAllGlobals())

const mic = () => new FakeTrack('audio', { deviceId: 'headset' })
const cam = () => new FakeTrack('video')
const sending = () => (media.faces as unknown as FakeStream).getTracks()

describe('the lobby', () => {
  test('opens both devices in one request, and the voice stays off', async () => {
    void media.open(true)
    expect(requests).toHaveLength(1)
    expect(requests[0]!.constraints).toMatchObject({
      audio: { deviceId: { ideal: 'headset' } },
      video: { width: { ideal: 640 }, height: { ideal: 360 } },
    })
    const voice = mic()
    await requests[0]!.give(voice, cam())
    expect(media.state.getState()).toMatchObject({
      cameraOn: true,
      mic: 'ready',
      micDeviceId: 'headset',
    })
    expect(voice.enabled).toBe(false)
  })

  test('without a camera you still get a microphone', async () => {
    void media.open(true)
    await requests[0]!.refuse('NotFoundError')
    const [, first, second] = requests
    const audio = first!.constraints.audio ? first! : second!
    const video = first!.constraints.audio ? second! : first!
    await audio.give(mic())
    await video.refuse('NotFoundError')
    expect(media.state.getState()).toMatchObject({
      cameraOn: false,
      mic: 'ready',
      cameraError: 'NotFoundError',
      micError: null,
    })
  })

  test('closing it while the devices open releases them', async () => {
    void media.open(true)
    media.close()
    const [voice, face] = [mic(), cam()]
    await requests[0]!.give(voice, face)
    expect([voice.readyState, face.readyState]).toEqual(['ended', 'ended'])
    expect(sending()).toEqual([])
  })

  test('can be opened again after closing, as React does in development', async () => {
    void media.open(true)
    media.close()
    void media.open(true)
    await requests[1]!.give(mic(), cam())
    expect(sending()).toHaveLength(2)
  })
})

describe('the camera', () => {
  async function opened() {
    void media.open(true)
    const face = cam()
    await requests[0]!.give(mic(), face)
    return face
  }

  test('off stops the device at once', async () => {
    const face = await opened()
    void media.setCamera(false)
    expect(face.readyState).toBe('ended')
    expect(media.state.getState().preview).toBeNull()
  })

  test('off, then on, then off while it opens stays off', async () => {
    await opened()
    void media.setCamera(false)
    void media.setCamera(true)
    void media.setCamera(false)
    const late = cam()
    await requests[1]!.give(late)
    expect(late.readyState).toBe('ended')
    expect(media.state.getState().cameraOn).toBe(false)
  })

  test('switched off before the lobby opened it never comes on', async () => {
    void media.open(true)
    void media.setCamera(false)
    const face = cam()
    await requests[0]!.give(mic(), face)
    expect(face.readyState).toBe('ended')
    expect(media.state.getState().mic).toBe('ready')
  })

  test('unplugged, it says so and friends are told', async () => {
    const face = await opened()
    const tracksChanged = vi.fn(async () => {})
    media.attach({ micLive: () => true, tracksChanged })
    face.lose()
    expect(media.state.getState()).toMatchObject({
      cameraOn: false,
      preview: null,
      cameraError: 'NotReadableError',
    })
    expect(tracksChanged).toHaveBeenCalledOnce()
  })

  test('opened after someone started presenting comes up small', async () => {
    await opened()
    void media.setCamera(false)
    void media.setCamera(true)
    media.setCameraSize('thumbnail')
    const face = cam()
    await requests[1]!.give(face)
    expect(face.constraints).toEqual([
      expect.objectContaining({ width: { ideal: 320 } }),
    ])
  })
})

test('a camera that opened small grows if the presentation ended meanwhile', async () => {
  media.setCameraSize('thumbnail')
  void media.setCamera(true)
  media.setCameraSize('tile')
  const face = cam()
  await requests[0]!.give(face)
  expect(face.constraints).toEqual([
    expect.objectContaining({ width: { ideal: 640 } }),
  ])
})

describe('the words for a device that failed', () => {
  test('name only that device', () => {
    const blocked = 'NotAllowedError'
    const title = (cameraError: string | null, micError: string | null) =>
      deviceErrorCopy({ cameraError, micError })?.title
    expect(title(null, null)).toBeUndefined()
    expect(title(blocked, null)).toBe("StudyVis can't use your camera.")
    expect(title(null, blocked)).toBe("StudyVis can't use your microphone.")
    expect(title(blocked, blocked)).toBe(
      "StudyVis can't use your camera or microphone."
    )
  })
})

describe('the microphone', () => {
  test('that opens during the call takes the state of the button', async () => {
    let live = true
    media.attach({ micLive: () => live, tracksChanged: async () => {} })
    void media.openMic()
    const voice = mic()
    await requests[0]!.give(voice)
    expect(voice.enabled).toBe(true)
    live = false
    void media.swapMic('usb')
    const next = mic()
    await requests[1]!.give(next)
    expect(next.enabled).toBe(false)
    expect(voice.readyState).toBe('ended')
    expect(sending()).toEqual([next])
  })
})

test('ending the call stops everything', async () => {
  void media.open(true)
  const [voice, face] = [mic(), cam()]
  await requests[0]!.give(voice, face)
  media.attach({ micLive: () => true, tracksChanged: async () => {} })
  expect(media.inCall()).toBe(true)
  media.close()
  expect(media.inCall()).toBe(false)
  expect([voice.readyState, face.readyState]).toEqual(['ended', 'ended'])
  expect(sending()).toEqual([])
})
