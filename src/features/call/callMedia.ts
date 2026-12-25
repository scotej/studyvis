// Your own camera and microphone, from the lobby to the end of the call. The
// lobby opens them and the call takes the same object over, so joining never
// waits for a device.

import { createStore, type StoreApi } from 'zustand/vanilla'

import { logger } from '@/lib/log'
import { stopMediaStream } from '@/lib/media'

import {
  cameraConstraints,
  type CameraEngine,
  type CameraSize,
} from './callPolicy'

const log = logger.child('call.media')

export type CallMediaState = {
  // What you asked for. The light may still be coming on.
  cameraOn: boolean
  // The live camera for your own tile. Null while it is off or starting.
  preview: MediaStream | null
  mic: 'opening' | 'ready' | 'failed'
  micDeviceId: string | null
  // DOMException names, for deviceErrorCopy. Null while a device works or
  // hasn't been asked for.
  cameraError: string | null
  micError: string | null
}

export type CallMedia = {
  state: StoreApi<CallMediaState>
  // The stream friends receive. The object never changes, only its tracks.
  faces: MediaStream
  open: (camera: boolean) => Promise<void>
  openMic: () => Promise<boolean>
  setCamera: (on: boolean) => Promise<void>
  setCameraSize: (size: CameraSize) => void
  swapMic: (deviceId: string) => Promise<void>
  // The call plugs itself in here and owns the devices from then on. In the
  // lobby nobody hears you and nothing is sent.
  attach: (hooks: CallMediaHooks) => void
  inCall: () => boolean
  close: () => void
}

export type CallMediaHooks = {
  micLive: () => boolean
  tracksChanged: () => Promise<void>
}

export type CallMediaDeps = {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>
  micDeviceId: string | null
  engine: CameraEngine
}

const LOBBY_HOOKS: CallMediaHooks = {
  micLive: () => false,
  tracksChanged: () => Promise.resolve(),
}

