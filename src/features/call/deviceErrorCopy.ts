import { mediaErrorKind } from '@/lib/mediaError'
import { strings } from '@/strings'

import type { CallMediaState } from './callMedia'

type Errors = Pick<CallMediaState, 'cameraError' | 'micError'>

// Names the device that failed. With no camera you can still be heard, and the
// words must not say otherwise.
export function deviceErrorCopy({
  cameraError,
  micError,
}: Errors): { title: string; body: string } | null {
  const name = cameraError ?? micError
  if (name === null) return null
  const { devices, deviceErrors } = strings.call
  const device =
    cameraError === null
      ? devices.mic
      : micError === null
        ? devices.camera
        : devices.both
  const copy = deviceErrors[mediaErrorKind(name)]
  return { title: copy.title(device), body: copy.body }
}
