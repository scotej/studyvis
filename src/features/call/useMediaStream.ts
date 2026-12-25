import { useCallback } from 'react'

// Binds a stream when the element attaches, and lets go of it when the element
// leaves so its decoder isn't kept alive until the next garbage collection.
export function useMediaStream(stream: MediaStream | null) {
  return useCallback(
    (element: HTMLMediaElement | null) => {
      if (!element) return
      element.srcObject = stream
      return () => {
        element.srcObject = null
      }
    },
    [stream]
  )
}