export function createCallMedia({
  getUserMedia,
  micDeviceId,
  engine,
}: CallMediaDeps): CallMedia {
  const faces = new MediaStream()
  const state = createStore<CallMediaState>(() => ({
    cameraOn: false,
    preview: null,
    mic: 'opening',
    micDeviceId: null,
    cameraError: null,
    micError: null,
  }))
  let hooks = LOBBY_HOOKS
  let cameraSize: CameraSize = 'tile'
  // Opening a device takes a while. Whatever was asked for last wins, and
  // closing counts as asking.
  let cameraTurn = 0
  let micTurn = 0

  const micConstraints = (): MediaTrackConstraints | boolean =>
    micDeviceId ? { deviceId: { ideal: micDeviceId } } : true

  const takeCamera = (track: MediaStreamTrack, openedAs: CameraSize) => {
    track.addEventListener('ended', () => {
      // Unplugged, or taken by another app. stop() does not fire this.
      if (!faces.getTracks().includes(track)) return
      log.warn('camera.lost')
      faces.removeTrack(track)
      state.setState({
        cameraOn: false,
        preview: null,
        cameraError: 'NotReadableError',
      })
      void hooks.tracksChanged()
    })
    faces.addTrack(track)
    // Someone may have started or stopped sharing while it was opening.
    if (cameraSize !== openedAs) resizeCamera(track)
    state.setState({ preview: new MediaStream([track]) })
  }

  const takeMic = (track: MediaStreamTrack) => {
    for (const previous of faces.getAudioTracks()) {
      faces.removeTrack(previous)
      previous.stop()
    }
    track.addEventListener('ended', () => {
      if (!faces.getTracks().includes(track)) return
      log.warn('mic.lost')
      faces.removeTrack(track)
      state.setState({ mic: 'failed', micError: 'NotReadableError' })
      void hooks.tracksChanged()
    })
    track.enabled = hooks.micLive()
    faces.addTrack(track)
    state.setState({
      mic: 'ready',
      micDeviceId: track.getSettings().deviceId ?? null,
    })
  }

  const resizeCamera = (track: MediaStreamTrack) => {
    void track
      .applyConstraints(cameraConstraints(cameraSize, engine))
      .catch((err) => log.debug('camera.resize_failed', { err }))
  }

  const fail = (device: 'camera' | 'mic', err: unknown): string => {
    const name = errorName(err)
    log.warn('device.open_failed', { device, name })
    return name
  }

  const openMic = async (): Promise<boolean> => {
    const turn = ++micTurn
    state.setState({ mic: 'opening', micError: null })
    try {
      const stream = await getUserMedia({ audio: micConstraints() })
      const track = stream.getAudioTracks()[0]
      if (turn !== micTurn || !track) {
        stopMediaStream(stream)
        return false
      }
      takeMic(track)
      await hooks.tracksChanged()
      return true
    } catch (err) {
      const name = fail('mic', err)
      if (turn === micTurn) state.setState({ mic: 'failed', micError: name })
      return false
    }
  }

  const setCamera = async (on: boolean): Promise<void> => {
    const turn = ++cameraTurn
    if (!on) {
      state.setState({ cameraOn: false, preview: null })
      for (const track of faces.getVideoTracks()) {
        faces.removeTrack(track)
        track.stop()
      }
      await hooks.tracksChanged()
      return
    }
    state.setState({ cameraOn: true, cameraError: null })
    if (faces.getVideoTracks().length > 0) return
    const size = cameraSize
    try {
      const stream = await getUserMedia({
        video: cameraConstraints(size, engine),
      })
      const track = stream.getVideoTracks()[0]
      if (turn !== cameraTurn || !track) {
        stopMediaStream(stream)
        return
      }
      takeCamera(track, size)
      await hooks.tracksChanged()
    } catch (err) {
      const name = fail('camera', err)
      if (turn === cameraTurn) {
        state.setState({ cameraOn: false, cameraError: name })
      }
    }
  }

  return {
    state,
    faces,
    open: async (camera) => {
      if (camera) {
        // One request for both opens them side by side and asks once.
        const turn = ++cameraTurn
        const mic = ++micTurn
        const size = cameraSize
        state.setState({
          cameraOn: true,
          mic: 'opening',
          cameraError: null,
          micError: null,
        })
        try {
          const stream = await getUserMedia({
            audio: micConstraints(),
            video: cameraConstraints(size, engine),
          })
          const [video] = stream.getVideoTracks()
          const [audio] = stream.getAudioTracks()
          if (video && turn === cameraTurn) takeCamera(video, size)
          else video?.stop()
          if (audio && mic === micTurn) takeMic(audio)
          else audio?.stop()
          // The call may have started while the devices were opening.
          await hooks.tracksChanged()
          return
        } catch (err) {
          log.info('devices.open_one_by_one', { name: errorName(err) })
          // One missing or blocked device must not take the other with it.
          await Promise.all([
            mic === micTurn ? openMic() : undefined,
            turn === cameraTurn ? setCamera(true) : undefined,
          ])
          return
        }
      }
      await openMic()
    },
    openMic,
    setCamera,
    setCameraSize: (size) => {
      if (size === cameraSize) return
      cameraSize = size
      const track = faces.getVideoTracks()[0]
      if (track) resizeCamera(track)
    },
    swapMic: async (deviceId) => {
      const turn = ++micTurn
      const stream = await getUserMedia({
        audio: { deviceId: { exact: deviceId } },
      })
      const track = stream.getAudioTracks()[0]
      if (turn !== micTurn || !track) {
        stopMediaStream(stream)
        return
      }
      takeMic(track)
      await hooks.tracksChanged()
    },
    attach: (next) => {
      hooks = next
    },
    inCall: () => hooks !== LOBBY_HOOKS,
    close: () => {
      cameraTurn += 1
      micTurn += 1
      hooks = LOBBY_HOOKS
      stopMediaStream(faces)
      for (const track of faces.getTracks()) faces.removeTrack(track)
      state.setState({ cameraOn: false, preview: null, mic: 'opening' })
    },
  }
}

function errorName(err: unknown): string {
  return typeof err === 'object' && err !== null && 'name' in err
    ? String(err.name)
    : ''
}
